# -*- coding: utf-8 -*-
"""從 JMdict 取出小學生用的常用熟語（音讀用法），輸出 tools/words.json

用法: python3 tools/build_words.py <jamdict.db>
  jamdict.db 取自 PyPI 套件 jamdict-data（JMdict © EDRDG, CC BY-SA 4.0）
條件: 2～3 個漢字、JMdict 常用標記（ichi1/spec1）、所有字都在教育漢字內，
      排除不適合兒童的詞。每個漢字最多取 5 個詞（同年級優先，最多晚兩個年級）。
"""
import json, os, re, sqlite3, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from content import EXTRA_G4, MOVED_TO_G4

grades = {int(k): v for k, v in json.load(open(os.path.join(HERE, 'grades.json'), encoding='utf8')).items()}
for g in (5, 6):
    grades[g] = [c for c in grades[g] if c not in MOVED_TO_G4]
grades[4] = grades[4] + [c for c in EXTRA_G4 + MOVED_TO_G4 if c not in grades[4]]
grade_of = {c: g for g, lst in grades.items() for c in lst}

BLOCK_CHARS = set('殺死罪犯刑爆盗賊銃毒葬亡害敵兵獄乱欲恋婚妊娠酒裸')
BLOCK_WORDS = {'精通', '入梅', '精子', '卵子', '性器', '性病', '性交', '性欲', '自害', '人身'}
BLOCK_MISC = {'vulg', 'X', 'derog', 'sl', 'rare', 'obsc', 'arch', 'obs', 'col'}

db = sqlite3.connect(sys.argv[1])
cur = db.cursor()
rows = cur.execute("""
  SELECT k.idseq, k.ID, k.text, group_concat(p.text)
  FROM Kanji k JOIN KJP p ON p.kid = k.ID
  GROUP BY k.ID
""").fetchall()

cands = {}
for idseq, kid, text, pri in rows:
    if not (2 <= len(text) <= 3) or not all(ch in grade_of for ch in text):
        continue
    pri = set((pri or '').split(','))
    if not pri & {'ichi1', 'spec1'}:
        continue
    if set(text) & BLOCK_CHARS or text in BLOCK_WORDS:
        continue
    misc = {r[0] for r in cur.execute(
        "SELECT m.text FROM Sense s JOIN misc m ON m.sid = s.ID WHERE s.idseq = ?", (idseq,))}
    if misc & BLOCK_MISC:
        continue
    kinf = {r[0] for r in cur.execute("SELECT text FROM KJI WHERE kid = ?", (kid,))}
    if kinf & {'ateji', 'iK', 'io', 'oK', 'rK'}:
        continue
    reading = None
    for rid, rtext in cur.execute("SELECT ID, text FROM Kana WHERE idseq = ? ORDER BY ID", (idseq,)):
        restr = [r[0] for r in cur.execute("SELECT text FROM KNR WHERE kid = ?", (rid,))]
        if restr and text not in restr:
            continue
        if all('ぁ' <= c <= 'ゖ' or c == 'ー' for c in rtext):
            reading = rtext
            break
    if not reading:
        continue
    nf = [int(p[2:]) for p in pri if re.fullmatch(r'nf\d\d', p)]
    rank = min(nf) if nf else 49
    if 'ichi1' in pri: rank -= 3
    if 'news1' in pri: rank -= 2
    g = max(grade_of[c] for c in text)
    if text not in cands or rank < cands[text][2]:
        cands[text] = (reading, g, rank)

per_kanji = defaultdict(list)
for text, (reading, g, rank) in cands.items():
    for ch in set(text):
        # 該字學過之後兩個年級內會學到的詞；同年級的詞優先
        if g <= grade_of[ch] + 2:
            per_kanji[ch].append((rank + (len(text) - 2) * 6 + (g - grade_of[ch]) * 4, text))

chosen = {}
for ch, lst in per_kanji.items():
    for _, text in sorted(lst)[:5]:
        r, g, _ = cands[text]
        chosen[text] = [r, g]

# 訓讀：單一漢字詞（山＝やま）與送假名詞（食べる＝たべる），只留 JMdict 常用詞
kun1, okuri = {}, {}
rows = cur.execute("""
  SELECT k.idseq, k.text, group_concat(p.text) FROM Kanji k JOIN KJP p ON p.kid = k.ID GROUP BY k.ID
""").fetchall()
def first_reading(idseq, text):
    for rid, rtext in cur.execute("SELECT ID, text FROM Kana WHERE idseq = ? ORDER BY ID", (idseq,)):
        restr = [r[0] for r in cur.execute("SELECT text FROM KNR WHERE kid = ?", (rid,))]
        if (not restr or text in restr) and all('ぁ' <= c <= 'ゖ' for c in rtext):
            return rtext
for idseq, text, pri in rows:
    pri = set((pri or '').split(','))
    if not pri & {'ichi1', 'spec1', 'news1'} or not text or text[0] not in grade_of:
        continue
    rest = text[1:]
    if rest and not (len(rest) <= 3 and all('ぁ' <= c <= 'ゖ' for c in rest)):
        continue
    if text[0] in BLOCK_CHARS:
        continue
    r = first_reading(idseq, text)
    if not r or not r.endswith(rest) or len(r) == len(rest):
        continue
    if not rest:
        if 'ichi1' in pri:
            kun1.setdefault(text, r)
    else:
        okuri.setdefault(text, [r, grade_of[text[0]]])

json.dump({'compounds': chosen, 'kun1': kun1, 'okuri': okuri}, open(os.path.join(HERE, 'words.json'), 'w', encoding='utf8'),
          ensure_ascii=False, indent=0, sort_keys=True)
print('kun1', len(kun1), 'okuri', len(okuri))
from collections import Counter
print(len(cands), 'candidates ->', len(chosen), 'words', Counter(v[1] for v in chosen.values()))
print('kanji without words:', len([c for c in grade_of if c not in per_kanji]))
