"""由 tools/words/g1.txt～g4.txt 產生 app/src/main/assets/www/data.js。

  python3 tools/build_data.py

筆畫沿用現有 data.js 裡的；新出現的字才從 KanjiVG 下載。
詞和句子裡如果有超出該年級的漢字，會停下來並列出。
改了用字之後，要再執行 tools/build_fonts.py。
"""
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT.parent / 'app/src/main/assets/www/data.js'
KANJIVG = 'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/%05x.svg'
HEAD = '// 由 tools/build_data.py 產生，不要手動修改\nwindow.BOOK='


def is_kanji(c):
    return '\u4e00' <= c <= '\u9fff'


def strokes(c):
    svg = urllib.request.urlopen(KANJIVG % ord(c)).read().decode('utf8')
    return re.findall(r'<path id="[^"]*-s\d+"[^>]*? d="([^"]+)"', svg)


rows = []
for grade in (1, 2, 3, 4):
    for line in (ROOT / f'words/g{grade}.txt').read_text('utf8').splitlines():
        if line and not line.startswith('#'):
            rows.append((grade, *line.split('|', 4)))
grade_of = {r[1]: r[0] for r in rows}

kanji, words, sentences, errors = [], [], {}, []
for grade, char, taiwan, taiwan_strokes, items, sentence in rows:
    kanji.append([char, grade, taiwan or char, int(taiwan_strokes or 0)])
    sentences[char] = sentence
    shown = re.sub(r'\{(.+?)\|.+?\}|\[(.)\|.+?\]', lambda m: m[1] or m[2], sentence)
    errors += [f'{char} 的句子用了 {c}' for c in shown if is_kanji(c) and grade_of.get(c, 9) > grade]
    for item in items.split():
        word, reading, meaning = item[1:].split('=')
        unknown = [c for c in word if is_kanji(c) and c not in grade_of]
        if unknown or char not in word:
            errors.append(f'{char} 的詞 {word} 不能用')
            continue
        level = max(grade_of[c] for c in word if is_kanji(c))
        words.append([char, word, reading, int(item[0] == '+'), meaning, level])
if errors:
    raise SystemExit('\n'.join(errors))
# 同年級的詞排在一起，主要漢字也屬於該年級的在前
words.sort(key=lambda w: (w[5], grade_of[w[0]] != w[5]))

old = json.loads(OUT.read_text('utf8').split('window.BOOK=', 1)[1].strip().rstrip(';'))['P']
need = [r[1] for r in rows] + [c for w in words for c in w[1]]
paths = {c: old.get(c) or strokes(c) for c in dict.fromkeys(need)}

book = {'K': kanji, 'W': words, 'F': sentences, 'P': paths}
OUT.write_text(HEAD + json.dumps(book, ensure_ascii=False, separators=(',', ':')) + ';\n', 'utf8')
print(len(kanji), '字，', len(words), '個詞，', len(sentences), '句')
