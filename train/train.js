// 局面の見積もり(value.js のネット)を自己対戦で学ばせる。Node 専用。
// node train.js <商材> <回数> [自己対戦の局数] [ばらまく局面の数] [種] [前の重み]
// 1回ごとに: 今のネットで1手先読みして打つ → 各局面の「一番良い手の値」を目標に学ぶ(価値反復)。
// 環境変数 OVERS(ばらまく局面で、ゾーンを超えたマスを混ぜる割合。戻りの地金用。既定0、幽紋刀は 0.12)、RET(戻りで減るマスの決まりを変えて試す: ratio / near)、
// MUT(突然変異: 自己対戦のうち、わざと間違った手を打つ局の割合。既定0)・MUTB(続けて間違える手数の上限。既定3)・MUTQ(間違いの手に選ぶ下限。一番良い手の見込みの何倍以上か。既定0.3)・
// OVERPEN(超える罰。アプリと同じ打ち方で自己対戦する。手を選ぶ時だけ引き、覚える値には入れない。既定0)、
// AVG(この回から後の重みを毎回足して平均し、w_<商材><TAG>_avg.json に書く。1本の学習の中の重みの平均。既定0=しない)、
// EPS(上位5手から選ぶ寄り道の割合。既定0.1)、LEVEL・FOCUS(学ぶ条件。既定 75・242)、LR(学習率の倍率。既定1。続きから学ぶ時は小さくする)、WARM=0(始めの4回だけ学習率を2倍にするのをやめる。続きから学ぶ時用)
'use strict';
const fs = require('fs');
const GAME = require('../src/game.js'), V = require('../src/value.js');
function seeded(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const [item, ITERS = 30, GAMES = 400, SAMPLED = 3000, SEED = 1, INIT] = process.argv.slice(2).map((x, i) => i === 0 || i === 5 ? x : +x);
const CFG = { item, level: +(process.env.LEVEL || 75), hammer: 'hikari', star: 3, focus: +(process.env.FOCUS || 242) };
const LR_MUL = +(process.env.LR || 1);
const G = GAME.setup(CFG);
if (process.env.RET) G.def.ret = process.env.RET;
const OVERS = +(process.env.OVERS || 0);
const rnd = seeded(SEED * 7919 + 1);
let net = INIT ? load(INIT) : V.makeNet([V.featLen(G, +(process.env.FVER || 2)), +(process.env.HID || 64), +(process.env.HID || 64), 1], rnd);
// HS=1: 必殺も学ぶ(ver 4)。ver 2 の重みを渡したら、必殺の入力2つを重み0で足して続ける
const HS = process.env.HS === '1';
if (HS && net.sizes[0] === V.featLen(G, 2)) {
  const l = net.L[0], n2 = l.n + 2, W = new Float32Array(n2 * l.m);
  for (let j = 0; j < l.m; j++) W.set(l.W.subarray(j * l.n, (j + 1) * l.n), j * n2);
  net.L[0] = { n: n2, m: l.m, W, b: l.b }; net.sizes = [n2, ...net.sizes.slice(1)];
}
net.ver = V.verOf(G, net.sizes[0]);
const D = V.featLen(G, net.ver);
// 2つ目の出力(学習の足しだけ。推奨手には使わない・重みファイルにも入れない): 終局の誤差から作る「惜しさ」
// 目標 = 誤差≦許容なら1、超えたら 2(1-sigmoid((誤差-許容)/2))。AUX は損失の割合(0 なら今まで通り)
const AUX = +(process.env.AUX || 0);
const HL = net.sizes[net.sizes.length - 2];
const aux = { W: new Float32Array(HL).map(() => (rnd() - 0.5) * 0.1), b: new Float32Array(1), mW: new Float32Array(HL), vW: new Float32Array(HL), mb: new Float32Array(1), vb: new Float32Array(1) };
const auxTarget = j => j.over ? 0 : j.err <= G.T ? 1 : 2 * (1 - V.sigmoid((j.err - G.T) / 2));
const TAG = process.env.TAG || '';
const OUT = `${__dirname}/w_${item}${TAG}.json`;
const LOG = `${__dirname}/log_${item}${TAG}.txt`;
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOG, s + '\n'); };

