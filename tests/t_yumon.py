# 幽紋刀(3マス・戻り・みだれ打ち): みだれ打ちの値を2回押しで入れる・外から commitReels で入れる・戻りの帯・最後まで打てる・ほかの商材にみだれ打ちが出ない。
# python3 tests/t_yumon.py   スクショは OUT(既定 /tmp)に出す
import os, json
from playwright.sync_api import sync_playwright
OUT = os.environ.get('OUT', '/tmp')
URL = 'file://' + os.path.join(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')), 'dist', 'app.html')
ng = []
def chk(name, ok):
    print(('OK ' if ok else 'NG ') + name)
    if not ok: ng.append(name)
def idle(pg):
    pg.wait_for_function('window.__navi && !window.__navi.busy && (window.__navi.qs || window.__navi.s.dead || window.__navi.pend)', timeout=60000); pg.wait_for_timeout(60)
INIT = "if(!sessionStorage.getItem('x')){ sessionStorage.setItem('x','1'); localStorage.clear(); localStorage.setItem('kajiNaviCfgV2', '%s'); localStorage.setItem('kajiNaviPowerV1','%s'); localStorage.setItem('kajiNaviVoiceV1','0'); }"
def page(b, w, h, cfg, power='normal'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=2)
    ctx.add_init_script(INIT % (json.dumps(cfg), power))
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__navi && window.__navi.s'); idle(pg)
    pg.select_option('#item', 'yumon'); pg.wait_for_function('window.__navi.item === "yumon"'); idle(pg)
    return ctx, pg, errs
MI = "__navi.startAct(__navi.G.acts.find(a => a.t.id === 'midare'))"
FIT = "() => [...document.querySelectorAll('#dVals button')].every(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth + 0.5 && r.left >= -0.5 && b.scrollWidth <= b.clientWidth + 1; })"
HID = "() => { const f = document.querySelector('.foot').getBoundingClientRect().top; return [...document.querySelectorAll('#board .cell.cur')].every(c => c.getBoundingClientRect().bottom <= f + 1); }"
def press(pg, w, v0):                     # 値 w を画面のボタンで入れる
    if w == v0: pg.click('#dVals button:has-text("変わらず")'); return
    pg.click(f'#dVals button[data-g="{w // 10}"]')
    pg.locator('#dVals button', has_text=str(w)).first.click()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    for (w, h, size) in [(390, 844, 'm'), (390, 640, 'l')]:
        tag = f'{w}x{h} {size}'; ctx, pg, errs = page(b, w, h, {'focus': 253, 'size': size})
        chk(f'[{tag}] みだれ打ちが手に入っている', pg.evaluate("__navi.G.acts.some(a => a.t.id === 'midare')"))
        # 2回押しで入れる(1000℃ の1打目。上 0→28・中 変わらず・下 0→24)
        pg.evaluate(MI); idle(pg); chk(f'[{tag}] ボタンがはみ出さない(1段目)', pg.evaluate(FIT)); chk(f'[{tag}] 入れるマスが隠れない', pg.evaluate(HID))
        F0 = pg.evaluate('__navi.s.F')
        press(pg, 25, 0); chk(f'[{tag}] 次のマスへ進む', pg.evaluate('__navi.pend.cur') == 2)
        press(pg, 0, 0); press(pg, 24, 0); pg.click('#dOk'); idle(pg)
        s = pg.evaluate('({v: __navi.s.v, F: __navi.s.F, T: __navi.s.temp})'); chk(f'[{tag}] 値・集中力・温度 {s}', s['v'][0] == 25 and s['v'][2] == 0 and s['v'][4] == 24 and s['F'] == F0 - 7 and s['T'] == 950)
        pg.click('#undo'); idle(pg); chk(f'[{tag}] 戻すで元に戻る', pg.evaluate('__navi.s.v[0] + __navi.s.v[4]') == 0)
        # 高い温度・大きい値の見た目
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [312,null,180,null,262,null]; s.first = false; s.F = 150; })"); idle(pg); pg.evaluate(MI); idle(pg)
        chk(f'[{tag}] 1段目の候補', pg.locator('#dVals button[data-g]').count() >= 6 and pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_1.png')
        pg.click('#dVals button[data-g="34"]'); chk(f'[{tag}] 2段目の候補', pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_2.png')
        pg.click('#dVals button[data-g="back"]'); chk(f'[{tag}] 戻るで1段目へ', pg.locator('#dVals button[data-g="34"]').count() == 1)
        # 外から値を渡す(200の倍数にならない温度)
        pg.evaluate("__navi.commitReels({0: 345, 2: 199, 4: 262})"); idle(pg); chk(f'[{tag}] 外から入れる', pg.evaluate('[__navi.s.v[0], __navi.s.v[2], __navi.s.v[4]]') == [345, 199, 262])
        # 1650→1600 で戻り: 割合の高いマス(上 480/508 > 中 285/308)
        pg.evaluate("__navi.mut(s => { s.temp = 1650; s.v = [480,null,285,null,300,null]; })"); idle(pg)
        pg.evaluate("__navi.startAct(__navi.G.acts.find(a => a.t.id === 'tataku' && a.tg[0] === 4)); __navi.commitReels({4: 320})"); idle(pg)
        chk(f'[{tag}] 戻りの帯・上が減る', pg.evaluate('__navi.pend && __navi.pend.ret && __navi.pend.retPred') == 0); pg.screenshot(path=f'{OUT}/yumon_{size}_3.png')
        pg.locator('#dVals button', has_text='466').click(); idle(pg); chk(f'[{tag}] 戻りの値が入る', pg.evaluate('__navi.s.v[0]') == 466)
        chk(f'[{tag}] エラー無し {errs[:2]}', not errs); ctx.close()
    # 最後まで打つ(本当の理想値で遊んで、画面の推奨どおりに外から値を入れる)
    for power in ['normal', 'max']:
        ctx, pg, errs = page(b, 390, 844, {'focus': 253}, power); n = 0; ends = []
        pg.evaluate("window.R = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(5)")
        for _ in range(60 if power == 'normal' else 6):
            idle(pg)
            r = pg.evaluate("""() => { const N = __navi, a = N.qs && N.qs[0].a; if(!a) return 'stop';
              const t = KajiGame.cloneState(N.s); KajiGame.play(N.G, t, a, window.ID = window.ID || [504, , 303, , 409], R);
              N.startAct(a); if(N.pend && !N.pend.ret){ const v = {}; for(const j of N.G.active) v[j] = t.ret && t.ret.j === j ? t.ret.from : t.v[j]; N.commitReels(v); }
              if(N.pend && N.pend.ret){ const j = N.pend.per[0].j; N.commitReels({ [j]: t.v[j] }); }
              return JSON.stringify(N.s.v.filter(x => x !== null)) === JSON.stringify(t.v.filter(x => x !== null)) && N.s.F === t.F && N.s.temp === t.temp ? 'ok' : 'NG ' + a.t.id + JSON.stringify([N.s.v, t.v, N.s.F, t.F]); }""")
            ends.append(r); n += 1
            if r != 'ok': break
        chk(f'[{power}] 最後まで打てる {n}手 {ends[-1]}', ends[-1] in ('stop', 'ok') and not errs)
        if power == 'normal': print('  終わり', pg.evaluate("JSON.stringify([__navi.s.v, __navi.s.F, __navi.s.temp])")); pg.screenshot(path=f'{OUT}/yumon_end.png')
        # ほかの商材にはみだれ打ちが出ない
        pg.select_option('#item', 'orb'); pg.wait_for_function('window.__navi.item === "orb"'); chk(f'[{power}] オーブにみだれ打ちは出ない', not pg.evaluate("__navi.G.acts.some(a => a.t.id === 'midare')")); ctx.close()
    b.close()
print('ALL OK' if not ng else f'NG {len(ng)}: {ng}')
