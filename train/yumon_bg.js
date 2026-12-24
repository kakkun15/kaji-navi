// 幽紋刀の学習を、ゲームをしながら裏で回す(PC 用)。node train/yumon_bg.js [時間(既定 8)]
// ・優先度を一番低くして、コアの半分だけ使う(WORKERS=<数> で変えられる)。GPU は使わない
// ・1周 = 全部の本を ITERS 回ずつ学ぶ → 同じ局で今の重みと比べる(1本ずつと、直近3周を平均した重み)→ 一番良い物だけ、別の局でもう一度比べる
// ・時間は周の終わりで見るので、1周分ほど延びることがある
// ・止める: Ctrl+C。もう一度同じ命令を打つと続きから(途中の周はやり直し)
// 結果は train/yumon_bg/ に書く: report.txt(読む用)・best.json(決勝で一番良かった重み。まだ入れ替えない)
// TEST=1: 動作確認用に、局数をうんと小さくする
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const OUT = path.join(__dirname, 'yumon_bg'), BASE = path.join(__dirname, 'w_yumon_best.json');
const LEVEL = process.env.LEVEL || '80', FOCUS = process.env.FOCUS || '253';

// ---- 比べの子(eval <重み> <局数> <種> <何局目から> <none|mid>): 局ごとに 1/0 を出す ----
if (process.argv[2] === 'eval') {
  const GAME = require('../src/game.js'), V = require('../src/value.js'), { seeded } = require('./scripted.js');
  const [w, N, SEED, START, MODE] = process.argv.slice(3).map((x, i) => i === 0 || i === 4 ? x : +x);
  const j = JSON.parse(fs.readFileSync(w)), G = GAME.setup({ item: 'yumon', level: +LEVEL, hammer: 'hikari', star: 3, focus: +FOCUS });
  const net = { sizes: j.sizes, L: j.L.map(l => ({ n: l.n, m: l.m, W: Float32Array.from(l.W), b: Float32Array.from(l.b) })) };
  net.ver = V.verOf(G, j.sizes[0]);
  let out = '';
  for (let g = START; g < START + N; g++) {
    const r = seeded(SEED * 100003 + g), rc = seeded(SEED * 31 + g);       // rc: 必殺がたまる乱数(打ち方に左右されない)
    const s = GAME.newState(G), ideal = G.cells.map(z => z ? z[0] + Math.floor(r() * (z[1] - z[0] + 1)) : null);
    const opt = { K: 12, rnd: seeded(SEED * 7 + g), buf: new Float32Array(V.featLen(G, net.ver)) };
    let charged = false;
    for (let k = 0; k < 80 && !s.dead; k++) {
      const best = V.evalActs(net, G, s, opt).reduce((a, b) => b.q > a.q ? b : a);
      if (!best.a) break;
      GAME.play(G, s, best.a, ideal, r);
      const u = rc();
      if (MODE === 'mid' && !charged && best.a.t.area && u < 0.1) { s.hs = 1; charged = true; }
    }
    out += GAME.judge(G, s, ideal).great ? '1' : '0';
  }
  process.stdout.write(out);
  return;
}

// ---- 親 ----
const TEST = !!process.env.TEST, HOURS = +(process.argv[2] || 8), END = Date.now() + HOURS * 3600e3;
const NW = Math.max(1, +(process.env.WORKERS || Math.floor(os.cpus().length / 2)));
const ITERS = TEST ? 1 : 16, GAMES = TEST ? 8 : 1200, SAMPLED = TEST ? 60 : 3000;
const N1 = TEST ? 16 : 2000, N2 = TEST ? 16 : 6000;      // ふるい・決勝の局数(必殺なし・ありのそれぞれ)
fs.mkdirSync(OUT, { recursive: true });
const low = pid => { try { os.setPriority(pid, os.constants.priority.PRIORITY_LOW); } catch (e) { /* 終わった後など */ } };
low(0);
const say = (...a) => { const s = `[${new Date().toLocaleString('ja-JP')}] ` + a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'report.txt'), s + '\n'); };
const kids = new Set();
let stopping = false;
const stop = () => { stopping = true; for (const c of kids) c.kill(); console.log('止めた。同じ命令で続きから回せる'); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);

