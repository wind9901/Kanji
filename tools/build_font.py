# -*- coding: utf-8 -*-
"""把 Klee One（Fontworks, SIL OFL 1.1）裁成只含 App 用到的字，輸出 woff2。

用法: python3 tools/build_font.py <@fontsource/klee-one 的 files 目錄>
  取得方式: npm pack @fontsource/klee-one && tar xzf fontsource-klee-one-*.tgz
"""
import glob, os, re, sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger

HERE = os.path.dirname(os.path.abspath(__file__))
WWW = os.path.join(HERE, '..', 'app', 'src', 'main', 'assets', 'www')
src_dir = sys.argv[1]

chars = set(open(os.path.join(HERE, 'charset.txt'), encoding='utf8').read())
chars.update(chr(c) for c in range(0x20, 0x7f))
chars.update(chr(c) for c in range(0x3000, 0x3100))  # 標點、平假名、片假名
chars.update(chr(c) for c in range(0xff01, 0xff5f))  # 全形
for f in glob.glob(os.path.join(WWW, '*.js')) + glob.glob(os.path.join(WWW, '*.html')):
    if f.endswith('data.js'):
        continue
    chars.update(re.findall(r'[　-鿿]', open(f, encoding='utf8').read()))
codepoints = {ord(c) for c in chars}

for weight in ('400', '600'):
    parts = []
    for f in sorted(glob.glob(os.path.join(src_dir, f'klee-one-*-{weight}-normal.woff2'))):
        font = TTFont(f)
        have = set(font.getBestCmap().keys()) & codepoints
        if not have:
            continue
        opts = subset.Options(); opts.flavor = None; opts.layout_features = []; opts.notdef_outline = True
        sub = subset.Subsetter(opts); sub.populate(unicodes=have); sub.subset(font)
        font.flavor = None
        out = f'/tmp/klee_part_{weight}_{len(parts)}.ttf'
        font.save(out); parts.append(out)
    merged = Merger().merge(parts)
    merged.flavor = 'woff2'
    out = os.path.join(WWW, 'fonts', f'klee-{weight}.woff2')
    merged.save(out)
    got = set(merged.getBestCmap().keys())
    print(weight, len(parts), 'parts ->', out, os.path.getsize(out), 'bytes; missing', len(codepoints - got))
