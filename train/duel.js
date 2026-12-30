// 同じ局での比べを、コアを使って並べて回す(PC 用)。node train/duel.js <組.json> <種> <局数> <並べる数> [分]
// 組.json: { "item": "lamp", "env": { 共通の環境変数 }, "arms": { 名前: { "w": 重み, "depth": 1|2, "env": { K, N2, K2, OVERPEN … } } } }。1つ目の組が基準。
// 局のかたまり(20局)ごとに全部の組を打つので、時間切れで止めても、打ち終わった局だけで同じ局の比べになる。結果は duel_<種>.jsonl に足され、同じ命令で続きから回せる。
// ゲームなどの邪魔をしないよう、優先度は低くする
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const [cfgFile, SEED, N, NW, MIN = 9] = process.argv.slice(2).map((x, i) => i ? +x : x);
const cfg = JSON.parse(fs.readFileSync(cfgFile)), names = Object.keys(cfg.arms), CH = 20;
const OUT = path.join(__dirname, `duel_${path.basename(cfgFile, '.json')}_${SEED}.jsonl`), END = Date.now() + MIN * 60e3;
const done = {};
if (fs.existsSync(OUT)) for (const l of fs.readFileSync(OUT, 'utf8').split('\n')) if (l) { const x = JSON.parse(l); done[x.arm + '|' + x.start] = x; }
const tasks = [];
for (let s = 0; s < N; s += CH) for (const arm of names) if (!done[arm + '|' + s]) tasks.push({ arm, start: s });
function one(t) {
  return new Promise(res => {
    const a = cfg.arms[t.arm], tag = `duel${process.pid}_${t.arm}_${t.start}_`, kf = path.join(__dirname, tag + 'k.txt'), t0 = Date.now();
    const c = spawn(process.execPath, [path.join(__dirname, 'compare.js'), cfg.item, a.w, String(CH), String(SEED), String(a.depth || 1)],
      { env: Object.assign({}, process.env, cfg.env, a.env, { START: String(t.start), KINDS: kf, TAG: tag }), stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true });
    try { os.setPriority(c.pid, os.constants.priority.PRIORITY_LOW); } catch (e) {}
    c.on('exit', code => {
      if (code === 0 && fs.existsSync(kf)) {
        const x = { arm: t.arm, start: t.start, k: fs.readFileSync(kf, 'utf8'), ms: Date.now() - t0 };
        done[t.arm + '|' + t.start] = x; fs.appendFileSync(OUT, JSON.stringify(x) + '\n');
      }
      for (const f of fs.readdirSync(__dirname)) if (f.includes(tag)) fs.unlinkSync(path.join(__dirname, f));
      res();
    });
  });
}
async function worker() { while (tasks.length && Date.now() < END) await one(tasks.shift()); }
Promise.all(Array.from({ length: NW }, worker)).then(() => {
  const K = Object.fromEntries(names.map(n => [n, ''])), ms = {};
  for (let s = 0; s < N; s += CH) if (names.every(n => done[n + '|' + s])) for (const n of names) { const x = done[n + '|' + s]; K[n] += x.k; ms[n] = (ms[n] || 0) + x.ms; }
  const B = K[names[0]], pc = (k, c) => (100 * (k.split(c).length - 1) / Math.max(1, k.length)).toFixed(2);
  for (const n of names) {
    let a = 0, b = 0; for (let i = 0; i < B.length; i++) { const x = B[i] === 'g', y = K[n][i] === 'g'; if (x && !y) a++; if (y && !x) b++; }
    console.log(`${n}: ${K[n].length}局 種${SEED} 大成功 ${pc(K[n], 'g')}% 届かず ${pc(K[n], 'u')} 超え ${pc(K[n], 'o')} 片方だけ ${a}/${b} z ${((b - a) / Math.sqrt(a + b || 1)).toFixed(2)} ${(ms[n] / K[n].length / 1000).toFixed(2)}秒/局`);
  }
  console.log('残り', tasks.length);
});
