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
    if w == v0: pg.click('#dVals button:has-text("変わらず")'); return 1
    n = 1
    if pg.locator('#dVals button[data-g]').count():
        if not pg.locator(f'#dVals button[data-g="{w // 10}"]').count(): pg.click('#dVals button[data-g="more"]'); n += 1
        pg.click(f'#dVals button[data-g="{w // 10}"]'); n += 1
    pg.evaluate("w => [...document.querySelectorAll('#dVals button')].find(b => b.firstChild.nodeValue === String(w)).click()", w); return n

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    for (w, h, size) in [(390, 844, 'm'), (390, 640, 'l')]:
        tag = f'{w}x{h} {size}'; ctx, pg, errs = page(b, w, h, {'focus': 253, 'size': size})
        chk(f'[{tag}] みだれ打ちが手に入っている', pg.evaluate("__navi.G.acts.some(a => a.t.id === 'midare')"))
        # 2回押しで入れる(1000℃ の1打目。上 0→28・中 変わらず・下 0→24)
        pg.evaluate(MI); idle(pg); chk(f'[{tag}] ボタンがはみ出さない(1段目)', pg.evaluate(FIT)); chk(f'[{tag}] 入れるマスが隠れない', pg.evaluate(HID))
        F0 = pg.evaluate('__navi.s.F')
        press(pg, 25, 0); chk(f'[{tag}] 次のマスへ進む', pg.evaluate('__navi.pend.cur') == 2)
        press(pg, 0, 0); press(pg, 24, 0); idle(pg)
        s = pg.evaluate('({v: __navi.s.v, F: __navi.s.F, T: __navi.s.temp})'); chk(f'[{tag}] 値・集中力・温度 {s}', s['v'][0] == 25 and s['v'][2] == 0 and s['v'][4] == 24 and s['F'] == F0 - 7 and s['T'] == 950)
        pg.click('#undo'); idle(pg); chk(f'[{tag}] 戻すで元に戻る', pg.evaluate('__navi.s.v[0] + __navi.s.v[4]') == 0)
        # 高い温度・大きい値の見た目
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [312,null,180,null,262,null]; s.first = false; s.F = 150; })"); idle(pg); pg.evaluate(MI); idle(pg)
        chk(f'[{tag}] 1段目の候補', pg.locator('#dVals button[data-g]').count() >= 6 and pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_1.png')
        pg.click('#dVals button[data-g="34"]'); chk(f'[{tag}] 2段目の候補', pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_2.png')
        pg.click('#dVals button[data-g="back"]'); chk(f'[{tag}] 戻るで1段目へ', pg.locator('#dVals button[data-g="34"]').count() == 1)
        # 外から値を渡す(200の倍数にならない温度)
        pg.evaluate("__navi.commitReels({0: 345, 2: 199, 4: 262})"); idle(pg); chk(f'[{tag}] 外から入れる', pg.evaluate('[__navi.s.v[0], __navi.s.v[2], __navi.s.v[4]]') == [345, 199, 262])
        # 1650→1600 で戻り(画面のボタン): 終わった後の数字だけ押す。上が 480→466 に減ったのを逆算する
        pg.evaluate("__navi.mut(s => { s.temp = 1650; s.v = [480,null,285,null,300,null]; })"); idle(pg)
        pg.evaluate("__navi.startAct(__navi.G.acts.find(a => a.t.id === 'tataku' && a.tg[0] === 4))"); idle(pg)
        chk(f'[{tag}] 戻りの回: 叩いたマスから聞く', pg.evaluate('__navi.pend.cur') == 4 and pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_4.png')
        press(pg, 320, 300); pg.screenshot(path=f'{OUT}/yumon_{size}_5.png'); chk(f'[{tag}] 戻りの回: 今入れるマスが光る', pg.evaluate("document.querySelector('#board .cell.cur').dataset.i === '0' && document.querySelector('#board .cell.cur').classList.contains('hit')")); chk(f'[{tag}] 戻りの回: 叩いていないマスは6択', pg.locator('#dVals button').count() == 6 and pg.evaluate(FIT) and pg.evaluate(HID))
        press(pg, 466, 480); press(pg, 285, 285); idle(pg)
        g = pg.evaluate("({v: __navi.s.v, T: __navi.s.temp, p: !!__navi.pend, L: JSON.parse(localStorage.getItem('kajiNaviRetLog')).slice(-1)[0]})")
        chk(f'[{tag}] 戻りの回: 数字がそのまま入り、上が減ったと分かる {g["v"]}', g['v'][0] == 466 and g['v'][2] == 285 and g['v'][4] == 320 and g['T'] == 1600 and not g['p'] and g['L']['pick'] == 0 and g['L']['before'][0] == 480)
        # 外から値を渡す時は今までどおり(叩いた後の値 → 戻りの値)。1650→1600 で戻り: 割合の高いマス(上 480/508 > 中 285/308)
        pg.evaluate("__navi.mut(s => { s.temp = 1650; s.v = [480,null,285,null,300,null]; })"); idle(pg)
        pg.evaluate("__navi.startAct(__navi.G.acts.find(a => a.t.id === 'tataku' && a.tg[0] === 4)); __navi.commitReels({4: 320})"); idle(pg)
        chk(f'[{tag}] 戻りの帯・上が減る', pg.evaluate('__navi.pend && __navi.pend.ret && __navi.pend.retPred') == 0); pg.screenshot(path=f'{OUT}/yumon_{size}_3.png')
        pg.locator('#dVals button', has_text='466').click(); idle(pg); chk(f'[{tag}] 戻りの値が入る', pg.evaluate('__navi.s.v[0]') == 466)
        chk(f'[{tag}] エラー無し {errs[:2]}', not errs); ctx.close()
    # ボタンだけで1局打つ: ゲームの画面に出ている数字を押していく
    ctx, pg, errs = page(b, 390, 844, {'focus': 253}); taps = 0; n = 0; res = ''
    pg.evaluate("window.R = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(11); window.ID = [504, , 303, , 409]")
    for _ in range(60):
        idle(pg)
        t = pg.evaluate("() => { const N = __navi, a = N.qs[0].a; if(!a) return null; const t = KajiGame.cloneState(N.s); KajiGame.play(N.G, t, a, ID, R); return { v: t.v, F: t.F, T: t.temp, area: !!a.t.area, ret: t.ret }; }")
        if t is None: res = '仕上げ'; break
        n += 1
        if not t['area']: pg.click('#go'); taps += 1; idle(pg)
        if not t['area'] and t['ret']: pg.evaluate("w => [...document.querySelectorAll('#dVals button')].find(b => b.textContent.trim() === String(w)).click()", t['v'][t['ret']['j']]); taps += 1
        if t['area']:
            k = 0
            while k < 5:
                j = pg.evaluate("() => { const c = document.querySelector('#board .cell.cur') || document.querySelector('#board .cell.hit'); return +c.dataset.i; }")
                v0 = pg.evaluate('j => __navi.s.v[j]', j)
                sw = pg.locator('#critSw').is_visible() and pg.evaluate("w => ![...document.querySelectorAll('#dVals button')].some(b => b.textContent === String(w))", t['v'][j]) and not pg.locator('#dVals button[data-g]').count()
                if sw: pg.click('#critSw'); taps += 1
                taps += press(pg, t['v'][j], v0) if pg.locator('#dVals .rb, #dVals [data-g]').count() else (pg.evaluate("w => [...document.querySelectorAll('#dVals button')].find(b => b.firstChild.nodeValue === String(w)).click()", t['v'][j]) or 1); k += 1
                if pg.evaluate('T => __navi.s.temp === T && !__navi.pend', t['T']): break
        idle(pg); g = pg.evaluate('({v: __navi.s.v, F: __navi.s.F, T: __navi.s.temp})')
        if g != {'v': t['v'], 'F': t['F'], 'T': t['T']}: res = f'NG {g} {t}'; break
    chk(f'ボタンだけで1局 {n}手・{taps}回押した {res} {errs[:1]}', res == '仕上げ' and not errs); ctx.close()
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
        # 必殺: たまったら ヘパイトスの炎 が候補に入り、使うと次の一打は必ず会心(理想値で止まる)
        pg.evaluate("__navi.mut(s => { s.temp = 950; s.v = [480,null,280,null,404,null]; s.first = false; s.F = 45; s.hs = 1; s.bel = s.bel.map(b => b && b.map(() => 1 / b.length)); })"); idle(pg)
        h = pg.evaluate("({ n: __navi.net.ver, has: __navi.qs.some(x => x.a && x.a.t.hs), q: (x => x.q2 !== undefined ? x.q2 : x.q)(__navi.qs[0]), top: __navi.qs[0].a && __navi.qs[0].a.t.id })")
        chk(f'[{power}] 必殺が候補に入る・ネットが必殺を知っている {h}', h['n'] == 4 and h['has'] and h['q'] > 0.5)
        pg.evaluate("__navi.startAct(__navi.qs.find(x => x.a && x.a.t.hs).a)"); idle(pg)
        h = pg.evaluate("({ hs: __navi.s.hs, T: __navi.s.temp, top: __navi.qs[0].a && __navi.qs[0].a.t.id })"); chk(f'[{power}] 使うと効果中 {h}', h['hs'] == 2 and h['T'] == 900)
        pg.screenshot(path=f'{OUT}/yumon_hs_{power}.png')
        pg.evaluate("__navi.startAct(__navi.G.acts.find(a => a.t.id === 'jouge' && a.tg[0] === 0)); __navi.commitReels({0: 504, 2: 303})"); idle(pg)
        chk(f'[{power}] 効果中に叩くと理想値が決まる', pg.evaluate("__navi.s.hs === 0 && Math.max(...__navi.s.bel[0]) === 1 && Math.max(...__navi.s.bel[2]) === 1") and not errs)
        # ほかの商材にはみだれ打ちが出ない
        pg.select_option('#item', 'orb'); pg.wait_for_function('window.__navi.item === "orb"'); chk(f'[{power}] オーブにみだれ打ちは出ない', not pg.evaluate("__navi.G.acts.some(a => a.t.id === 'midare')")); ctx.close()
    b.close()
print('ALL OK' if not ng else f'NG {len(ng)}: {ng}')
