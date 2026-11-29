// 必殺の後の火力上げを比べる。node train/hs_run.js(リポジトリの直下から。結果は train/hs_out/log.txt。N=局数(既定4000))
// 今の動き(KAR=0)・使う直前に火力上げ(KAR=1)・使った後 最初に叩く前に火力上げ(KAR=2)を同じ局で。ひだね Lv80・集中力253・罰0.6
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'hs_out');
fs.mkdirSync(OUT, { recursive: true });
const NW = Math.max(1, os.cpus().length - 1), N = +(process.env.N || 4000), per = Math.ceil(N / NW);
const log = s => { s = `[${new Date().toLocaleString('ja-JP')}] ${s}`; console.log(s); fs.appendFileSync(path.join(OUT, 'log.txt'), s + '\n'); };
const run = (kar, w) => new Promise(res => {
  const f = path.join(OUT, `res_${kar}_${w}.txt`);
  const c = spawn(process.execPath, ['train/sim_hs.js', 'hidane', 'train/w_hidane_h128_best.json', String(per), String(5000 + w), 'mid'],
    { cwd: ROOT, env: Object.assign({}, process.env, { OVERPEN: '0.6', LEVEL: '80', FOCUS: '253', KAR: String(kar), RES: f }), stdio: ['ignore', 'pipe', 'ignore'] });
  let o = ''; c.stdout.on('data', d => o += d); c.on('exit', () => res({ out: o.trim(), res: fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '' }));
});
(async () => {
  log(`始める。${per * NW}局ずつ・並べる数 ${NW}`);
  const R = {}, J = {};
  for (const kar of [0, 1, 2]) {
    const t0 = Date.now(), rs = await Promise.all([...Array(NW).keys()].map(w => run(kar, w)));
    R[kar] = rs.map(x => x.res).join(''); J[kar] = rs.map(x => { try { return JSON.parse(x.out); } catch (e) { return null; } }).filter(Boolean);
    const none = J[kar].reduce((a, x) => a + x.none * x.N, 0) / R[kar].length;
    let h = 0, hn = 0, fT = 0, fF = 0, nf = 0;
    for (const x of J[kar]) { const [p, q] = String(x.hitIdeal || '0/0').split('/').map(Number); h += p; hn += q; fT += x.fireT * x.fired; fF += x.fireF * x.fired; nf += x.fired; }
    log(`KAR=${kar}: 使った時の温度 平均${Math.round(fT / Math.max(1, nf))}℃・集中力 平均${Math.round(fF / Math.max(1, nf))}・必殺の後の1打で理想値に届いたマス ${h}/${hn}(${(h / Math.max(1, hn) * 100).toFixed(1)}%)`);
    log(`KAR=${kar}: 必殺あり ${(R[kar].split('').filter(c => c === '1').length / R[kar].length * 100).toFixed(1)}%(必殺なし ${(none * 100).toFixed(1)}%)${R[kar].length}局・${Math.round((Date.now() - t0) / 60e3)}分`);
  }
  for (const kar of [1, 2]) {
    const A = R[0], B = R[kar]; let a = 0, b = 0;
    for (let i = 0; i < Math.min(A.length, B.length); i++) { if (A[i] === '1' && B[i] === '0') a++; if (A[i] === '0' && B[i] === '1') b++; }
    log(`今 対 KAR=${kar}: 今だけ大成功 ${a}・KAR=${kar}だけ ${b}・z ${((b - a) / Math.sqrt(Math.max(1, a + b))).toFixed(2)}`);
  }
  log('終わった');
})();
