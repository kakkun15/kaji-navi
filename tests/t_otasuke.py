# お助け(もうけ・とくぎの並び): 開く・値段を入れる・残る・計算が合う・商材どうしで値段がつながる・並びの表・幽紋刀の画面からも開ける・今までの局面が変わらない
# python3 tests/t_otasuke.py   スクショは OUT(既定 /tmp)に出す
import os, json
from playwright.sync_api import sync_playwright
OUT = os.environ.get('OUT', '/tmp')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
import serve
URL = serve.url(ROOT)
ng = []
def chk(name, ok):
    print(('OK ' if ok else 'NG ') + name)
    if not ok: ng.append(name)
INIT = "if(!sessionStorage.getItem('x')){ sessionStorage.setItem('x','1'); localStorage.clear(); localStorage.setItem('kajiNaviCfgV2', '%s'); localStorage.setItem('kajiNaviPowerV1','normal'); localStorage.setItem('kajiNaviVoiceV1','0'); }"
def page(b, w=390, h=844, focus=253):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=2)
    ctx.add_init_script(INIT % json.dumps({'focus': focus})); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__navi && window.__navi.s && !window.__navi.busy'); return pg, errs
def put(pg, n, v): pg.fill(f'#otB input[data-n="{n}"] >> nth=0', str(v))
def row(pg, k): return pg.inner_text(f'#otB .otl [data-k="{k}"]')
def wide(pg): return pg.evaluate("(() => { const s = document.querySelector('#otM .sheet'); return [...s.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className || e.id || e.tagName); })()")
P = {'ようせいのひだね': 2000, '汗と涙の結晶': 1500, '虹色のオーブ': 10000, '光の鍛冶ハンマー ★3': 600000, '超ようせいのひだね': 100000}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    pg, errs = page(b)
    pg.select_option('#item', 'hidane'); pg.wait_for_function('!__navi.busy && __navi.qs'); before = pg.evaluate('JSON.stringify(__navi.s)')
    pg.screenshot(path=f'{OUT}/ot0.png')
    pg.click('#otOpen'); chk('お助けが開く・11商材', pg.locator('#otB .otl button').count() == 11)
    chk('まだ何も入っていない', '0/11' in pg.inner_text('#otB'))
    pg.click('#otB [data-k="hidane"]'); chk('素材3つ・ハンマー・売値の5欄', pg.locator('#otB input').count() == 5)
    put(pg, 'ようせいのひだね', '２,０００'); chk('全角とコンマも読む', '✓ 2000G → 計 10万G' in pg.inner_text('#otB'))
    pg.press('#otB input >> nth=0', 'Enter'); chk('Enter で次の空の欄へ', pg.evaluate('document.activeElement.dataset.n') == '汗と涙の結晶')
    for n, v in P.items(): put(pg, n, v)
    # 手計算: 元手 2000*50 + 1500*99 + 10000*30 + 600000/30 = 568500、大成功 +381500、成功 −378500、失敗 −568500
    t = pg.inner_text('#otB'); chk('大成功・成功・失敗が手計算と合う ' + t.replace('\n', ' '), all(x in t for x in ['+38.2万G', '−37.9万G', '−56.9万G', '元手 56.9万G']))
    pg.screenshot(path=f'{OUT}/ot1.png')
    pg.click('#otBack'); chk('1番に出る', row(pg, 'hidane').startswith('1') and '1/11' in pg.inner_text('#otB'))
    chk('幽紋刀にも同じ値段が入っている(ひだね・ハンマー)', '2/8' in row(pg, 'yumon')); pg.screenshot(path=f'{OUT}/ot2.png')
    pg.click('#otB [data-k="hammer"]'); chk('ハンマーは作る物と道具の2か所に同じ値段', pg.locator('#otB input[data-n="光の鍛冶ハンマー ★3"]').count() == 2)
    pg.locator('#otB input[data-n="光の鍛冶ハンマー ★3"]').nth(1).fill('700000'); chk('片方を直すともう片方も変わる', pg.locator('#otB input[data-n="光の鍛冶ハンマー ★3"]').nth(0).input_value() == '700,000')
    pg.reload(); pg.wait_for_function('window.__navi && window.__navi.s'); pg.click('#otOpen'); chk('開き直しても残る', '1/11' in pg.inner_text('#otB'))
    pg.click('#otB [data-k="hidane"]'); put(pg, '超ようせいのひだね', ''); chk('消すと計算をやめる', 'あと1つ' in pg.inner_text('#otSum'))
    put(pg, '超ようせいのひだね', 50000); chk('大成功でも赤字と言う', '大成功しても赤字' in pg.inner_text('#otSub'))
    pg.click('#otBack'); chk('赤字は橙の1番にしない', pg.locator('#otB .best').count() == 0)
    pg.click('#otTabs [data-v="order"]'); chk('道具鍛冶は15個', pg.locator('.otg span').count() == 15); chk('はみ出しが無い ' + str(wide(pg)), not wide(pg)); pg.screenshot(path=f'{OUT}/ot3.png')
    pg.click('#otJ [data-j="buki"]'); names = pg.evaluate("[...document.querySelectorAll('.otg span')].map(x => x.lastChild.textContent)")
    chk('武器鍛冶は全部で16個・重なり無し(ななめ・左右はコンプレシオンで使う)', {'みだれ打ち', 'ななめ打ち', '左右打ち'} <= set(names) and len(set(names)) == len(names) == 16); pg.screenshot(path=f'{OUT}/ot4.png')
    pg.click('#otClose'); chk('局面は変わらない', pg.evaluate('JSON.stringify(__navi.s)') == before)
    # 幽紋刀の画面から
    pg.select_option('#item', 'yumon'); pg.wait_for_function('!__navi.busy && __navi.qs'); pg.wait_for_timeout(200)
    if pg.is_visible('#ezHok'): pg.click('#ezHok')
    chk('幽紋刀では上のお助けボタンは隠れる', not pg.is_visible('#otOpen'))
    pg.click('#ez [data-e="help"]'); pg.click('#ezOt2'); chk('困った時は から開ける', pg.is_visible('#otB')); pg.click('#otTabs [data-v="order"]')
    chk('幽紋刀からは武器鍛冶の並び', pg.get_attribute('#otJ [data-j="buki"]', 'aria-pressed') == 'true'); pg.click('#otClose')
    pg.select_option('#item', 'compre'); pg.wait_for_function('!__navi.busy && __navi.qs'); pg.click('#otOpen'); pg.click('#otTabs [data-v="order"]'); chk('コンプレシオンからも武器鍛冶の並び', pg.get_attribute('#otJ [data-j="buki"]', 'aria-pressed') == 'true')
    pg.click('#otTabs [data-v="rank"]'); pg.click('#otB [data-k="compre"]'); chk('コンプレシオンは素材5つ・ハンマー・売値2つの8欄', pg.locator('#otB input').count() == 8); chk('画面の誤りなし ' + str(errs), not errs)
    # 小さい画面・左右打ちを覚えていない人
    pg, errs = page(b, 320, 568, 245); chk('狭い画面では設定の中から開く', not pg.is_visible('#otOpen')); pg.click('#gearB'); pg.click('#otOpen2'); pg.click('#otB [data-k="yumon"]')
    for n in pg.evaluate("[...document.querySelectorAll('#otB input')].map(i => i.dataset.n)"): put(pg, n, 12345678)
    chk('320px でもはみ出しが無い ' + str(wide(pg)), not wide(pg)); pg.screenshot(path=f'{OUT}/ot5.png')
    pg.click('#otBack'); chk('320px の一覧 ' + str(wide(pg)), not wide(pg)); pg.click('#otTabs [data-v="order"]'); chk('覚えていない左右打ちは出ない', '左右打ち' not in pg.evaluate("document.querySelector('.otg').textContent")); chk('320px の並び ' + str(wide(pg)), not wide(pg)); pg.screenshot(path=f'{OUT}/ot6.png'); chk('誤りなし ' + str(errs), not errs)
    b.close()
print('ALL OK' if not ng else 'NG: ' + ' / '.join(ng)); raise SystemExit(1 if ng else 0)
