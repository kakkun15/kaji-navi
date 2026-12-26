// 打ち方の比べを、CPU 全部で手分けして速く回す道具(同じ種の局どうし)。
// node train/mutate.js ab <局数> <種> '<Aの設定 JSON>' '<Bの設定 JSON>'
//   設定: { w: 重み, midare: みだれ打ちも使う, krs: みだれ打ちの引く数, depth, N2, K2, K, pen: 超える罰(既定0.6), bonus: { 技の id: 見込みへの足し引き } }
// node train/mutate.js es <組の数> <種> '<設定>' [強さ(既定0.02)]
//   流れごとの突然変異: 1組ごとに技の好みを乱数で決め、「その好み」と「真逆の好み」で同じ局を打つ。どの技を増やす・減らすと勝つかを一度に測る
// 条件は LEVEL・FOCUS(既定 80・253)、ひだね(ITEM)。|z|>2 で差あり。損益は 大成功+30・成功−40・失敗−60(万)
'use strict';
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const fs = require('fs'), os = require('os'), path = require('path');
const GAME = require('../src/game.js'), V = require('../src/value.js');
const { seeded } = require('./scripted.js');
const ITEM = process.env.ITEM || 'hidane', BASE = path.join(__dirname, 'w_hidane_h128_best.json');
const BASECFG = { level: +(process.env.LEVEL || 80), hammer: 'hikari', star: 3, focus: +(process.env.FOCUS || 253) };

function loadNet(file, G) {
  const j = JSON.parse(fs.readFileSync(file)), f = x => Float32Array.from(x);
  const net = { sizes: j.sizes, L: j.L.map(l => ({ n: l.n, m: l.m, W: f(l.W), b: f(l.b) })) };
  net.ver = V.verOf(G, j.sizes[0]); return net;
}
function makePolicy(c) {
  const G = GAME.setup(Object.assign({ item: ITEM }, BASECFG));
  const all = require('../src/core.js').TECHS.filter(t => t.lv <= BASECFG.level && (c.midare || t.id !== 'midare')).map(t => t.id);
  const G2 = GAME.setup(Object.assign({ item: ITEM, techs: all }, BASECFG));
  const net = loadNet(c.w || BASE, G);
  const opt = { K: c.K || 12, KRS: c.krs || 24, N2: c.N2 || 4, K2: c.K2 || 8, overPen: c.pen === undefined ? 0.6 : c.pen, focusMargin: c.fm || 0, buf: new Float32Array(V.featLen(G, net.ver)) };
  const evals = (s, rnd) => { opt.rnd = rnd; opt.tt = null; const d2 = c.depth === 2; const qs = (d2 ? V.evalActs2 : V.evalActs)(net, G2, s, opt); if (d2) for (const x of qs) x.q = x.q2; if (P.bonus) for (const x of qs) if (x.a) x.q += P.bonus[x.a.t.id] || 0; return qs; };
  const P = { G: G2, net, opt, evals, bonus: c.bonus || null, best: (s, rnd) => evals(s, rnd).reduce((a, b) => b.q > a.q ? b : a) };
  return P;
}
const randIdeal = (G, r) => G.cells.map(z => z ? z[0] + Math.floor(r() * (z[1] - z[0] + 1)) : null);
function finish(P, s, ideal, r, rp, stat) {
  for (let k = 0; k < 80 && !s.dead; k++) { const b = P.best(s, rp); if (!b.a) break; if (stat) stat(b.a, s); GAME.play(P.G, s, b.a, ideal, r); }
  const j = GAME.judge(P.G, s, ideal); return j.great ? 'g' : j.over ? 'o' : !j.reached ? 'u' : 'e';
}
// 全部の Worker に仕事を配る。task(番号) → 返り値 の配列(番号の順)
function pool(n, data) {
  const NW = +(process.env.NW || os.cpus().length), next = new Int32Array(new SharedArrayBuffer(4)), out = new Array(n);
  return Promise.all([...Array(Math.min(n, NW))].map(() => new Promise((ok, ng) => {
    const w = new Worker(process.env.MUT_FILE || __filename, { workerData: Object.assign({ next, n }, data) });
    w.on('message', m => { for (const [i, r] of m) out[i] = r; }); w.on('error', ng); w.on('exit', ok);
  }))).then(() => out);
}
function drain(fn) {
  const { next, n } = workerData, res = [];
  for (let i; (i = Atomics.add(next, 0, 1)) < n;) res.push([i, fn(i)]);
  parentPort.postMessage(res);
}
const YEN = { g: 30, e: -40, u: -60, o: -60 };
function report(name, R) {
  const c = { g: 0, e: 0, u: 0, o: 0 }; for (const x of R) c[x]++;
  const p = k => (c[k] / R.length * 100).toFixed(2);
  console.log(`${name}: 大成功 ${p('g')}%  誤差 ${p('e')}  届かず ${p('u')}  超え ${p('o')}  損益 ${(R.reduce((a, x) => a + YEN[x], 0) / R.length).toFixed(2)}万/局`);
}
function pair(A, B) {
  let a = 0, b = 0; for (let i = 0; i < A.length; i++) { if (A[i] === 'g' && B[i] !== 'g') a++; if (B[i] === 'g' && A[i] !== 'g') b++; }
  return `片方だけ A ${a} / B ${b}  z ${((b - a) / Math.sqrt(Math.max(1, a + b))).toFixed(2)}`;
}
module.exports = { makePolicy, randIdeal, finish, pool, drain, report, pair, seeded, YEN, BASE };

