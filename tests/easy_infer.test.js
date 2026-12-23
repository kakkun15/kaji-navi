// かんたん画面の逆算(easyInfer・needCrit): 本当に打った局で、出た数字と「会心が出たか」だけを渡して、本当の理想値を見当から落とさないか
const GAME = require('../src/game.js'), { seeded } = require('../train/scripted.js');
const G = GAME.setup({ item: 'yumon', level: 80, hammer: 'hikari', star: 3, focus: 253 }), r = seeded(9);
let n = 0, bad = 0, lost = 0, ask = 0;
for (let k = 0; k < 6000; k++) {
  const s = GAME.newState(G); s.first = false; s.temp = 50 * (3 + Math.floor(r() * 40)); if (r() < 0.15) s.hs = 2;
  const id = G.cells.map(z => z ? z[0] + Math.floor(r() * 9) : null);
  for (const j of G.active) s.v[j] = Math.max(0, G.cells[j][1] - Math.floor(r() * 90));
  const acts = GAME.legalActs(G, s).filter(a => a.t.area), a = acts[Math.floor(r() * acts.length)], pre = GAME.cloneState(s);
  const ob = GAME.play(G, s, a, id, r), crit = ob.some(o => o.crit), q = GAME.needCrit(G, pre, a, s.v); n++; if (q) ask++;
  const R = GAME.easyInfer(G, pre, a, s.v, q ? crit : null);
  if (!R) { bad++; continue; }
  for (const j of G.active) if (!(R.bel[j][id[j] - G.cells[j][0]] > 0)) lost++;
}
console.log(`${n}回: 出ないはずと言った ${bad}・本当の理想値を落とした ${lost}・会心を聞いた ${ask}`);
const ok = !bad && !lost && ask > 0; console.log(ok ? 'ALL OK' : 'NG'); process.exit(ok ? 0 : 1);
