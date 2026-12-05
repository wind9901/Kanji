# -*- coding: utf-8 -*-
"""產生 app/src/main/assets/www/data.js

用法: python3 tools/build_data.py
資料來源:
  tools/kanji_src.json  — 由 kanji-data (davidluzgouveia/kanji-data, MIT) 精簡而來（讀音、筆畫數）
  tools/grades.json     — 學年別漢字配當表（textlint-rule-ja-kyoiku-kanji, MIT）
  tools/content.py      — 熟語與例句（手寫）
"""
import json, os, re, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from content import COMPOUNDS, SENTENCES, EXTRA_G4, MOVED_TO_G4, HIRAGANA, KATAKANA, KANA_STROKES

OUT = os.path.join(HERE, '..', 'app', 'src', 'main', 'assets', 'www', 'data.js')

grades = {int(k): v for k, v in json.load(open(os.path.join(HERE, 'grades.json'), encoding='utf8')).items()}
for g in (5, 6):
    grades[g] = [c for c in grades[g] if c not in MOVED_TO_G4]
grades[4] = grades[4] + [c for c in EXTRA_G4 + MOVED_TO_G4 if c not in grades[4]]

src_path = os.path.join(HERE, 'kanji_src.json')
if not os.path.exists(src_path):
    full = json.load(open(os.path.join(HERE, 'kanji.json'), encoding='utf8'))
    keep = {}
    for g, lst in grades.items():
        for c in lst:
            v = full[c]
            keep[c] = {'s': v['strokes'], 'on': v.get('readings_on') or [], 'kun': v.get('readings_kun') or []}
    json.dump(keep, open(src_path, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
src = json.load(open(src_path, encoding='utf8'))
WORDS = json.load(open(os.path.join(HERE, 'words.json'), encoding='utf8'))

grade_of = {}
for g, lst in grades.items():
    for c in lst:
        grade_of[c] = g

def hira2kata(s):
    return ''.join(chr(ord(ch) + 0x60) if 'ぁ' <= ch <= 'ゖ' else ch for ch in s)

def is_kanji(ch):
    return '一' <= ch <= '鿿' or ch == '々'

SMALL = dict(zip('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ', 'あいうえおつやゆよわアイウエオツヤユヨワ'))

def strokes(ch):
    if ch in src:
        return src[ch]['s']
    if ch in KANA_STROKES:
        return KANA_STROKES[ch]
    if ch in SMALL:
        return KANA_STROKES.get(SMALL[ch], 0)
    d = unicodedata.normalize('NFD', ch)
    if len(d) == 2 and d[0] in KANA_STROKES:
        return KANA_STROKES[d[0]] + (2 if d[1] == '゙' else 1)
    if ch == 'ー':
        return 1
    return 0

def max_grade(text):
    g = 0
    for ch in text:
        if is_kanji(ch):
            if ch not in grade_of:
                return None
            g = max(g, grade_of[ch])
    return g

items = []
seen = set()

def add(item):
    if item['t'] in seen:
        return
    seen.add(item['t'])
    item['s'] = [strokes(c) for c in item['t']]
    if item.get('y'):
        item['ys'] = [strokes(c) for c in item['y']]
    items.append(item)

# kana（歸在一年級，可在設定中開關）
for ch in HIRAGANA:
    add({'id': 'h:' + ch, 'k': 'h', 't': ch, 'r': '', 'g': 1, 'p': ''})
for ch, h in zip(KATAKANA, HIRAGANA):
    add({'id': 't:' + ch, 'k': 't', 't': ch, 'r': h, 'g': 1, 'p': h})

def clean_kun(r):
    return r.replace('-', '')

for g in range(1, 7):
    for c in grades[g]:
        info = src[c]
        kun = [r for r in info['kun'] if not r.startswith('-') and not r.endswith('-')]
        plain_kun = [r for r in kun if '.' not in r and all('ぁ' <= x <= 'ゖ' for x in r)]
        # 只保留常用的單字訓讀（例：山＝やま ○、午＝うま ×）
        k1 = WORDS['kun1'].get(c)
        plain_kun = [k1] if k1 in plain_kun else []
        on = [hira2kata(r) for r in info['on'] if not r.startswith('-') and not r.endswith('-')]
        disp = []
        for r in kun[:3]:
            disp.append(r.replace('.', '(') + (')' if '.' in r else ''))
        disp += on[:2]
        # y：練習時跟漢字一起寫的讀音（訓讀優先，沒有就用音讀的平假名）
        on_h = [r for r in info['on'] if not r.startswith('-') and not r.endswith('-')]
        y = plain_kun[0] if plain_kun else (on_h[0] if on_h else kun[0].split('.')[0] if kun else '')
        add({'id': 'k:' + c, 'k': 'k', 't': c, 'r': '・'.join(disp), 'g': g,
             'p': plain_kun[0] if plain_kun else '', 'y': y.replace('-', '')})
    # 送り仮名：KANJIDIC 的訓讀（か.う）且是 JMdict 常用詞（例：食べる、買う）
    for c in grades[g]:
        n = 0
        for r in src[c]['kun']:
            if r.startswith('-') or r.endswith('-') or '.' not in r:
                continue
            stem, okuri = r.split('.', 1)
            word = c + okuri
            if WORDS['okuri'].get(word, [None])[0] != stem + okuri:
                continue
            add({'id': 'w:' + word, 'k': 'w', 't': word, 'r': stem + okuri, 'g': g, 'p': stem + okuri, 'y': stem + okuri})
            n += 1
            if n >= 3:
                break

for g, lst in COMPOUNDS.items():
    for word, reading in lst:
        mg = max_grade(word)
        if mg is None or mg > g:
            print('WARN compound skipped', g, word, mg)
            continue
        add({'id': 'c:' + word, 'k': 'c', 't': word, 'r': reading, 'g': g, 'p': reading, 'y': reading})

# JMdict 常用熟語（tools/build_words.py 產生）
words_path = os.path.join(HERE, 'words.json')
if os.path.exists(words_path):
    for word, (reading, g) in sorted(WORDS['compounds'].items(), key=lambda x: x[1][1]):
        add({'id': 'c:' + word, 'k': 'c', 't': word, 'r': reading, 'g': g, 'p': reading, 'y': reading})

def kata2hira(s):
    return ''.join(chr(ord(ch) - 0x60) if 'ァ' <= ch <= 'ヶ' else ch for ch in s)
DAK = dict(zip('かきくけこさしすせそたちつてとはひふへほ', 'がぎぐげござじずぜぞだぢづでどばびぶべぼ'))
HAN = dict(zip('はひふへほ', 'ぱぴぷぺぽ'))
def on_variants(r):
    r = kata2hira(r).replace('-', '')
    out = {r}
    if len(r) >= 2 and r[-1] in 'つちくき':
        out.add(r[:-1] + 'っ')
    for v in list(out):
        if v[0] in DAK: out.add(DAK[v[0]] + v[1:])
        if v[0] in HAN: out.add(HAN[v[0]] + v[1:])
    return out
# o：熟語中每個字是否用音讀（'1'/'0'），用來把「訓讀單字」和「音讀熟語」配對出題
for it in items:
    if it['k'] != 'c':
        continue
    flags, pos = '', 0
    for ch in it['t']:
        ons = set()
        for r in src.get(ch, {}).get('on', []):
            ons |= on_variants(r)
        hit = next((v for v in sorted(ons, key=len, reverse=True) if it['r'].startswith(v, pos)), None)
        if hit:
            flags += '1'; pos += len(hit)
        else:
            flags += '0'
            # 找不到就粗略地往後移一個字的長度
            pos += max(1, round((len(it['r']) - pos) / max(1, len(it['t']) - len(flags) + 1)))
    it['o'] = flags

sentences = {}
for g, lst in SENTENCES.items():
    out = []
    for s in lst:
        segs = []
        for m in re.finditer(r'([^\[\] ]+?)\[([^\]]+)\]|( )|([^\[\] ])', s):
            if m.group(1):
                base = m.group(1)
                # 括號前面可能夾著假名，例如「田んぼ」不會發生；拆出最後連續漢字
                k = len(base)
                while k > 0 and is_kanji(base[k - 1]):
                    k -= 1
                for ch in base[:k]:
                    segs.append([ch, ''])
                segs.append([base[k:], m.group(2)])
            elif m.group(3):
                segs.append([' ', ''])
            else:
                segs.append([m.group(4), ''])
        text = ''.join(x[0] for x in segs)
        mg = max_grade(text.replace(' ', ''))
        if mg is None or mg > g:
            bad = [ch for ch in text if is_kanji(ch) and grade_of.get(ch, 99) > g]
            print('WARN sentence skipped', g, text, bad)
            continue
        # 合併相鄰的無讀音片段
        merged = []
        for seg in segs:
            if merged and not seg[1] and not merged[-1][1] and seg[0] != ' ' and merged[-1][0] != ' ' and merged[-1][0][-1:] != ' ':
                merged[-1][0] += seg[0]
            else:
                merged.append(seg)
        out.append({'id': 's:' + text, 'g': g, 'segs': merged,
                    's': [strokes(c) for c in text.replace(' ', '')]})
    sentences[g] = out

from collections import Counter
cnt = Counter((it['g'], it['k']) for it in items)
for g in range(1, 7):
    print(g, {k: cnt[(g, k)] for k in 'htkwc'}, 'sentences', len(sentences[g]))

with open(OUT, 'w', encoding='utf8') as f:
    f.write('// 自動產生，請勿手動編輯（tools/build_data.py）\n')
    f.write('window.KDATA=')
    json.dump({'items': items, 'sentences': sentences}, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')

chars = set()
for it in items:
    chars.update(it['t']); chars.update(it['r']); chars.update(it['p']); chars.update(it.get('y', ''))
for g in sentences.values():
    for s in g:
        for a, b in s['segs']:
            chars.update(a); chars.update(b)
open(os.path.join(HERE, 'charset.txt'), 'w', encoding='utf8').write(''.join(sorted(chars)))
print('items', len(items), 'chars', len(chars), 'bytes', os.path.getsize(OUT))
