# かんたん画面の明朝(Shippori Mincho SemiBold、SIL OFL 1.1)から、使う字だけを抜き出して src/min.css に埋め込む。
# 画面の言葉・技・商材の名前を変えて、明朝にならない字が出たら作り直す: pip install fonttools brotli → python3 font.py ShipporiMincho-SemiBold.ttf
# 元のフォント: https://github.com/google/fonts/tree/main/ofl/shipporimincho
import sys, re, base64, pathlib, subprocess, tempfile
root = pathlib.Path(__file__).parent
html = (root / 'src/app.html').read_text()
src = (root / 'src/ui/easy.js').read_text() + html[html.index('id="ezM"'):html.index('id="allM"')]
names = ''.join(re.findall(r"name:\s*'([^']+)'", (root / 'src/core.js').read_text() + (root / 'src/game.js').read_text()))
text = ''.join(sorted(set(c for c in src + names + '〇一二三四五六七八九十第手上中下左右段目 0123456789' if ord(c) >= 32)))
with tempfile.TemporaryDirectory() as d:
    (pathlib.Path(d) / 't.txt').write_text(text); out = pathlib.Path(d) / 'o.woff2'
    subprocess.run([sys.executable, '-m', 'fontTools.subset', sys.argv[1], f'--text-file={d}/t.txt', '--flavor=woff2', '--layout-features=', f'--output-file={out}'], check=True)
    b = out.read_bytes()
(root / 'src/min.css').write_text("/* Shippori Mincho SemiBold(SIL OFL 1.1、(c) The Shippori Mincho Project Authors)の使う字だけ。font.py で作る */\n@font-face{font-family:'KajiMin';font-weight:600;font-display:block;src:url(data:font/woff2;base64," + base64.b64encode(b).decode() + ") format('woff2')}\n")
print(len(text), '字', len(b), 'バイト')
