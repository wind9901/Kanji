# -*- coding: utf-8 -*-
"""把 tools/pets_src/pets_sheet.png（4×3 手繪動物，虛線分隔）切成 www/pets/<id>.png
輸出為黑色線條＋透明背景（深淺轉成透明度），方便疊上心情圖示。
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'app', 'src', 'main', 'assets', 'www', 'pets')
NAMES = [['penguin', 'bear', 'cat', 'fox'],
         ['dog', 'rabbit', 'lion', 'elephant'],
         ['monkey', 'giraffe', 'squirrel', 'pig']]
XS = [0, 343, 688, 1032, 1376]
YS = [0, 255, 512, 768]
PAD = 8
SIZE = 320

im = Image.open(os.path.join(HERE, 'pets_src', 'pets_sheet.png')).convert('L')
for r, row in enumerate(NAMES):
    for c, name in enumerate(row):
        cell = np.array(im.crop((XS[c] + PAD, YS[r] + PAD, XS[c + 1] - PAD, YS[r + 1] - PAD))).astype(np.float32)
        ink = np.clip((245 - cell) / 245 * 1.15, 0, 1)        # 越黑越不透明
        ys, xs = np.where(ink > 0.12)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        ink = ink[y0:y1, x0:x1]
        h, w = ink.shape
        side = max(h, w) + 8
        canvas = np.zeros((side, side), np.float32)
        oy, ox = side - h - 4, (side - w) // 2          # 靠下對齊（腳踩地）
        canvas[oy:oy + h, ox:ox + w] = ink
        a = Image.fromarray((canvas * 255).astype(np.uint8)).resize((SIZE, SIZE), Image.LANCZOS)
        rgba = Image.merge('LA', (Image.new('L', a.size, 0), a))
        rgba.save(os.path.join(OUT, name + '.png'), optimize=True)
        print(name, (w, h), os.path.getsize(os.path.join(OUT, name + '.png')))