function save(net, file) { fs.writeFileSync(file, JSON.stringify({ sizes: net.sizes, L: net.L.map(l => ({ n: l.n, m: l.m, W: Array.from(l.W), b: Array.from(l.b) })) })); }
function load(file) { const j = JSON.parse(fs.readFileSync(file)); return { sizes: j.sizes, L: j.L.map(l => ({ n: l.n, m: l.m, W: Float32Array.from(l.W), b: Float32Array.from(l.b) })) }; }

const randIdeal = r => G.cells.map(z => z ? z[0] + Math.floor(r() * (z[1] - z[0] + 1)) : null);

// ---- 手を選ぶ ----
function choose(qs, eps, r) {
  let best = qs[0];
  for (const x of qs) if (x.q > best.q) best = x;
  if (eps > 0 && r() < eps) {
    const top = qs.slice().sort((a, b) => b.q - a.q).slice(0, 5);
    return { pick: top[Math.floor(r() * top.length)], best };
  }
  return { pick: best, best };
}

// 突然変異: 一番良い手を外し、打てる手の全部(上位だけでなく)から同じ確率で選ぶ。
// ねらい: ネットが低く見すぎている局面は、良い手だけを打っていると一度も通らず、間違いが直らない。わざと外れて、その先を本気で打った結果から学ぶ。
// 見込みがほとんど無い手(すぐ失敗)は、先が無くて学べないので外す(MUTQ)
const MUT = +(process.env.MUT || 0), MUTB = +(process.env.MUTB || 3), MUTQ = +(process.env.MUTQ || 0.3);
const EPS = +(process.env.EPS || 0.1);
const OVERPEN = +(process.env.OVERPEN || 0);
// 罰を引く前の見込み(覚える値)
function rawQ(s, x) {
  if (!OVERPEN || !x.a || !x.a.t.area || !x.a.tg) return x.q;
  let ok = 1;
  for (const j of x.a.tg) {
    const { rs, cr } = GAME.hitParams(G, s, x.a.t, j); let p = 0;
    for (const o of GAME.massOutcomes(G.cells[j], s.v[j], s.bel[j], rs, cr)) if (o.w > G.cells[j][1]) p += o.p;
    ok *= 1 - p;
  }
  return x.q + OVERPEN * (1 - ok);
}
function mutate(qs, r) {
  let best = qs[0];
  for (const x of qs) if (x.q > best.q) best = x;
  const c = qs.filter(x => x.a && x !== best && x.q >= best.q * MUTQ);
  return { pick: c.length ? c[Math.floor(r() * c.length)] : best, best };
}

// ---- 1局打つ(局面と目標を集める) ----
// hsMode: 'none' 必殺なし / 'mid' 叩くたび10%でたまる(1局1回)。学習の時は、たまった手の所で目標のつながりを切る(いつたまるかは運なので、当てにさせない)
function playGame(r, eps, collect, hsMode) {
  const s = GAME.newState(G), ideal = randIdeal(r);
  let charge = hsMode === 'mid'; if (HS && !hsMode) { const u = r(); if (u < 0.2) s.hs = 1; else charge = u < 0.7; }
  const opt = { K: 12, rnd: r, buf: new Float32Array(D), overPen: OVERPEN };
  const traj = [];
  let m0 = -1, m1 = -1;                          // 突然変異の手の範囲 [m0, m1)
  if (collect && MUT && r() < MUT) { m0 = Math.floor(r() * 25); m1 = m0 + 1 + Math.floor(r() * MUTB); }
  for (let step = 0; step < 80; step++) {
    if (s.dead) break;
    const qs = V.evalActs(net, G, s, opt);
    const { pick, best } = step >= m0 && step < m1 ? mutate(qs, r) : choose(qs, eps, r);
    if (collect) traj.push({ f: V.features(G, s, null, net.ver), q: rawQ(s, best), greedy: pick === best });
    if (!pick.a) break;                          // やめる
    GAME.play(G, s, pick.a, ideal, r);
    if (charge && pick.a.t.area && r() < 0.1) { s.hs = 1; charge = false; if (collect) traj[traj.length - 1].greedy = false; }
  }
  const j = GAME.judge(G, s, ideal);
  if (collect) {
    // λ収益: 先読みの値と、実際の結果を混ぜる(先読みの値だけだと楽観に偏るため)。寄り道した手の前では切る
    // 最後の局面の「やめた時の大成功の確率」(見当から正確に出る)。0/1 の結果より揺れが小さい
    let g = GAME.stopProb(G, s);
    const ya = auxTarget(j);
    for (let t = traj.length - 1; t >= 0; t--) {
      const x = traj[t];
      const target = x.greedy ? (1 - LAMBDA) * x.q + LAMBDA * g : x.q;
      collect(x.f, target, ya);
      g = target;
    }
  }
  return j;
}
const LAMBDA = +(process.env.LAMBDA || 0.7);