function run(args, env) {
  return new Promise((ok, ng) => {
    const c = spawn(process.execPath, args, { cwd: __dirname, env: Object.assign({}, process.env, env), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    kids.add(c); low(c.pid);
    let o = '', e = '';
    c.stdout.on('data', d => { o += d; }); c.stderr.on('data', d => { e += d; });
    c.on('error', ng);
    c.on('close', code => { kids.delete(c); code === 0 ? ok(o) : stopping ? 0 : ng(new Error(`${args.join(' ')} が ${code} で終わった\n${e.slice(-800)}`)); });
  });
}
// 仕事の一覧を NW 本ずつ並べて片付ける
async function pool(jobs) {
  const res = []; let k = 0;
  await Promise.all(Array.from({ length: Math.min(NW, jobs.length) }, async () => { while (k < jobs.length) { const i = k++; res[i] = await jobs[i](); } }));
  return res;
}
// 重みの一覧を、同じ局(必殺なし・あり)で打たせる → { 重み: { none, mid } }(局ごとの 1/0)
async function evalAll(files, n, seed) {
  const per = TEST ? 8 : 500, jobs = [], out = {};
  for (const f of files) { out[f] = { none: [], mid: [] }; for (const m of ['none', 'mid']) for (let s = 0; s < n; s += per) jobs.push(() => run([__filename, 'eval', f, String(Math.min(per, n - s)), String(seed), String(s), m]).then(x => { out[f][m][s / per] = x; })); }
  await pool(jobs);
  for (const f of files) for (const m of ['none', 'mid']) out[f][m] = out[f][m].join('');
  return out;
}
const pct = s => (s.split('1').length - 1) / s.length * 100;
const pair = (a, b) => { let x = 0, y = 0; for (let i = 0; i < a.length; i++) { if (a[i] > b[i]) x++; if (a[i] < b[i]) y++; } return { x, y, z: (y - x) / Math.sqrt(Math.max(1, x + y)) }; };
const score = e => (pct(e.none) + pct(e.mid)) / 2;
function average(files, to) {
  const js = files.map(f => JSON.parse(fs.readFileSync(f)));
  const avg = a => a[0].map((_, k) => a.reduce((s, x) => s + x[k], 0) / a.length);
  fs.writeFileSync(to, JSON.stringify({ sizes: js[0].sizes, L: js[0].L.map((l, i) => ({ n: l.n, m: l.m, W: avg(js.map(j => j.L[i].W)), b: avg(js.map(j => j.L[i].b)) })) }));
}

// 学び方(2026-12-24: 今の重みの続きから 18回×1200局 学んでも、平均しても、各2000局・種7001 で差なし。なので最初から学ぶ大きいネットを主にする)
// n: 隠れ層128を最初から / m: 同じで λ0.5(先読みの値を多めに信じる) / a: 今の重みの続きからゆっくり
const RECIPES = { n: { scratch: true, HID: '128' }, m: { scratch: true, HID: '128', LAMBDA: '0.5' }, a: { LR: '0.1' } };
const runs = Array.from({ length: NW }, (_, i) => { const name = 'nmna'[i % 4]; return { tag: `_bg_${name}${i}`, r: RECIPES[name], i }; });
const lrOf = (x, R) => x.r.LR || (R <= 4 ? '1' : R <= 8 ? '0.3' : '0.1');        // 最初から学ぶ物は、だんだんゆっくりにする
const wOf = x => path.join(__dirname, `w_yumon${x.tag}.json`), keep = (x, k) => path.join(OUT, `${x.tag.slice(4)}${k ? '_' + k : ''}.json`);
const STATE = path.join(OUT, 'state.json');
const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE)) : { round: 0, best: null };

