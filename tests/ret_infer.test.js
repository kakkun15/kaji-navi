// 戻りの後の数字だけからの逆算(retInfer)。本当に打った局で、減ったマスを当てられるか・理想値の見当に本当の理想値が残るか
const GAME = require('../src/game.js'), { seeded } = require('../train/scripted.js');
const G = GAME.setup({ item: 'yumon', level: 80, hammer: 'hikari', star: 3, focus: 253 }), r = seeded(7);
let n = 0, hit = 0, lost = 0, bad = 0;
for (let k = 0; k < 6000; k++) {
  const s = GAME.newState(G); s.first = false; s.temp = 200 * (1 + Math.floor(r() * 10)) + 50;
  const id = G.cells.map(z => z ? z[0] + Math.floor(r() * 9) : null);
  for (const j of G.active) s.v[j] = Math.max(0, G.cells[j][1] - Math.floor(r() * 120));
  const acts = GAME.legalActs(G, s).filter(a => a.t.area && a.t.dT === -50), a = acts[Math.floor(r() * acts.length)];
  const outs = {}; for (const j of a.tg) { if (a.t.area === 'rand') outs[j] = GAME.randOutcomes(G, s, a, j); else { const { rs, cr } = GAME.hitParams(G, s, a.t, j); outs[j] = GAME.massOutcomes(G.cells[j], s.v[j], s.bel[j], rs, cr); } }
  const t = GAME.cloneState(s); GAME.play(G, t, a, id, r);
  const R = GAME.retInfer(G, s, outs, t.v); n++;
  if (!R.ok) { bad++; continue; }
  if (R.j === (t.ret ? t.ret.j : -1)) hit++;
  for (const j of G.active) if (!(R.bel[j][id[j] - G.cells[j][0]] > 0)) lost++;
}
console.log(`${n}回: 減ったマスを当てた ${(hit / n * 100).toFixed(1)}%・出うる数字と見なせなかった ${bad}・本当の理想値を見当から落とした ${lost}`);
const ok = bad === 0 && lost === 0 && hit / n > 0.9; console.log(ok ? 'ALL OK' : 'NG'); process.exit(ok ? 0 : 1);
