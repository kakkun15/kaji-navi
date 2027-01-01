// 幽紋刀を、かんたん画面と同じ条件で打たせて測る(画面の数字だけから easyInfer で見当を作り、必要な時だけ会心を聞く。推奨の選び方も calc.js の recalc・finishCalc と同じ)。
// node train/yumon_app.js <局数> <種> <設定...>   設定 = 重みのファイル@late(例 train/w_yumon_best.json@40。late 0 = 全部1手読み = 2026-12-24 より前の動き)
// 後ろに @n を付けると、まんべんなく引く読み(lhs・K48・みだれ打ち KR8。2026-12-31 からの画面と同じ)。例 train/w_yumon_best.json@80@n
// 1つ目の設定を基準に、同じ局どうしで比べる。環境変数 WORKERS(並べる数。既定 コア数−1)・LEVEL・FOCUS(既定 80・253)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const GAME = require('../src/game.js'), V = require('../src/value.js'), { seeded } = require('./scripted.js');
const LEVEL = +(process.env.LEVEL || 80), FOCUS = +(process.env.FOCUS || 253);

function load(file, late, mode) {
  const j = JSON.parse(fs.readFileSync(file)), G = GAME.setup({ item: 'yumon', level: LEVEL, hammer: 'hikari', star: 3, focus: FOCUS });
  if (late !== undefined) G.def = Object.assign({}, G.def, { late: +late });
  const net = { sizes: j.sizes, L: j.L.map(l => ({ n: l.n, m: l.m, W: Float32Array.from(l.W), b: Float32Array.from(l.b) })) };
  net.ver = V.verOf(G, j.sizes[0]);
  return { G, net, o: mode === 'n' ? { K: 48, KR: 8, lhs: 1, late: { KR2: 8 } } : { K: 12 }, buf: new Float32Array(V.featLen(G, net.ver)) };
}
// 画面の推奨(ui/calc.js の recalc → finishCalc と同じ順)
function pick({ G, net, buf, o }, s) {
  const res = V.evalAuto(net, G, s, Object.assign({}, o, { overPen: 0, rnd: seeded(12345), buf }));
  const qv = x => x.q2 !== undefined ? x.q2 : x.q, stop = res.find(x => !x.a), b = res[0];
  if (b !== stop && b.a && (!b.a.t.area || qv(stop) > 0) && qv(stop) >= qv(b) - 1e-6) return null;
  if (b.a && !b.a.t.area && qv(b) >= 0.995) { const h = res.find(x => x.a && x.a.t.area && qv(x) >= qv(b) - 0.005); if (h) return h.a; }
  return (s.hs ? res : V.trimIdle(net, G, s, res, { overPen: 0, buf }))[0].a;
}
// 1局。mode: none 必殺なし / mid 叩くたび10%でたまる(1局1回)/ real 本当の確率(打ち始め10%・1手ごと1%)。測る mode は環境変数 MODES(既定 none,mid)
function playApp(P, seed, g, mode) {
  const { G } = P, r = seeded(seed * 100003 + g), rc = seeded(seed * 31 + g);
  const s = GAME.newState(G), ideal = G.cells.map(z => z ? z[0] + Math.floor(r() * (z[1] - z[0] + 1)) : null);
  let charged = false; if (mode === 'real' && rc() < GAME.HS_START) { s.hs = 1; charged = true; }
  for (let k = 0; k < 80 && !s.dead; k++) {
    if (!GAME.hasLegal(G, s)) break;
    const a = pick(P, s); if (!a) break;
    const before = GAME.cloneState(s), obs = GAME.play(G, s, a, ideal, r);
    const ret = !!s.ret;
    if (a.t.area || ret) {                      // 数字を写す手: 見当は、画面の数字(と、聞かれた時だけ会心の文字)から
      const crit = a.t.area && GAME.needCrit(G, before, a, s.v) ? obs.some(o => o.crit) : null;
      const R = GAME.easyInfer(G, before, a, s.v, crit);
      s.bel = R ? R.bel : before.bel;
    }
    s.ret = null;
    const u = rc();
    if (mode === 'mid' && !charged && a.t.area && u < 0.1) { s.hs = 1; charged = true; }
    if (mode === 'real' && !charged && u < GAME.HS_STEP) { s.hs = 1; charged = true; }
  }
  return GAME.judge(G, s, ideal).great ? 1 : 0;
}
module.exports = { load, pick, playApp };

if (require.main === module) {
  if (process.argv[2] === 'part') {
    const [f, late, n, seed, st, mode, nw] = process.argv.slice(3), P = load(f, late, nw); try { os.setPriority(19); } catch (e) {} let o = '';
    for (let g = +st; g < +st + +n; g++) o += playApp(P, +seed, g, mode);
    process.stdout.write(o); return;
  }
  const N = +process.argv[2], seed = +process.argv[3], cfgs = process.argv.slice(4), per = 100, NW = +(process.env.WORKERS || Math.max(1, os.cpus().length - 1));
  const MODES = (process.env.MODES || 'none,mid').split(',');
  const out = {}, jobs = [];
  for (let st = 0; st < N; st += per) for (const c of cfgs) for (const m of MODES) jobs.push([c, m, st]);
  let k = 0;
  const work = async () => { while (k < jobs.length) { const [c, m, st] = jobs[k++], [f, late, nw] = c.split('@');
    (out[c + m] = out[c + m] || [])[st / per] = await new Promise((ok, ng) => { const p = spawn(process.execPath, [__filename, 'part', path.resolve(f), late || 0, Math.min(per, N - st), seed, st, m, nw || '']); let o = ''; p.stdout.on('data', d => { o += d; }); p.stderr.pipe(process.stderr); p.on('close', x => x ? ng(new Error('part ' + x)) : ok(o)); }); } };
  Promise.all(Array.from({ length: NW }, work)).then(() => {
    for (const c of cfgs) { let X = 0, Y = 0; const L = [];
      for (const m of MODES) { const A = out[cfgs[0] + m].join(''), B = out[c + m].join(''); let x = 0, y = 0, w = 0;
        for (let i = 0; i < B.length; i++) { w += +B[i]; if (A[i] > B[i]) x++; if (A[i] < B[i]) y++; } X += x; Y += y;
        L.push(`${{ none: '必殺なし', mid: '必殺あり', real: '本当の確率' }[m]} ${(w / B.length * 100).toFixed(2)}%(片方だけ ${x}/${y}・z ${((y - x) / Math.sqrt(x + y || 1)).toFixed(2)})`); }
      console.log(`${c}  各${N}局・種${seed}  ${L.join('  ')}  合わせて z ${((Y - X) / Math.sqrt(X + Y || 1)).toFixed(2)}`); }
  });
}