(async () => {
  say(`始める: ${NW} 本・${HOURS} 時間・${st.round ? st.round + ' 周目の続きから' : '最初から'}${TEST ? '(動作確認)' : ''}`);
  while (Date.now() < END) {
    const R = st.round + 1, t0 = Date.now();
    console.log(`${R}周目を学習中…(1周は1時間前後。結果は周の終わりにここと report.txt に出る)`);
    await pool(runs.map(x => () => {
      const init = fs.existsSync(keep(x)) ? keep(x) : x.r.scratch ? null : BASE;
      return run(['train.js', 'yumon', String(ITERS), String(GAMES), String(SAMPLED), String(1000 * R + x.i), ...(init ? [init] : [])],
        { TAG: x.tag, LR: lrOf(x, R), HID: x.r.HID || '64', LAMBDA: x.r.LAMBDA || '0.7', HS: '1', OVERS: '0.12', LEVEL, FOCUS, EVN: '1', PRE: init ? '' : TEST ? '200' : '20000', WARM: init ? '0' : '1' });
    }));
    // 直近3周の重みを残す(_1 が1周前・_2 が2周前)。平均して打つと、周ごとのぶれが減る
    for (const x of runs) { for (const [f, t] of [[1, 2], [0, 1]]) if (fs.existsSync(keep(x, f))) fs.copyFileSync(keep(x, f), keep(x, t)); fs.copyFileSync(wOf(x), keep(x)); }
    // ふるい
    const cands = runs.map(x => keep(x));
    for (const x of runs) if (fs.existsSync(keep(x, 2))) { const to = keep(x, 'avg'); average([keep(x), keep(x, 1), keep(x, 2)], to); cands.push(to); }
    const e1 = await evalAll([BASE, ...cands], N1, 20000 + R);
    const top = cands.slice().sort((a, b) => score(e1[b]) - score(e1[a]))[0];
    say(`${R}周目(${Math.round((Date.now() - t0) / 60e3)}分)ふるい 各${N1}局・種${20000 + R}(必殺なし / あり): 今 ${pct(e1[BASE].none).toFixed(1)} / ${pct(e1[BASE].mid).toFixed(1)}・` +
      cands.map(f => `${path.basename(f, '.json')} ${pct(e1[f].none).toFixed(1)} / ${pct(e1[f].mid).toFixed(1)}`).join('・'));
    st.round = R; fs.writeFileSync(STATE, JSON.stringify(st));
    if (score(e1[top]) < score(e1[BASE]) - 1) continue;        // まだ届いていない周は、決勝をしない
    // 決勝(ふるいとは別の局)
    const e2 = await evalAll([BASE, top], N2, 30000 + R), pn = pair(e2[BASE].none, e2[top].none), pm = pair(e2[BASE].mid, e2[top].mid);
    const gain = score(e2[top]) - score(e2[BASE]);
    say(`  決勝 ふるい1位 ${path.basename(top)}・各${N2}局・種${30000 + R}: ` +
      `必殺なし ${pct(e2[BASE].none).toFixed(1)}% → ${pct(e2[top].none).toFixed(1)}%(z ${pn.z.toFixed(1)}) 必殺あり ${pct(e2[BASE].mid).toFixed(1)}% → ${pct(e2[top].mid).toFixed(1)}%(z ${pm.z.toFixed(1)})`);
    // 運だけで選ばないように、必殺なし・あり を合わせて z>2 の時だけ候補にする(それでも周ごとに試すので、入れ替える前に別の種で確かめる)
    const x = pn.x + pm.x, y = pn.y + pm.y, z = (y - x) / Math.sqrt(Math.max(1, x + y));
    if (z > 2 && (!st.best || gain > st.best.gain)) { fs.copyFileSync(top, path.join(OUT, 'best.json')); st.best = { round: R, from: path.basename(top), gain }; say(`  → best.json を書きかえた(平均で ${gain.toFixed(2)} ポイント上・合わせて z ${z.toFixed(1)})`); }
    fs.writeFileSync(STATE, JSON.stringify(st));
  }
  say('時間になったので終わり');
})().catch(e => { say('止まった: ' + e.message); for (const c of kids) c.kill(); process.exit(1); });
