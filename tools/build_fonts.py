"""把 App 用到的字裁成小字型，放進 assets/www/fonts。

先取得字型（都是 SIL OFL 1.1），解開到同一個資料夾：
  npm pack @fontsource/klee-one @fontsource/lxgw-wenkai-tc @fontsource/nunito
  for f in fontsource-*.tgz; do mkdir -p "src/${f%-*}" && tar xzf "$f" -C "src/${f%-*}"; done
再執行（需要 pip install fonttools brotli）：
  python3 tools/build_fonts.py src
"""
import pathlib
import re
import shutil
import sys
import tempfile

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

WWW = pathlib.Path(__file__).resolve().parent.parent / 'app/src/main/assets/www'
OUT = WWW / 'fonts'
SRC = pathlib.Path(sys.argv[1])

text = ''.join((WWW / f).read_text('utf8') for f in ('app.js', 'data.js', 'index.html'))
used = {ord(c) for c in text if ord(c) >= 0x20}
used |= set(range(0x20, 0x7f)) | set(range(0x3000, 0x3100)) | set(range(0xff01, 0xff5f))


def build(package, name, weight):
    folder = SRC / f'fontsource-{package}' / 'package'
    parts, got = [], set()
    with tempfile.TemporaryDirectory() as tmp:
        for path in sorted((folder / 'files').glob(f'{package}-*-{weight}-normal.woff2')):
            font = TTFont(path)
            have = (set(font.getBestCmap()) & used) - got
            if not have:
                continue
            got |= have
            options = subset.Options(layout_features=[], notdef_outline=True)
            subsetter = subset.Subsetter(options)
            subsetter.populate(unicodes=have)
            subsetter.subset(font)
            font.flavor = None
            part = f'{tmp}/{len(parts)}.ttf'
            font.save(part)
            parts.append(part)
        merged = Merger().merge(parts)
    merged.flavor = 'woff2'
    target = OUT / f'{name}-{weight}.woff2'
    merged.save(target)
    print(target.name, target.stat().st_size, 'bytes,', len(got), 'characters')
    return got


OUT.mkdir(parents=True, exist_ok=True)
klee = build('klee-one', 'klee', 400) & build('klee-one', 'klee', 600)
wenkai = build('lxgw-wenkai-tc', 'wenkai', 400) & build('lxgw-wenkai-tc', 'wenkai', 700)
for w in (600, 800):
    build('nunito', 'nunito', w)
for package in ('klee-one', 'lxgw-wenkai-tc', 'nunito'):
    shutil.copy(SRC / f'fontsource-{package}' / 'package/LICENSE', OUT / f'OFL-{package}.txt')

print('no glyph in any font:', ''.join(chr(c) for c in sorted(used - klee - wenkai)))
data = (WWW / 'data.js').read_text('utf8')
words = set(re.findall(r'[\u4e00-\u9fff]', ''.join(re.findall(r'\["(?:.)",[1-4],', data))))
print('kanji missing from Klee One:', ''.join(c for c in sorted(words) if ord(c) not in klee))
