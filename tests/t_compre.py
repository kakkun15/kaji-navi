# コンプレシオン(武器鍛冶・ハンマー)を画面で最後まで打つ。本当の理想値を隠した模擬の局で、画面の値・温度・集中力が毎手ゲームの決まりと合うか見る。
# python3 tests/t_compre.py [局数]   スクショは OUT(既定 /tmp)に出す
import os, sys, json
from playwright.sync_api import sync_playwright
OUT = os.environ.get('OUT', '/tmp'); N = int(sys.argv[1]) if len(sys.argv) > 1 else 6
URL = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'dist', 'app.html'))
ng = []
def chk(name, ok):
    print(('OK ' if ok else 'NG ') + name)
    if not ok: ng.append(name)
def idle(pg): pg.wait_for_function('window.__navi && !window.__navi.busy && (window.__navi.qs || Array.isArray(window.__navi.s.lit) || window.__navi.s.dead)')
# いちばん良い手を選び、同じ手を模擬の局(window.T)で打って、出た値を返す
STEP = """() => { const q = __navi.qs, k = x => x.q2 !== undefined ? x.q2 : x.q; let b = q[0]; for(const x of q) if(k(x) > k(b)) b = x;
  if(!b.a) return null; const s = KajiGame.cloneState(__navi.s); KajiGame.play(__navi.G, s, b.a, window.IDEAL, Math.random); window.T = s;
  const vals = {}; for(const j of b.a.tg) vals[j] = s.v[j]; __navi.startAct(b.a); if(b.a.tg.length) __navi.commitReels(vals); return b.a.t.name; }"""
SAME = "() => { const a = __navi.s, b = window.T; return a.temp === b.temp && a.F === b.F && JSON.stringify(a.v) === JSON.stringify(b.v) && a.dead === b.dead; }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, device_scale_factor=2)
    ctx.add_init_script("if(!sessionStorage.getItem('x')){ sessionStorage.setItem('x','1'); localStorage.clear(); localStorage.setItem('kajiNaviCfgV2', '%s'); localStorage.setItem('kajiNaviPowerV1','normal'); localStorage.setItem('kajiNaviVoiceV1','0'); }" % json.dumps({'focus': 253}))
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__navi && window.__navi.s'); idle(pg)
    pg.select_option('#item', 'compre'); pg.wait_for_function('__navi.item === "compre"'); idle(pg)
    chk('重みが入っている', pg.evaluate('!!__navi.net')); chk('6マス・誤差7', pg.evaluate('__navi.G.active.length === 6 && __navi.G.T === 7'))
    great = bad = hands = 0
    for g in range(N):
        pg.evaluate("() => { window.IDEAL = __navi.G.cells.map(z => z ? z[0] + Math.floor(Math.random() * (z[1] - z[0] + 1)) : null); __navi.reset(253); }"); idle(pg)
        for k in range(80):
            if pg.evaluate('__navi.s.dead'): break
            n = pg.evaluate(STEP)
            if n is None: break
            hands += 1; bad += not pg.evaluate(SAME)
            pg.evaluate("() => { const l = __navi.s.lit, t = window.T.lit; if(Array.isArray(l)) __navi.mut(s => { s.lit = l.includes(t) ? t : l[0]; }); }"); idle(pg)
            if g == 0 and k in (0, 9): pg.screenshot(path=f'{OUT}/compre{k}.png')
        great += pg.evaluate('KajiGame.judge(__navi.G, __navi.s, window.IDEAL).great')
    chk(f'{N}局・{hands}手で、値・温度・集中力のずれ 0(ずれ {bad})', hands > 10 * N and bad == 0); print(f'  大成功 {great}/{N}(ふつうの強さ)')
    for pw in ['strong', 'max']:
        pg.evaluate("p => { const e = document.getElementById('power'); e.value = p; e.dispatchEvent(new Event('change')); }", pw); idle(pg)
        pg.evaluate("() => __navi.mut(s => { s.first = false; s.temp = 1150; s.F = 150; s.v = [200, 90, 100, 240, 40, 70]; s.lit = null; })")
        pg.wait_for_function('!__navi.busy && __navi.qs && __navi.qs.some(x => x.q2 !== undefined)', timeout=90000)
        chk(f'{pw} で読める({pg.evaluate("__navi.power")})', pg.evaluate('__navi.item') == 'compre' and pg.evaluate('__navi.power') == pw)
    chk('画面の誤りなし ' + str(errs), not errs)
    b.close()
print('ALL OK' if not ng else 'NG: ' + ', '.join(ng)); sys.exit(1 if ng else 0)
