# 壊れた保存データでも開けるか・正しい保存データは続きから開けるか。python3 tests/t_restore.py
import json, os
from playwright.sync_api import sync_playwright
import serve
URL = serve.url(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
ng = []
def chk(name, ok):
    print(('OK ' if ok else 'NG ') + name)
    if not ok: ng.append(name)
W = [11, 9, 7, 9, 7, 11]
def st(**k): return {**{'v': [10] * 6, 'bel': [[1 / w] * w for w in W], 'temp': 850, 'F': 200, 'first': False, 'lit': None, 'dead': False, 'hs': 0, 'last': None}, **k}
BAD = {'JSON でない': '{{{', '盤面が空': {'s': {}}, 'マスの数が違う': {'s': st(v=[0, 0], bel=[[1], [1]])}, '値が文字': {'s': st(v=['<b>x</b>'] * 6)},
       '見当の長さが違う': {'s': st(bel=[[1]] * 6)}, '温度が無い': {'s': st(temp=None)}}
def opened(b, v):
    c = b.new_context(); raw = v if isinstance(v, str) else json.dumps({'item': 'hidane', 'hist': [], **v})
    c.add_init_script("localStorage.setItem('kajiNaviPowerV1','normal');localStorage.setItem('kajiNaviVoiceV1','0');localStorage.setItem('kajiNaviCfgV2','{\"focus\":253}');localStorage.setItem('kajiNaviV1',%s);" % json.dumps(raw))
    pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(URL)
    try: pg.wait_for_function('window.__navi && __navi.s && !__navi.busy && __navi.qs', timeout=15000); return pg, errs
    except Exception: return None, errs
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    for n, v in BAD.items():
        pg, errs = opened(b, v); chk(f'壊れた保存でも新しい局で開く: {n} {errs}', bool(pg) and not errs and pg.evaluate('__navi.s.temp') == 1000)
    pg, errs = opened(b, {'s': st(), 'hist': [st(temp=900), {}]})
    chk(f'正しい保存は続きから {errs}', bool(pg) and not errs and pg.evaluate('[__navi.item, __navi.s.temp, __navi.s.F, __navi.s.v[0]].join()') == 'hidane,850,200,10')
    b.close()
print('ALL OK' if not ng else 'NG: ' + ' / '.join(ng)); raise SystemExit(1 if ng else 0)