// ---- 局面をばらまく(終盤から序盤まで広く) ----
function sampleState(r) {
  const s = GAME.newState(G);
  if (r() < 0.05) return s;                       // 開始の局面
  s.first = false;
  const u = r();                                  // 進み具合
  for (const i of G.active) {
    const z = G.cells[i];
    const x = r();
    if (x < 0.15 + 0.5 * u) s.v[i] = z[0] + Math.floor(r() * (z[1] - z[0] + 1));        // ゾーン内
    else if (x < 0.25 + 0.6 * u) s.v[i] = Math.max(0, z[0] - 1 - Math.floor(r() * 45));  // ゾーンの手前
    else s.v[i] = Math.max(0, Math.floor(z[0] * (r() * (0.3 + 0.7 * u))));
    if (OVERS && r() < OVERS) s.v[i] = z[1] + 1 + Math.floor(r() * 25);
    // 会心の結果で見当がしぼられた局面も混ぜる
    if (r() < 0.25) {
      const I = z[0] + Math.floor(r() * (z[1] - z[0] + 1));
      const before = Math.max(0, s.v[i] - Math.floor(r() * 30));
      const rs = [12, 13, 14, 15, 16, 17, 18].map(n => Math.ceil(n * (0.6 + r() * 0.5)));
      const rr = rs[Math.floor(r() * 7)];
      const w = I > before ? Math.min(before + 2 * rr, I) : before;
      if (w <= z[1]) { s.v[i] = w; s.bel[i] = GAME.critPosterior(z, before, w, s.bel[i], rs); }
    }
  }
  if (HS) { const h = r(); s.hs = h < 0.25 ? 1 : h < 0.4 ? 2 : 0; }
  // 温度と集中力(進むほど下がりがち)
  s.temp = 50 * (1 + Math.floor(r() * (u < 0.3 ? 44 : 30)));
  s.F = Math.floor(G.focus * Math.min(1, Math.max(0, (1 - u) * 1.1 + (r() - 0.5) * 0.5)));
  if (G.trait === 'hikari' && s.temp % 200 === 0) {
    const cand = G.active.filter(i => s.v[i] < G.cells[i][0]);
    if (cand.length) s.lit = cand[Math.floor(r() * cand.length)];
  }
  return s;
}

