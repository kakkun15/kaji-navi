# 公開用に、src の各ページへ計算のファイル(core.js・game.js・value.js)と学習済みの重みを埋め込んで dist/ に出す。
#   python3 build.py
import pathlib, json, re
root = pathlib.Path(__file__).parent
src = root / 'src'
out = root / 'dist'; out.mkdir(exist_ok=True)

# 商材ごとに使う重み(train/ の中)。無ければ次の候補を使う
WEIGHTS = {
    'lamp':   ['w_lamp_w128_best.json', 'w_lamp_v3m_best.json'],   # ランプ: 隠れ層を128に広げて、運を引いた学習を2回(2027-01-01)
    'hidane': ['w_hidane_h128_best.json'],   # ひだね: 運を引いた学習で学び直し(2027-01-01)
    'pot':    ['w_pot_best.json'],      # あくまの錬金ツボ: 運を引いた学習を2回(2027-01-02)
    'hammer': ['w_hammer_w128_best.json', 'w_hammer_v3c_best.json', 'w_hammer_v3_best.json', 'w_hammer.json'],   # 鍛冶ハンマー: 隠れ層を128に広げて、運を引いた学習を2回(2027-01-02)
    'pan':    ['w_pan_w128_best.json', 'w_pan_v3c_best.json', 'w_pan_v3b_best.json', 'w_pan_v3_best.json'],   # フライパン: 隠れ層を128に広げて、運を引いた学習を2回(2027-01-02)
    'orb':    ['w_orb_best.json', 'w_orba1_best.json'],   # 虹色のオーブ: 運を引いた学習を2回(2027-01-02)
    'needle': ['w_needle_w128_best.json', 'w_needle_r0_best.json'],   # さいほう針: 隠れ層を128に広げて、運を引いた学習を2回(2027-01-02)
    'yumon':  ['w_yumon_best.json'],    # 幽紋刀: みだれ打ちあり・ゼロから学習(2026-12-23)
    'jueki':  ['w_jueki_best.json'],    # 超かがやきの樹液: 運を引いた学習を2回(2027-01-02)
    'ito':    ['w_ito_best.json'],      # 超あまつゆのいと: 運を引いた学習を3回(2027-01-02)
    'compre': ['w_compre_best.json'],   # コンプレシオン: 樹液の重みから、運を引いた学習を3回(2027-01-01)
}

def rounded(x):
    return float('%.5g' % x)

def weights_js():
    obj = {}
    for key, cands in WEIGHTS.items():
        for name in cands:
            p = root / 'train' / name
            if p.exists():
                j = json.loads(p.read_text())
                obj[key] = {'sizes': j['sizes'], 'src': name,
                            'L': [{'n': l['n'], 'm': l['m'], 'W': [rounded(v) for v in l['W']], 'b': [rounded(v) for v in l['b']]} for l in j['L']]}
                break
    return 'window.KAJI_WEIGHTS = ' + json.dumps(obj, separators=(',', ':')) + ';'

parts = {
    'core.js': (src / 'core.js').read_text(),
    'game.js': (src / 'game.js').read_text(),
    'value.js': (src / 'value.js').read_text(),
    'pool.js': (src / 'pool.js').read_text(),       # PC 向けの並列の読み(Worker)
    'rule0.js': (src / 'rule0.js').read_text(),     # 許容誤差0の商材の仮の打ち方(光のさいほう針)
    'voice.js': (src / 'voice.js').read_text(),     # ずんだもんの声(VOICEVOX:ずんだもん)
    # GPU 最強(ひだね): WGSL の部品①〜⑤をつないで文字列で埋め込む(src/wgsl/)
    'gpumax.js': 'window.KAJI_GPU_WGSL = ' + json.dumps('\n'.join((src / 'wgsl' / f'{n}.wgsl').read_text() for n in ['p1_rolls', 'p2_outcomes', 'p3_state', 'p4_features', 'p5_kernel'])) + ';\n' + (src / 'gpumax.js').read_text(),
}
wjs = None
for p in src.glob('*.html'):
    h = p.read_text()
    # 「/*#include 名前*/」だけの行を、src の中のそのファイルの中身に置き換える(app.css と ui/*.js。1つの <style>・<script> の中へ順につなぐ)
    h = re.sub(r'^/\*#include ([\w./-]+)\*/\n', lambda m: (src / m.group(1)).read_text(), h, flags=re.M)
    for name, code in parts.items():
        h = h.replace(f'<script src="{name}"></script>', f'<script data-src="{name}">\n' + code + '\n</script>')
    if '<script src="weights.js"></script>' in h:
        if wjs is None:
            wjs = weights_js()
        h = h.replace('<script src="weights.js"></script>', '<script>\n' + wjs + '\n</script>')
    (out / p.name).write_text(h)
    print('built', out / p.name, len(h))
(out / '_headers').write_text('/*\n  X-Robots-Tag: noindex, nofollow\n')
(out / 'robots.txt').write_text('User-agent: *\nDisallow: /\n')
