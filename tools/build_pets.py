# -*- coding: utf-8 -*-
"""從 Iconify 的 emoji 套件取出寵物與裝飾圖示，輸出 www/pets_data.js

用法: python3 tools/build_pets.py <noto icons.json> <fluent-emoji-flat icons.json>
  取得方式: npm pack @iconify-json/noto @iconify-json/fluent-emoji-flat
授權: Noto Emoji (Apache-2.0, Google) / Fluent Emoji (MIT, Microsoft)
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'app', 'src', 'main', 'assets', 'www', 'pets_data.js')
noto = json.load(open(sys.argv[1], encoding='utf8'))
fluent = json.load(open(sys.argv[2], encoding='utf8'))

NEED = {
    # 寵物
    'cat-face': 'noto', 'dog-face': 'noto', 'rabbit-face': 'noto', 'penguin': 'fluent', 'hamster': 'noto',
    'bear': 'noto', 'panda': 'noto', 'fox': 'noto', 'koala': 'noto', 'front-facing-baby-chick': 'noto',
    'tiger-face': 'noto', 'unicorn': 'noto', 'frog': 'noto',
    # 心情
    'sparkles': 'noto', 'two-hearts': 'noto', 'sweat-droplets': 'noto', 'zzz': 'noto', 'musical-notes': 'noto',
    # 等級裝飾
    'ribbon': 'noto', 'glowing-star': 'noto', 'crown': 'noto',
    # 食物
    'fish': 'noto', 'bone': 'noto', 'carrot': 'noto', 'sunflower': 'noto', 'honey-pot': 'noto', 'pine-decoration': 'noto',
    'red-apple': 'noto', 'leafy-green': 'noto', 'ear-of-corn': 'noto', 'meat-on-bone': 'noto', 'strawberry': 'noto',
    'four-leaf-clover': 'noto', 'rice-ball': 'noto',
}
out = {}
for name, src in NEED.items():
    d = noto if src == 'noto' else fluent
    ic = d['icons'].get(name)
    if not ic and name in d.get('aliases', {}):
        a = d['aliases'][name]; ic = dict(d['icons'][a['parent']]); ic.update({k: v for k, v in a.items() if k != 'parent'})
    if not ic:
        print('MISSING', name); continue
    w = ic.get('width', d.get('width', 16)); h = ic.get('height', d.get('height', 16))
    out[name] = f'<svg viewBox="{ic.get("left", 0)} {ic.get("top", 0)} {w} {h}" xmlns="http://www.w3.org/2000/svg">{ic["body"]}</svg>'
with open(OUT, 'w', encoding='utf8') as f:
    f.write('// 自動產生（tools/build_pets.py）— Noto Emoji: Apache-2.0 / Fluent Emoji: MIT\n')
    f.write('window.PET_ICONS=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(out), 'icons', os.path.getsize(OUT), 'bytes')
