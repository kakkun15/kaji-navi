# 幽紋刀のかんたん画面(ui/easy.js): つかいかた・技→数字→会心の質問・もどる・直す・ひっさつ・外から commitReels・最後まで打てる・ほかの商材は今までの画面。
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
    pg.wait_for_function('window.__navi && !window.__navi.busy && (window.__navi.qs || window.__navi.s.dead || window.__navi.pend)', timeout=60000); pg.wait_for_timeout(60); None
INIT = "window.__ezNoGuard = 1; if(!sessionStorage.getItem('x')){ sessionStorage.setItem('x','1'); localStorage.clear(); localStorage.setItem('kajiNaviCfgV2', '%s'); localStorage.setItem('kajiNaviPowerV1','%s'); localStorage.setItem('kajiNaviVoiceV1','0'); }"
def page(b, w, h, cfg, power='normal'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=2)
    ctx.add_init_script(INIT % (json.dumps(cfg), power))
    pg = ctx.new_page(); pg.set_default_timeout(6000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__navi && window.__navi.s'); idle(pg)
    pg.select_option('#item', 'yumon'); pg.wait_for_function('window.__navi.item === "yumon"'); idle(pg)
    return ctx, pg, errs
FIT = "() => [...document.querySelectorAll('#ez button, #ez .eq2, #ez .en, .cell.ez')].every(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth + 0.5 && r.left >= -0.5 && b.scrollWidth <= b.clientWidth + 1; })"
SEEN = "() => { const r = document.querySelector('#ez').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }"
STEP = "() => document.querySelector('#ez .ek:not(.off)') ? 'num' : document.querySelector('#ez [data-e=okall]') ? 'ok' : document.querySelector('#ez .ey') ? 'ask' : document.querySelector('#ez [data-e=end]') ? 'end' : 'use'"
CUR = "() => +document.querySelector('#ez .ec .cur').dataset.c"
def key(pg, w, v0):                        # 1マス分を数字キーで打つ。押した回数
    if w == v0: pg.click('#ez [data-e=same]'); return 1
    n = 0
    for d in str(w): pg.click(f'#ez [data-d="{d}"]'); n += 1
    if pg.locator('#ez [data-e=force]').count() and f'{w} のまま次へ' in pg.inner_text('#ez [data-e=force]'): pg.click('#ez [data-e=force]'); n += 1      # まず出ない数字は聞き直される
    return n
def put3(pg, vals):                        # いま聞かれているマスから順に入れる
    n = 0
    while pg.evaluate(STEP) == 'num' and n < 20:
        j = pg.evaluate(CUR); n += key(pg, vals[j], pg.evaluate('j => __navi.s.v[j]', j))
    return n
SEED = "window.R = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(%d)"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    for (w, h, size) in [(390, 844, 'm'), (360, 640, 'l')]:
        tag = f'{w}x{h} {size}'; ctx, pg, errs = page(b, w, h, {'focus': 253, 'size': size})
        chk(f'[{tag}] はじめてなら つかいかたが出る', pg.is_visible('#ezH')); pg.click('#ezHok'); chk(f'[{tag}] 閉じる', not pg.is_visible('#ezH'))
        chk(f'[{tag}] 最初の画面: 技の名前と「使ったよ」が見える', pg.evaluate(STEP) == 'use' and pg.evaluate(SEEN) and pg.evaluate(FIT) and '火力上げ' in pg.inner_text('#ez') and not pg.is_visible('.foot'))
        pg.click('#ez [data-e=done]'); idle(pg); chk(f'[{tag}] 火力上げが進む', pg.evaluate('__navi.s.temp') > 1000)
        pg.click('#ez [data-e=undo]'); idle(pg); chk(f'[{tag}] 1つ前に もどる', pg.evaluate('__navi.s.temp') == 1000)
        # 戻りが来る みだれ打ち(1650→1600)。数字だけ入れる
        pg.evaluate("__navi.mut(s => { s.temp = 1650; s.v = [312,null,180,null,262,null]; s.first = false; s.F = 150; })"); idle(pg)
        sz = pg.evaluate("[...new Set([...document.querySelectorAll('#ez *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.closest('.ec b')).map(e => getComputedStyle(e).fontSize))]"); chk(f'[{tag}] 文字の大きさは3つまで {sz}', len(sz) <= 3)
        chk(f'[{tag}] 盤面の3行がいつも見える', pg.locator('#ez .ec button').count() == 3)
        chk(f'[{tag}] みだれ打ちが出る', 'みだれ打ち' in pg.inner_text('#ez .en')); chk(f'[{tag}] 使う前は数字キーが出ない', pg.locator('#ez .ek').count() == 0)
        ROW = "document.querySelector('#ez .ec').getBoundingClientRect().top"; y0 = pg.evaluate(ROW)
        pg.click('#ez [data-e=next]'); y1 = pg.evaluate(ROW); chk(f'[{tag}] 盤面の場所が動かない {y0:.0f} → {y1:.0f}', abs(y0 - y1) < 1); chk(f'[{tag}] 温度・集中力は使った後の値', pg.inner_text('#ez .ebs').split()[1] == '1600' and pg.inner_text('#ez .ebs').split()[3] == '143'); chk(f'[{tag}] 数字の画面が収まる', pg.evaluate(STEP) == 'num' and pg.evaluate(SEEN) and pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_num.png')
        key(pg, 345, 312); chk(f'[{tag}] 打ち終わると次のマスへ', pg.evaluate(CUR) == 2)
        pg.click('#ez [data-d="9"]'); pg.click('#ez [data-d="9"]'); pg.click('#ez [data-d="9"]'); chk(f'[{tag}] 出ないはずの数字: 画面は変わらず行が黄色い', pg.is_visible('#ez .ec .cur.bad') and pg.evaluate(STEP) == 'num' and pg.evaluate(CUR) == 2 and pg.evaluate(FIT) and pg.evaluate(SEEN)); pg.click('#ez [data-d="1"]'); chk(f'[{tag}] そのまま打つと上書き', pg.locator('#ez .bad').count() == 0 and pg.inner_text('#ez .ec .cur b').startswith('1')); pg.click('#ez [data-e=back]')
        pg.click('#ez [data-e=undo]'); chk(f'[{tag}] もどると1つ前のマス', pg.evaluate(CUR) == 0); key(pg, 331, 312)
        key(pg, 180, 180); key(pg, 262, 262); chk(f'[{tag}] おなじ? の画面', pg.evaluate(STEP) == 'ok' and pg.evaluate(SEEN) and pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_ok.png')
        pg.click('#ez [data-c="4"]'); key(pg, 290, 262)
        chk(f'[{tag}] 1つだけ直せる', pg.evaluate(STEP) == 'ok' and '290' in pg.inner_text('#ez .ec')); pg.click('#ez [data-e=okall]'); idle(pg)
        pg.click('#ez [data-e=undo]'); idle(pg); chk(f'[{tag}] 決めた後に もどると、入れた数字が残っている', pg.evaluate(STEP) == 'ok' and '331' in pg.inner_text('#ez .ec')); pg.click('#ez [data-e=okall]'); idle(pg)
        chk(f'[{tag}] 入った', pg.evaluate('[__navi.s.v[0], __navi.s.v[2], __navi.s.v[4], __navi.s.temp, __navi.s.F]') == [331, 180, 290, 1600, 143])
        # 会心を聞く: ねらい打ちで上がゴールに入った時
        pg.evaluate("__navi.mut(s => { s.temp = 950; s.v = [488,null,304,null,408,null]; s.F = 40; s.bel = s.bel.map((b, i) => b && b.map((x, k) => i === 0 ? 1 / 9 : k === 4 ? 1 : 0)); })"); idle(pg)
        pg.click('#ez [data-e=help]'); pg.click('#ezOther'); pg.click('#ezOl [data-id=nerai]'); pg.locator('#ezOl button', has_text='上').click(); idle(pg)
        nm = 'ちがう技: ねらい打ち'; chk(f'[{tag}] ちがう技を選ぶと すぐ数字の画面', pg.evaluate(STEP) == 'num'); put3(pg, {0: 502, 2: 304, 4: 408}); pg.click('#ez [data-e=okall]'); chk(f'[{tag}] 会心が出たか聞く({nm})', pg.evaluate(STEP) == 'ask' and pg.evaluate(FIT)); pg.screenshot(path=f'{OUT}/yumon_{size}_ask.png')
        pg.click('#ez [data-e=yes]'); idle(pg); chk(f'[{tag}] 会心なら理想値が決まる', pg.evaluate('Math.max(...__navi.s.bel[0])') > 0.99 and pg.evaluate('__navi.s.v[0]') == 502)
        pg.click('#ez [data-e=undo]'); idle(pg); chk(f'[{tag}] 1つだけの時も「なおす」で直せる', pg.evaluate(STEP) == 'ok' and '502' in pg.inner_text('#ez .ec')); pg.click('#ez [data-c="0"]'); key(pg, 503, 488); pg.click('#ez [data-e=okall]'); pg.click('#ez [data-e=dk]'); idle(pg); chk(f'[{tag}] 直した数字が入る', pg.evaluate('__navi.s.v[0]') == 503 and pg.evaluate(FIT))
        # 打ちかけの数字は、ほかのマスを押しても消えない・同じ技が続く時の言葉
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [100,null,90,null,120,null]; s.F = 200; s.hs = 0; })"); idle(pg); pg.click('#ez .main'); pg.click('#ez [data-d="1"]'); pg.click('#ez [data-d="2"]'); pg.click('#ez [data-c="2"]'); key(pg, 90, 90); pg.click('#ez [data-c="0"]') if pg.evaluate(CUR) != 0 else None
        chk(f'[{tag}] 打ちかけが残る', '12' in pg.inner_text('#ez .ec .cur')); pg.click('#ez [data-d="1"]'); key(pg, 163, 120); pg.click('#ez [data-e=okall]'); idle(pg)
        chk(f'[{tag}] 同じ技が続くと「もう1回」', 'みだれ打ち' not in pg.inner_text('#ez .en') or '続けて同じ技' in pg.inner_text('#ez .es small'))
        pg.evaluate("__navi.mut(s => { s.temp = 950; s.v = [488,null,290,null,404,null]; s.F = 45; s.hs = 0; })"); idle(pg); chk(f'[{tag}] 叩くマスが盤面で光る', pg.evaluate("[...document.querySelectorAll('#ez .ec .hit')].map(b => +b.dataset.i).join() === __navi.qs[0].a.tg.join()") and pg.evaluate(SEEN))
        # 次へ: 打ちかけでも押せる・空なら押せない。1字消すは、次の行に進んだ後でも前の行の1字を消す
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [100,null,90,null,120,null]; s.F = 200; s.hs = 0; })"); idle(pg); pg.click('#ez .main')
        chk(f'[{tag}] 次へ:中(空なら押せない)', '次へ:中' in pg.inner_text('#ez .fwd') and pg.locator('#ez .fwd:disabled').count() == 1 and pg.evaluate(FIT))
        pg.click('#ez [data-d="1"]'); pg.click('#ez [data-d="2"]'); chk(f'[{tag}] あと1桁が数字の横に出る', 'あと1桁' in pg.inner_text('#ez .ec .cur') and pg.evaluate(FIT)); pg.click('#ez .fwd'); chk(f'[{tag}] 途中で次へを押すと聞き直す', pg.is_visible('#ez [data-e=force]')); pg.evaluate('window.__ezNoGuard = 0'); pg.click('#ez .fwd'); pg.click('#ez .fwd'); chk(f'[{tag}] 次へ の二度押しで変な数字が通らない', pg.evaluate(CUR) == 0); pg.evaluate('window.__ezNoGuard = 1')
        key(pg, 121, 100); pg.click('#ez [data-e=back]'); chk(f'[{tag}] 1字消すで前の行に戻って1字消える', pg.evaluate(CUR) == 0 and '12' in pg.inner_text('#ez .ec .cur') and '121' not in pg.inner_text('#ez .ec .cur')); pg.click('#ez [data-d="1"]')
        key(pg, 90, 90); key(pg, 163, 120)
        # 確認の画面でも、上の段の印で ひっさつを伝えられる。数値を直しに戻っても消えない
        pg.click('#ezHsB'); chk(f'[{tag}] 確認の途中で ひっさつを伝えても画面は変わらない', pg.evaluate(STEP) == 'ok' and pg.evaluate('__navi.s.hs') == 1 and '121' in pg.inner_text('#ez .ec') and pg.evaluate(FIT) and pg.evaluate(SEEN)); pg.screenshot(path=f'{OUT}/yumon_{size}_okhs.png'); pg.click('#ez [data-e=okall]'); idle(pg)
        chk(f'[{tag}] たまった・数値も入った', pg.evaluate('[__navi.s.hs, __navi.s.v[0], __navi.s.v[4]]') == [1, 121, 163]); pg.click('#ez [data-e=undo]'); idle(pg); chk(f'[{tag}] 戻しても ひっさつは消えない', pg.evaluate('__navi.s.hs') == 1 and pg.evaluate(STEP) == 'ok' and '121' in pg.inner_text('#ez .ec')); pg.click('#ezHsB'); chk(f'[{tag}] もう一度押すと取り消し', pg.evaluate('__navi.s.hs') == 0 and pg.evaluate(STEP) == 'ok')
        # 決めた後でも、盤面の行を押せばその数値を直せる
        pg.click('#ez [data-e=okall]'); idle(pg); pg.click('#ez .ec [data-i="0"]'); idle(pg); chk(f'[{tag}] 決めた後に行を押すと直せる', pg.evaluate(STEP) == 'num' and pg.evaluate(CUR) == 0); key(pg, 120, 100); pg.click('#ez [data-e=okall]'); idle(pg); chk(f'[{tag}] 直した数値が入る(行から)', pg.evaluate('__navi.s.v[0]') == 120)
        # 二度押しで確認を素通りしない
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [100,null,90,null,100,null]; })"); idle(pg); pg.click('#ez .main'); key(pg, 100, 100); key(pg, 90, 90); pg.click('#ez [data-d="1"]'); pg.click('#ez [data-d="4"]'); pg.evaluate("window.__ezNoGuard = 0")
        r0 = pg.locator('#ez [data-d="3"]').bounding_box(); X, Y = r0['x'] + r0['width'] / 2, r0['y'] + r0['height'] / 2; pg.touchscreen.tap(X, Y); pg.wait_for_timeout(100); pg.touchscreen.tap(X, Y); pg.wait_for_timeout(600); pg.touchscreen.tap(X, Y); pg.wait_for_timeout(150)
        gap = pg.evaluate("document.querySelector('#ez [data-e=okall]').getBoundingClientRect().top - document.querySelector('#ez .ec').getBoundingClientRect().bottom"); chk(f'[{tag}] 確認のボタンは盤面のすぐ下 {gap:.0f}', 0 <= gap < 20)
        chk(f'[{tag}] 二度押しで確認を素通りしない', pg.evaluate(STEP) == 'ok' and pg.evaluate('__navi.s.temp') == 1950); 
        for d in '123456789':      # 最後の数字がどのキーでも、ゆっくりの二度押し(0.6秒)で確認・戻る・困った時に当たらない
            pg.wait_for_timeout(750); pg.click('#ez .ec [data-c="4"]'); q = pg.locator(f'#ez [data-d="{d}"]').bounding_box(); X, Y = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2; pg.wait_for_timeout(450)
            for ten in '12345':      # その数字で終わる、出うる数値を探す
                pg.click('#ez [data-d="1"]'); pg.click(f'#ez [data-d="{ten}"]'); pg.touchscreen.tap(X, Y); pg.wait_for_timeout(50)
                if pg.evaluate(STEP) == 'ok': break
            pg.wait_for_timeout(500); pg.touchscreen.tap(X, Y); pg.wait_for_timeout(80)
            if pg.evaluate(STEP) != 'ok' or pg.evaluate('__navi.s.temp') != 1950 or pg.is_visible('#ezM'): chk(f'[{tag}] {d} の二度押し {pg.evaluate(STEP)}', False); break
        else: chk(f'[{tag}] どの数字キーの二度押しでも素通りしない', True)
        pg.wait_for_timeout(750); pg.click('#ez [data-e=okall]'); idle(pg); chk(f'[{tag}] 少し待てば押せる', pg.evaluate('__navi.s.temp') == 1900); pg.wait_for_timeout(450); pg.evaluate("window.__ezNoGuard = 1")
        # まず出ない数字(会心が4回続いた時だけの 171)は「ほんとに?」と聞く。17 は止まらずに進む
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [0,null,0,null,0,null]; s.F = 220; s.hs = 0; })"); idle(pg); pg.click('#ez .main'); key(pg, 17, 0); chk(f'[{tag}] 17 で次へ進む', pg.evaluate(CUR) == 2)
        pg.click('#ez [data-c="0"]'); key(pg, 17, 0); chk(f'[{tag}] 直す時も 17 で進む', pg.evaluate(CUR) == 2)
        for d in '165': pg.click(f'#ez [data-d="{d}"]') if pg.locator(f'#ez [data-d="{d}"]').count() else None
        chk(f'[{tag}] 出そうにない数字は聞く', pg.evaluate(STEP) != 'ok' ); pg.evaluate("__navi.mut(s => {})")
        # 技の画面で ひっさつを伝えると、技を選び直す。前の案内を使っていた時は、下の1行からその技の数値へ
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [100,null,90,null,120,null]; s.F = 200; s.hs = 0; })"); idle(pg); pg.evaluate("__navi.mut(s => { s.temp = 1350; s.v = [460,null,255,null,345,null]; s.F = 150; })"); idle(pg); a0 = pg.evaluate('(x => [x.t.id, x.tg.join()])(__navi.qs[0].a)')
        pg.click('#ezHsB'); idle(pg); a1 = pg.evaluate('(x => [x.t.id, x.tg.join()])(__navi.qs[0].a)'); chk(f'[{tag}] ひっさつを伝えると技を選び直す {a0} → {a1}', a0 != a1 and pg.evaluate('__navi.s.hs') == 1 and pg.is_visible('#ez [data-e=was]') and pg.evaluate(FIT) and pg.evaluate(SEEN)); pg.screenshot(path=f'{OUT}/yumon_{size}_was.png')
        pg.click('#ez [data-e=was]'); idle(pg); chk(f'[{tag}] もう使っていた技の数値を入れられる', pg.evaluate(STEP) == 'num' and pg.evaluate('__navi.s.hs') == 1); put3(pg, {0: 460, 2: 255, 4: 385}); pg.click('#ez [data-e=okall]'); pg.click('#ez [data-e=dk]') if pg.evaluate(STEP) == 'ask' else None; idle(pg); chk(f'[{tag}] 入った(もう使っていた技)', pg.evaluate('[__navi.s.v[0], __navi.s.v[4], __navi.s.hs, __navi.s.temp]') == [460, 385, 1, 1200])
        pg.evaluate("__navi.reset()"); idle(pg); pg.click('#ezHsB'); idle(pg); chk(f'[{tag}] 開幕でも伝えられる', pg.evaluate('__navi.s.hs') == 1 and pg.get_attribute('#ezHsB', 'aria-checked') == 'true' and pg.locator('#ez [data-e=was]').count() == 0)
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [100,null,90,null,120,null]; s.F = 200; s.hs = 0; })"); idle(pg)
        pg.evaluate("__navi.mut(s => { s.hs = 0; })"); pg.click('#ez [data-e=help]'); pg.click('#ezFix'); pg.click('#ezFok'); idle(pg)
        pg.click('#ez .main'); put3(pg, {0: 121, 2: 90, 4: 163}); pg.click('#ezHsB'); chk(f'[{tag}] 数字が残っている', pg.evaluate(STEP) == 'ok' and '121' in pg.inner_text('#ez .ec')); pg.click('#ez [data-e=okall]'); idle(pg)
        chk(f'[{tag}] その後も たまったまま', pg.evaluate('[__navi.s.hs, __navi.s.v[0]]') == [1, 121])
        # ひっさつ・数字を直す
        pg.evaluate("__navi.mut(s => { s.temp = 1950; s.v = [100,null,90,null,120,null]; s.F = 200; s.hs = 0; })"); idle(pg); pg.click('#ezHsB'); idle(pg); chk(f'[{tag}] ひっさつを押すと たまる', pg.evaluate('__navi.s.hs') == 1 and pg.get_attribute('#ezHsB', 'aria-checked') == 'true')
        pg.click('#ez [data-e=help]'); pg.click('#ezFix'); pg.click('#ezFx [data-f="2"]'); pg.click('#ezFx [data-d="9"]'); pg.click('#ezFx [data-d="7"]'); pg.click('#ezFx [data-d="x"]'); pg.click('#ezFx [data-d="5"]'); chk(f'[{tag}] 直す画面が収まる', pg.evaluate("document.querySelector('#ezF .sheet').getBoundingClientRect().bottom <= innerHeight")); pg.screenshot(path=f'{OUT}/yumon_{size}_fix.png'); pg.click('#ezFok'); idle(pg); chk(f'[{tag}] 数字を直せる', pg.evaluate('__navi.s.v[2]') == 95 and '中 95' in pg.inner_text('#toast') and pg.evaluate(FIT))
        # 外から値を渡す(startAct → commitReels → 戻り)は今までどおり
        pg.evaluate("__navi.mut(s => { s.temp = 1650; s.v = [480,null,285,null,300,null]; s.hs = 0; })"); idle(pg)
        pg.evaluate("__navi.startAct(__navi.G.acts.find(a => a.t.id === 'tataku' && a.tg[0] === 4)); __navi.commitReels({4: 320})"); idle(pg)
        chk(f'[{tag}] 外から: 戻りの帯・上が減る', pg.evaluate('__navi.pend && __navi.pend.ret && __navi.pend.retPred') == 0 and pg.is_visible('.foot'))
        pg.evaluate("__navi.commitReels({0: 466})"); idle(pg); chk(f'[{tag}] 外から: 戻りの値が入る', pg.evaluate('__navi.s.v[0]') == 466 and pg.evaluate(STEP) in ('use', 'end'))
        chk(f'[{tag}] エラー無し {errs[:2]}', not errs); ctx.close()
    # ボタンだけで最後まで打つ(ゲームの画面に出ている数字を写す。ひっさつも出す)
    for sd in [11, 12]:
        ctx, pg, errs = page(b, 390, 844, {'focus': 253}); pg.click('#ezHok'); taps = n = asked = 0; res = ''; pg.evaluate(SEED % sd); pg.evaluate("window.ID = [504, , 303, , 409]")
        for _ in range(70):
            idle(pg); st = pg.evaluate(STEP)
            if st == 'end': res = '仕上げ'; break
            if n == 5 and sd == 12 and not pg.evaluate('__navi.s.hs'): pg.click('#ezHsB'); idle(pg)
            k = int(pg.get_attribute('#ez .main', 'data-n')); n += 1
            t = pg.evaluate("k => { const N = __navi, a = N.qs[0].a; const t = KajiGame.cloneState(N.s); let ob = []; for(let q = 0; q < k; q++) ob = KajiGame.play(N.G, t, a, ID, R); return { v: t.v, F: t.F, T: t.temp, hs: t.hs, crit: (ob || []).some(o => o.crit) }; }", k)
            pg.click('#ez .main'); taps += 1; pg.wait_for_timeout(30)
            if pg.evaluate(STEP) == 'num': taps += put3(pg, t['v'])
            if pg.evaluate(STEP) == 'ok': pg.click('#ez [data-e=okall]'); taps += 1
            if pg.evaluate(STEP) == 'ask': pg.click('#ez [data-e=yes]' if t['crit'] else '#ez [data-e=no]'); taps += 1; asked += 1
            idle(pg); g = pg.evaluate('({v: __navi.s.v, F: __navi.s.F, T: __navi.s.temp, hs: __navi.s.hs})')
            if any(g[x] != t[x] for x in ('v', 'F', 'T', 'hs')): res = f'NG {g} {t}'; break
        chk(f'ボタンだけで1局(種{sd}) {n}手・{taps}回押した・会心を{asked}回聞いた {res} {errs[:1]}', res == '仕上げ' and not errs); ctx.close()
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