// ---- 学習(Adam・交差エントロピー) ----
function makeAdam(net) { return net.L.map(l => ({ mW: new Float32Array(l.W.length), vW: new Float32Array(l.W.length), mb: new Float32Array(l.b.length), vb: new Float32Array(l.b.length) })); }
let adam = makeAdam(net), adamT = 0;
function trainOn(X, Y, epochs, lr, YA) {
  const N = Y.length, B = 256, idx = Array.from({ length: N }, (_, i) => i);
  const L = net.L;
  let lossSum = 0, cnt = 0;
  for (let ep = 0; ep < epochs; ep++) {
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let b0 = 0; b0 < N; b0 += B) {
      const gW = L.map(l => new Float32Array(l.W.length)), gb = L.map(l => new Float32Array(l.b.length));
      const bs = Math.min(B, N - b0);
      const gaW = new Float32Array(HL); let gab = 0;
      for (let q = 0; q < bs; q++) {
        const n = idx[b0 + q], x = X[n], y = Y[n];
        const acts = V.forward(net, x, true);
        const z = acts[acts.length - 1][0], p = V.sigmoid(z);
        lossSum += -(y * Math.log(p + 1e-9) + (1 - y) * Math.log(1 - p + 1e-9)); cnt++;
        let delta = new Float32Array([p - y]);
        const ya = YA ? YA[n] : NaN, hA = acts[L.length - 1];
        let da = 0;
        if (AUX > 0 && ya === ya) {
          let za = aux.b[0]; for (let k = 0; k < HL; k++) za += aux.W[k] * hA[k];
          da = AUX * (V.sigmoid(za) - ya); gab += da;
          for (let k = 0; k < HL; k++) gaW[k] += da * hA[k];
        }
        for (let l = L.length - 1; l >= 0; l--) {
          const { n: ni, m, W } = L[l], a = acts[l];
          const prev = l > 0 ? new Float32Array(ni) : null;
          for (let j = 0; j < m; j++) {
            const d = delta[j]; if (!d) continue;
            gb[l][j] += d;
            const off = j * ni;
            for (let k = 0; k < ni; k++) { gW[l][off + k] += d * a[k]; if (prev) prev[k] += d * W[off + k]; }
          }
          if (prev && l === L.length - 1 && da) for (let k = 0; k < ni; k++) prev[k] += da * aux.W[k];
          if (prev) { for (let k = 0; k < ni; k++) prev[k] *= (1 - a[k] * a[k]); delta = prev; }
        }
      }
      adamT++;
      const b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, adamT), c2 = 1 - Math.pow(b2, adamT);
      if (AUX > 0) {
        const A = aux;
        for (let k = 0; k < HL; k++) { const g = gaW[k] / bs; A.mW[k] = b1 * A.mW[k] + (1 - b1) * g; A.vW[k] = b2 * A.vW[k] + (1 - b2) * g * g; A.W[k] -= lr * (A.mW[k] / c1) / (Math.sqrt(A.vW[k] / c2) + 1e-8); }
        { const g = gab / bs; A.mb[0] = b1 * A.mb[0] + (1 - b1) * g; A.vb[0] = b2 * A.vb[0] + (1 - b2) * g * g; A.b[0] -= lr * (A.mb[0] / c1) / (Math.sqrt(A.vb[0] / c2) + 1e-8); }
      }
      for (let l = 0; l < L.length; l++) {
        const A = adam[l];
        for (let k = 0; k < L[l].W.length; k++) { const g = gW[l][k] / bs; A.mW[k] = b1 * A.mW[k] + (1 - b1) * g; A.vW[k] = b2 * A.vW[k] + (1 - b2) * g * g; L[l].W[k] -= lr * (A.mW[k] / c1) / (Math.sqrt(A.vW[k] / c2) + 1e-8); }
        for (let k = 0; k < L[l].b.length; k++) { const g = gb[l][k] / bs; A.mb[k] = b1 * A.mb[k] + (1 - b1) * g; A.vb[k] = b2 * A.vb[k] + (1 - b2) * g * g; L[l].b[k] -= lr * (A.mb[k] / c1) / (Math.sqrt(A.vb[k] / c2) + 1e-8); }
      }
    }
  }
  net._wz = undefined; // 速い版(wasm)は重みの写しを持つので、変えたら作り直させる
  return lossSum / cnt;
}

// ---- 成績(先読みだけ・同じ種の局) ----
function evaluate(n, seed, hsMode) {
  const st = { great: 0, over: 0, under: 0, errfail: 0 };
  for (let g = 0; g < n; g++) {
    const r = seeded(seed * 100003 + g);
    const j = playGame(r, 0, null, hsMode || 'none');
    if (j.great) st.great++; else if (j.over) st.over++; else if (!j.reached) st.under++; else st.errfail++;
  }
  for (const k in st) st[k] = +(st[k] / n).toFixed(3);
  return st;
}

// ---- 最初の見積もり: お手本(scripted.js)で最後まで打った結果を覚えさせる ----
const { scripted } = require('./scripted.js');
function sampleIdealFrom(s, r) {
  return G.cells.map((z, i) => {
    if (!z) return null;
    const b = s.bel[i]; let u = r();
    for (let k = 0; k < b.length; k++) { u -= b[k]; if (u <= 0) return z[0] + k; }
    return z[1];
  });
}
function scriptedOutcome(s0, r) {
  const s = GAME.cloneState(s0), ideal = sampleIdealFrom(s0, r);
  for (let k = 0; k < 80 && !s.dead; k++) { const a = scripted(G, s); if (!a) break; GAME.play(G, s, a, ideal, r); }
  return GAME.judge(G, s, ideal).great ? 1 : 0;
}
if (process.env.PRE) {
  const NPRE = +process.env.PRE;
  const X = [], Y = [];
  for (let k = 0; k < NPRE; k++) {
    let s;
    if (k % 2 === 0) s = sampleState(rnd);
    else {
      // お手本の対局の途中の局面(少し揺らす)
      s = GAME.newState(G); const ideal = randIdeal(rnd); const stop = Math.floor(rnd() * 30);
      for (let q = 0; q < stop && !s.dead; q++) {
        const acts = GAME.legalActs(G, s); if (!acts.length) break;
        const a = rnd() < 0.15 ? acts[Math.floor(rnd() * acts.length)] : scripted(G, s);
        if (!a) break; GAME.play(G, s, a, ideal, rnd);
      }
      if (s.dead) continue;
    }
    // 今やめる確率と、お手本で続けた結果の良い方
    const y = Math.max(GAME.stopProb(G, s), (scriptedOutcome(s, rnd) + scriptedOutcome(s, rnd)) / 2);
    X.push(V.features(G, s, null, net.ver)); Y.push(y);
  }
  const loss = trainOn(X, Y, 8, 2e-3);
  save(net, OUT);
  log(`pre n ${Y.length} mean ${(Y.reduce((a, b) => a + b, 0) / Y.length).toFixed(3)} loss ${loss.toFixed(4)} ${JSON.stringify(evaluate(300, 99))}`);
}

