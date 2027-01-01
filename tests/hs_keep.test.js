// 打ち始めにたまった必殺が、使う技の決め直し・外からの reset で消えないか。消えるべき時(1手打った後の reset・最初から・商材の切り替え)は消えるか。
// python3 build.py のあと node tests/hs_keep.test.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(); let ng = 0;
  const chk = (n, ok) => { console.log((ok ? 'OK ' : 'NG ') + n); if(!ok) ng++; };
  for(const it of ['hidane', 'lamp', 'yumon']){
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript(() => { localStorage.setItem('kajiNaviCfgV2', '{"focus":253}'); localStorage.setItem('kajiNaviEasySeen', '1'); });
    const g = await c.newPage(); const errs = []; g.on('pageerror', e => errs.push(String(e)));
    await g.goto('file://' + path.join(__dirname, '..', 'dist', 'app.html'));
    const idle = async () => { await g.waitForTimeout(100); await g.waitForFunction('!__navi.busy && __navi.qs', null, { timeout: 60000 }); };
    const hs = () => g.evaluate('__navi.s.hs | 0'), charge = async () => { await g.click(it === 'yumon' ? '#ezHsB' : '#hsB'); await idle(); };
    await idle(); await g.selectOption('#item', it); await idle(); await charge();
    chk(`[${it}] 必殺を押すと たまる`, await hs() === 1);
    await g.evaluate("document.getElementById('techB').click()"); await g.waitForTimeout(150); await g.click('#cfgOk'); await idle();
    chk(`[${it}] 使う技を決め直しても残る`, await hs() === 1);
    for(const f of [253, 253, 251]){ await g.evaluate(f => { __navi.setStartFocus(f); __navi.reset(f); }, f); await idle(); }
    chk(`[${it}] 打ち始めに reset が何度来ても残る(集中力は変わる)`, await hs() === 1 && await g.evaluate('__navi.s.F === 251 && __navi.s.temp === 1000'));
    await g.evaluate("document.getElementById('reset').click()"); await idle();
    chk(`[${it}] 「最初から」では消える`, await hs() === 0);
    await charge(); await g.evaluate('__navi.mut(s => { s.first = false; s.temp = 1300; })'); await idle(); await g.evaluate('__navi.reset(253)'); await idle();
    chk(`[${it}] 1手打った後の reset(次の局)では消える`, await hs() === 0);
    await charge(); await g.selectOption('#item', it === 'pot' ? 'lamp' : 'pot'); await idle();
    chk(`[${it}] 商材を替えると消える`, await hs() === 0);
    chk(`[${it}] エラーなし ${errs}`, !errs.length); await c.close();
  }
  await b.close(); console.log(ng ? `NG ${ng}件` : 'ALL OK'); process.exit(ng ? 1 : 0);
})();
