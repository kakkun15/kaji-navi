// 突然変異の実験: 1局に1回だけ、わざと変な手を打ってみて、最後まで打った結果を「いつもの手」と比べる。
// node train/mutate_probe.js <局数> <種> <出力.jsonl> [設定 JSON]
// 1局ごと: いつもの打ち方で途中(手数はランダム)まで進め、そこで「一番の手」と「変な手(ランダム)」の両方から、同じ種で REP 回ずつ最後まで打つ。
// 出力の1行: 局面(温度・集中力・光・残りなど)・手・見込みの差 gap(一番 − 変な手)・実際の差 d(変な手 − 一番。大成功の割合)
// 見込みの差と実際の差がずれていれば、そこが学習の弱点
'use strict';
const { isMainThread, workerData } = require('worker_threads'), fs = require('fs');
process.env.MUT_FILE = __filename;
const M = require('./mutate.js'), GAME = require('../src/game.js');
const MAXGAP = +(process.env.MAXGAP || 0.15), REP = +(process.env.REP || 2);

if (!isMainThread) {
  const P = M.makePolicy(workerData.cfg), G = P.G;
  M.drain(g => {
    const r = M.seeded(workerData.seed * 100003 + g), rp = M.seeded(workerData.seed * 7 + g), pick = M.seeded(workerData.seed * 13 + g);
    const s = GAME.newState(G), ideal = M.randIdeal(G, r), stop = Math.floor(pick() * 26);
    let k = 0;
    for (; k < stop && !s.dead; k++) { const b = P.best(s, rp); if (!b.a) return null; GAME.play(G, s, b.a, ideal, r); }
    if (s.dead) return null;
    const qs = P.evals(s, rp).sort((a, b) => b.q - a.q), top = qs[0]; if (!top.a) return null;
    // 変な手: 種類(技)を先に選び、その技の中で一番良い場所にする(1マスの手ばかりにならないように)
    const byT = {}; for (const x of qs.slice(1)) if (x.a && x.a.t.id !== top.a.t.id && top.q - x.q <= MAXGAP && !byT[x.a.t.id]) byT[x.a.t.id] = x;
    const L = Object.values(byT); if (!L.length) return null;
    const mut = L[Math.floor(pick() * L.length)];
    // 理想値は、今の見当から引き直す(その局の本当の値だけでなく、ありえる値で平均する)
    let d = 0, dy = 0, t = 0;
    for (let q = 0; q < REP; q++) {
      const id = ideal.map((x, i) => { if (x === null) return null; const b = s.bel[i]; let u = pick(), c = 0; for (; c < b.length - 1; c++) { u -= b[c]; if (u <= 0) break; } return G.cells[i][0] + c; });
      const sd = workerData.seed * 977 + g * 31 + q, go = a => { const s2 = GAME.cloneState(s), r2 = M.seeded(sd); GAME.play(G, s2, a, id, r2); return M.finish(P, s2, id, r2, M.seeded(sd + 5)); };
      const x = go(top.a), y = go(mut.a);
      t += (x === 'g') / REP; d += ((y === 'g') - (x === 'g')) / REP; dy += (M.YEN[y] - M.YEN[x]) / REP;
    }
    const need = G.active.reduce((a, i) => a + Math.max(0, G.cells[i][0] - s.v[i]), 0);
    return { k, T: s.temp, F: s.F, lit: s.lit, litNeed: s.lit === null ? 0 : G.cells[s.lit][0] - s.v[s.lit], need, open: G.active.filter(i => s.v[i] < G.cells[i][0]).length, zero: G.active.filter(i => s.v[i] === 0).length,
             top: top.a.t.id, tt: top.a.tg, mut: mut.a.t.id, mt: mut.a.tg, q: +top.q.toFixed(4), gap: +(top.q - mut.q).toFixed(4), t, d, dy: +dy.toFixed(1) };
  });
} else (async () => {
  const [N, seed, out, cfg] = process.argv.slice(2), t0 = Date.now();
  const R = (await M.pool(+N, { mode: 'probe', seed: +seed, cfg: JSON.parse(cfg || '{}') })).filter(Boolean);
  fs.writeFileSync(out, R.map(x => JSON.stringify(x)).join('\n') + '\n');
  console.log(`${R.length}件 ${Math.round((Date.now() - t0) / 1000)}秒`);
})();