const AVG = +(process.env.AVG || 0);
let avgSum = null, avgN = 0;
function addAvg() {
  if (!avgSum) avgSum = net.L.map(l => ({ n: l.n, m: l.m, W: new Float64Array(l.W.length), b: new Float64Array(l.b.length) }));
  avgN++;
  net.L.forEach((l, i) => { l.W.forEach((x, k) => { avgSum[i].W[k] += x; }); l.b.forEach((x, k) => { avgSum[i].b[k] += x; }); });
  save({ sizes: net.sizes, L: avgSum.map(l => ({ n: l.n, m: l.m, W: l.W.map(x => x / avgN), b: l.b.map(x => x / avgN) })) }, OUT.replace('.json', '_avg.json'));
}
let bufX = [], bufY = [], bufA = [], bestGreat = -1;
for (let it = 1; it <= ITERS; it++) {
  const t0 = Date.now();
  const X = [], Y = [], YA = [];
  const collect = (f, y, ya) => { X.push(f); Y.push(y); YA.push(ya); };
  let gw = 0;
  for (let g = 0; g < GAMES; g++) { const j = playGame(rnd, EPS, collect); gw += j.great; }
  // TDEPTH=2: ばらまいた局面の目標を2手読み(強と同じ上位 N2 手・2手目 K2 通り)で作る。1手読みより目の良い先生から学ぶ(2026-11-21)
  const TD = +(process.env.TDEPTH || 1);
  const opt = { K: 8, rnd, buf: new Float32Array(D), overPen: OVERPEN, N2: +(process.env.TN2 || 4), K2: +(process.env.TK2 || 8) };
  const NS = TD === 2 ? Math.round(SAMPLED * +(process.env.TFRAC || 0.25)) : SAMPLED;
  for (let k = 0; k < NS; k++) {
    const s = sampleState(rnd);
    const qs = TD === 2 ? V.evalActs2(net, G, s, opt) : V.evalActs(net, G, s, opt);
    let bx = null; for (const x of qs) { const q = TD === 2 ? x.q2 : x.q; if (!bx || q > bx.q) bx = { a: x.a, q }; }
    const best = Math.max(0, rawQ(s, bx));
    X.push(V.features(G, s, null, net.ver)); Y.push(best); YA.push(NaN);
  }
  // 直近3回分を残して学ぶ
  bufX.push(X); bufY.push(Y); bufA.push(YA);
  if (bufX.length > 3) { bufX.shift(); bufY.shift(); bufA.shift(); }
  const AX = [].concat(...bufX), AY = [].concat(...bufY), AA = [].concat(...bufA);
  const loss = trainOn(AX, AY, 3, (it < 5 && process.env.WARM !== '0' ? 2e-3 : 1e-3) * LR_MUL, AA);
  save(net, OUT);
  if (AVG && it >= AVG) addAvg();
  let ev = '';
  if (it % 3 === 0 || it === ITERS) {
    const e = evaluate(+(process.env.EVN || 400), 99); ev = JSON.stringify(e);
    if (HS) { const h = evaluate(+(process.env.EVN || 400), 98, 'mid'); ev += ` 必殺あり ${h.great}`; e.great = +((e.great + h.great) / 2).toFixed(4); }      // 最良は、必殺なし・ありの平均で選ぶ
    if (e.great > bestGreat) { bestGreat = e.great; save(net, OUT.replace('.json', '_best.json')); ev += ' *best'; }
  }
  log(`it ${it} selfplay ${(gw / GAMES).toFixed(3)} n ${AY.length} loss ${loss.toFixed(4)} ${((Date.now() - t0) / 1000).toFixed(0)}s ${ev}`);
}