if (!isMainThread && workerData.mode === 'ab') {
  const P = workerData.cfgs.map(makePolicy), use = {};
  drain(g => P.map((p, q) => {
    const r = seeded(workerData.seed * 100003 + g), s = GAME.newState(p.G), ideal = randIdeal(p.G, r), u = {}; let n = 0;
    const k = finish(p, s, ideal, r, seeded(workerData.seed * 7 + g), a => { n++; u[a.t.id] = (u[a.t.id] || 0) + 1; });
    return { k, u, n };
  }));
} else if (!isMainThread && workerData.mode === 'es') {
  const P = makePolicy(workerData.cfg), ids = [...new Set(P.G.acts.map(a => a.t.id))];
  drain(g => {
    const rg = seeded(workerData.seed * 31 + g), e = ids.map(() => Math.sqrt(-2 * Math.log(1 - rg())) * Math.cos(2 * Math.PI * rg()));
    const go = sg => { P.bonus = Object.fromEntries(ids.map((k, q) => [k, sg * workerData.sig * e[q] + ((workerData.cfg.bonus || {})[k] || 0)]));
      const r = seeded(workerData.seed * 100003 + g), s = GAME.newState(P.G); return finish(P, s, randIdeal(P.G, r), r, seeded(workerData.seed * 7 + g)); };
    return { ids, e, a: go(1), b: go(-1) };
  });
} else if (isMainThread && require.main === module && process.argv[2] === 'es') (async () => {
  const [, N, seed, cfg, sig = 0.02] = process.argv.slice(2), t0 = Date.now();
  const R = await pool(+N, { mode: 'es', seed: +seed, cfg: JSON.parse(cfg), sig: +sig }), ids = R[0].ids;
  report('変異ぜんぶ', R.flatMap(x => [x.a, x.b])); console.log(`${N}組 ${Math.round((Date.now() - t0) / 1000)}秒。好みを +${sig} した時の大成功率の変わり方`);
  const rows = ids.map((k, q) => { const y = R.map(x => x.e[q] * ((x.a === 'g') - (x.b === 'g')) / 2), m = y.reduce((a, b) => a + b, 0) / N, v = y.reduce((a, b) => a + (b - m) ** 2, 0) / N; return [k, m * 100, m / Math.sqrt(v / N)]; });
  for (const [k, m, z] of rows.sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(10)} ${m >= 0 ? '+' : ''}${m.toFixed(2)}pt  z ${z.toFixed(2)}`);
})(); else if (isMainThread && require.main === module) (async () => {
  const [mode, N, seed, ...cf] = process.argv.slice(2), cfgs = cf.map(x => JSON.parse(x)), t0 = Date.now();
  const R = await pool(+N, { mode, seed: +seed, cfgs });
  const Ks = cfgs.map((_, q) => R.map(x => x[q].k));
  console.log(`${N}局 種${seed} ${Math.round((Date.now() - t0) / 1000)}秒`);
  cfgs.forEach((c, q) => {
    report('ABCDEFGH'[q] + ' ' + JSON.stringify(c), Ks[q]);
    if (process.env.USE) { const u = {}; let n = 0; for (const x of R) { n += x[q].n; for (const k in x[q].u) u[k] = (u[k] || 0) + x[q].u[k] / R.length; } console.log('   手数', (n / R.length).toFixed(1), Object.entries(u).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(2)).join('・')); }
    if (q) console.log('   A と比べ ' + pair(Ks[0], Ks[q]));
  });
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ N, seed, cfgs, Ks }));
})();
