// かんじノート — 主程式
'use strict';

/* ---------- 資料 ---------- */
const D = window.KDATA;
const ITEM = new Map(D.items.map(i => [i.id, i]));
const SENT = new Map();
for (const g in D.sentences) for (const s of D.sentences[g]) SENT.set(s.id, s);
const PUNCT = new Set('。、！？「」・'.split(''));

/* ---------- 儲存 ---------- */
const Store = {
  get(k) { try { return window.AndroidStore ? AndroidStore.get(k) : localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window.AndroidStore ? AndroidStore.set(k, v) : localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { window.AndroidStore ? AndroidStore.set(k, null) : localStorage.removeItem(k); } catch (e) {} },
};
function defaults() {
  return {
    v: 1,
    cfg: { grade: 1, review: true, kanaRatio: 10, mode: 'both', practiceN: 30, testN: 15, reps: 10, allowance: 100, pass: 80,
           pin: '0000', input: 'auto', penSeen: false,
           strictV: 40, strokeCheck: true, markPass: 60, testPass: 55, weights: '30/60/10', pair: true },
    pet: null, stats: {}, day: null, history: [], log: [], rvDays: [],
  };
}
function load() {
  try {
    const s = JSON.parse(Store.get('kanjinote'));
    if (s && s.v) {
      const d = defaults(); Object.assign(d, s); d.cfg = Object.assign(defaults().cfg, s.cfg || {});
      if (s.cfg && s.cfg.kana === false && s.cfg.kanaRatio === undefined) d.cfg.kanaRatio = 0;
      if (d.pet && !PETS.some(p => p.id === d.pet.type)) {  // 舊版的寵物已移除：換成ねこ
        const OLD = { hamster: 'ハムスター', panda: 'パンダ', koala: 'コアラ', chick: 'ひよこ', unicorn: 'ユニコーン', frog: 'かえる' };
        if (d.pet.name === OLD[d.pet.type]) d.pet.name = 'ねこ';
        d.pet.type = 'cat';
      }
      if (s.cfg && s.cfg.strict && s.cfg.strictV === undefined) d.cfg.strictV = { easy: 27, std: 40, strict: 52, vstrict: 63 }[s.cfg.strict] || 40;
      return d;
    }
  } catch (e) {}
  return defaults();
}
let S = load();
const save = () => Store.set('kanjinote', JSON.stringify(S));

/* ---------- 評分設定 ---------- */
// 嚴格度 0～100：相似度對應到分數的區間（40 = 標準）
function strictRange(v) { return { lo: 0.04 + 0.006 * v, hi: Math.min(0.98, 0.44 + 0.0065 * v) }; }
function strictName(v) { return v < 15 ? '很寬鬆' : v < 32 ? '寬鬆' : v < 48 ? '標準' : v < 66 ? '嚴格' : '很嚴格'; }
function applyScoring() {
  const r = strictRange(+S.cfg.strictV);
  Scorer.configure({ lo: r.lo, hi: r.hi, strokes: !!S.cfg.strokeCheck });
}
function weights() { const w = String(S.cfg.weights).split('/').map(Number); return { p: w[0] / 100, t: w[1] / 100, s: w[2] / 100 }; }
applyScoring();

/* ---------- 小工具 ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
const isKana = (i) => i.k === 'h' || i.k === 't';
const stat = (id) => S.stats[id] || (S.stats[id] = { pn: 0, ps: null, pd: null, tn: 0, tw: 0, lw: false });

function wsample(cands, wfn, n, taken = new Set()) {
  const out = [];
  let list = cands.filter(c => !taken.has(c.id)).map(c => ({ c, w: Math.max(0.01, wfn(c)) }));
  while (out.length < n && list.length) {
    let tot = 0; for (const x of list) tot += x.w;
    let r = Math.random() * tot, k = 0;
    while (k < list.length - 1 && (r -= list[k].w) > 0) k++;
    out.push(list[k].c); taken.add(list[k].c.id); list.splice(k, 1);
  }
  return out;
}

/* ---------- 出題 ---------- */
function pools() {
  const g = S.cfg.grade;
  return {
    main: D.items.filter(i => !isKana(i) && i.g === g),
    review: S.cfg.review ? D.items.filter(i => !isKana(i) && i.g < g) : [],
    kana: S.cfg.kanaRatio > 0 ? D.items.filter(isKana) : [],
  };
}
// 漢字 → {訓讀題, 音讀題, 其他詞}
const KG = new Map(), BYK = new Map();
for (const it of D.items) if (it.k === 'k') KG.set(it.t, it.g);
function addK(ch, kind, it) { if (!KG.has(ch)) return; if (!BYK.has(ch)) BYK.set(ch, { kun: [], on: [], word: [] }); BYK.get(ch)[kind].push(it); }
for (const it of D.items) {
  if (it.k === 'w') addK(it.t[0], 'kun', it);
  else if (it.k === 'k') addK(it.t, it.p ? 'kun' : 'on', it);
  else if (it.k === 'c') for (let i = 0; i < it.t.length; i++) addK(it.t[i], it.o && it.o[i] === '1' ? 'on' : 'word', it);
}
function readingTag(it) {
  if (it.k === 'w') return 'kun';
  if (it.k === 'k') return it.p ? 'kun' : 'on';
  if (it.k === 'c') return it.o && it.o.indexOf('1') >= 0 ? 'on' : '';
  return '';
}
// 依漢字挑題：同一個字的訓讀題＋音讀題排在一起（例：食べる → 食事）
function pickPairs(n, taken) {
  const g = S.cfg.grade, groups = [];
  let count = 0;
  const ks = [...BYK.keys()].filter(ch => KG.get(ch) === g || (S.cfg.review && KG.get(ch) < g));
  const avail = (lst) => lst.filter(i => i.g <= g && !taken.has(i.id));
  const kw = (ch) => {
    const b = BYK.get(ch), all = [...b.kun, ...b.on].filter(i => i.g <= g);
    return (KG.get(ch) === g ? 3 : 1) * (all.length ? Math.max(...all.map(practiceWeight)) : 0.2);
  };
  const order = wsample(ks.map(ch => ({ id: 'K' + ch, ch })), o => kw(o.ch), ks.length);
  for (const o of order) {
    if (count >= n) break;
    const b = BYK.get(o.ch);
    const kun = wsample(avail(b.kun), practiceWeight, 1, taken);
    const onC = avail(b.on).filter(i => i.k === 'c');  // 有熟語就優先用熟語（遠足 優於 單字「遠」）
    let on = wsample(onC.length ? onC : avail(b.on), practiceWeight, 1, taken);
    if (!on.length) on = wsample(avail(b.word), practiceWeight, 1, taken);
    const pair = [...kun, ...on].slice(0, n - count);
    if (!pair.length) continue;
    groups.push(pair); count += pair.length;
  }
  return groups;
}
function practiceWeight(i) {
  const st = S.stats[i.id], t = today();
  if (!st) return 2.5;
  let w = 1 + 5 * (st.tw / (st.tn + 1)) + (st.lw ? 3 : 0);
  if (st.ps != null && st.ps < 60) w += 1.5;
  if (st.pd && daysBetween(st.pd, t) <= 2) w *= 0.4;
  return w;
}
function testable() {
  const p = pools();
  const all = [...p.main, ...p.review, ...p.kana.filter(i => i.k === 't')];
  const cnt = new Map();
  for (const i of all) if (i.p) cnt.set(i.p, (cnt.get(i.p) || 0) + 1);
  return all.filter(i => i.p && cnt.get(i.p) === 1);
}
function makeDay() {
  const p = pools(), N = S.cfg.practiceN, taken = new Set();
  let nk = p.kana.length ? Math.round(N * S.cfg.kanaRatio / 100) : 0;
  let prac;
  if (S.cfg.pair) {
    const kana = wsample(p.kana, practiceWeight, nk, taken);
    const groups = pickPairs(N - kana.length, taken);
    for (const k of kana) groups.splice(Math.floor(Math.random() * (groups.length + 1)), 0, [k]);
    prac = [].concat(...groups);
  } else {
    prac = makePracticeFlat(p, N, nk, taken);
  }
  return finishDay(prac);
}
function makePracticeFlat(p, N, nk, taken) {
  let nr = p.review.length ? Math.round(N * 0.2) : 0;
  const prac = [
    ...wsample(p.kana, practiceWeight, nk, taken),
    ...wsample(p.review, practiceWeight, nr, taken),
  ];
  prac.push(...wsample(p.main, practiceWeight, N - prac.length, taken));
  if (prac.length < N) prac.push(...wsample([...p.review, ...p.kana], practiceWeight, N - prac.length, taken));
  prac.sort(() => Math.random() - 0.5);
  return prac;
}
function finishDay(prac) {
  const pset = new Set(prac.map(i => i.id));
  const test = wsample(testable(), i => {
    const st = S.stats[i.id];
    let w = (i.g === S.cfg.grade ? 1.5 : 1) + (pset.has(i.id) ? 2 : 0);
    if (st) w += 6 * (st.tw / (st.tn + 1)) + (st.lw ? 4 : 0); else w += 0.5;
    return w;
  }, S.cfg.testN);
  const sents = [];
  for (let g = S.cfg.grade; g >= 1 && sents.length < 5; g--) sents.push(...(D.sentences[g] || []));
  const used = new Set(S.log.slice(-20).map(l => l.sent));
  const sc = sents.filter(s => !used.has(s.id));
  const sent = pick(sc.length ? sc : sents);
  return { date: today(), grade: S.cfg.grade, practice: prac.map(i => i.id), pScores: [], test: test.map(i => i.id),
           tRes: [], tAns: [], sentence: sent.id, sScore: null, claimed: false };
}
function ensureDay() {
  const t = today();
  if (S.day && S.day.date === t) return;
  if (S.day) {  // 前一天的紀錄
    S.log.push({ date: S.day.date, score: dayScore(S.day), sent: S.day.sentence, done: dayDone(S.day) });
    if (S.log.length > 120) S.log.splice(0, S.log.length - 120);
  }
  if (S.pet) {
    const gap = S.pet.last ? Math.max(0, daysBetween(S.pet.last, t)) : 0;
    S.pet.full = Math.max(0, S.pet.full - 20 * gap);
    S.pet.last = t; S.pet.pats = 0;
  }
  const prevDate = S.day && S.day.date;
  S.day = makeDay();
  save();
  // 跨月時自動整理上個月的合併 PDF
  if (prevDate && prevDate.slice(0, 7) !== t.slice(0, 7) && window.AndroidStore && AndroidStore.savePdf) {
    const ym = prevDate.slice(0, 7);
    setTimeout(() => { try { exportPdf(S.rvDays.filter(x => x.startsWith(ym)).sort(), `かんじノート_${ym}.pdf`, false); } catch (e) {} }, 2000);
  }
  // 前一天的 PDF 最後再更新一次
  if (prevDate && window.AndroidStore && AndroidStore.savePdf && S.rvDays.indexOf(prevDate) >= 0)
    setTimeout(() => { try { exportPdf([prevDate], `かんじノート_${prevDate}.pdf`, false); } catch (e) {} }, 1200);
}
const pAvg = (d) => { const v = d.pScores.filter(x => x != null); return v.length ? avg(v) : (d.pScores.length ? 100 : 0); };
const tPct = (d) => d.test.length ? 100 * d.tRes.filter(Boolean).length / d.test.length : 0;
function dayScore(d) { const w = weights(); return Math.round(w.p * pAvg(d) + w.t * tPct(d) + w.s * (d.sScore || 0)); }
function dayDone(d) { return d.pScores.length >= d.practice.length && d.tRes.length >= d.test.length && d.sScore != null; }

/* ---------- 寵物 ---------- */
function petLevel() { return 1 + Math.floor(((S.pet && S.pet.xp) || 0) / 150); }
function petXP(n) { if (S.pet) S.pet.xp += Math.round(n); }
function petFood(n) { if (S.pet) S.pet.food += n; }
let petMood = null, petMsg = null;
function petState() {
  const p = S.pet;
  if (petMood) return petMood;
  if (p.full < 30) return 'hungry';
  if (dayDone(S.day)) return 'happy';
  const hr = new Date().getHours();
  if (hr >= 21 || hr < 6) return 'sleep';
  return 'normal';
}
function petSay() {
  if (petMsg) return petMsg;
  const p = S.pet, d = S.day;
  if (p.full < 30) return 'おなかが すいたよ…';
  const hr = new Date().getHours();
  if ((hr >= 21 || hr < 6) && !dayDone(d)) return 'ねむいけど… いっしょに がんばる！';
  if (dayDone(d)) return dayScore(d) >= S.cfg.pass ? 'きょうも がんばったね！' : 'おつかれさま！ あしたも いっしょに がんばろう';
  if (!d.pScores.length) return 'きょうも いっしょに れんしゅう しよう！';
  if (d.pScores.length < d.practice.length) return `あと ${d.practice.length - d.pScores.length}もん！ がんばれ！`;
  if (d.tRes.length < d.test.length) return 'テストに ちょうせん しよう！';
  return 'きょうの ぶんを かいてみよう！';
}
const CHEER = ['がんばって！', 'ゆっくり ていねいに', 'とめ・はね・はらい', 'いい かんじ！', 'しせいを よくね', 'みてるよ！', 'その ちょうし！'];

/* ---------- 書寫紀錄（給家長回顧） ---------- */
// Android 版存成檔案、永久保留；網頁版（localStorage 容量有限）保留 30 天
const RV_DAYS = window.AndroidStore ? 100000 : 30;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let idx = -1, dmax = 0;
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax <= eps) return [a, b];
  return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps));
}
const q63 = (v) => B64[Math.max(0, Math.min(63, Math.round(v * 63)))];
function encStrokes(strokes) { return strokes.map(st => rdp(st, 0.008).map(p => q63(p[0]) + q63(p[1])).join('')).join('.'); }
function decStrokes(str) {
  if (!str) return [];
  return str.split('.').map(t => { const a = []; for (let i = 0; i + 1 < t.length; i += 2) a.push([B64.indexOf(t[i]) / 63, B64.indexOf(t[i + 1]) / 63]); return a; });
}
const rvKey = (date) => 'kanjinote-rv-' + date;
function rvLoad(date) { try { return JSON.parse(Store.get(rvKey(date))) || null; } catch (e) { return null; } }
let RV = null;
function rv() {
  const t = S.day.date;
  if (!RV || RV.date !== t) RV = rvLoad(t) || { date: t, practice: [], test: [], sentence: null };
  return RV;
}
function rvUpdateSum() {
  if (!RV || !S.day || RV.date !== S.day.date) return;
  const d = S.day;
  RV.sum = { score: dayScore(d), grade: d.grade, p: [d.pScores.length, d.practice.length, Math.round(pAvg(d))],
             t: [d.tRes.filter(Boolean).length, d.test.length], s: d.sScore, claimed: !!d.claimed };
}
function rvSave() {
  rvUpdateSum();
  Store.set(rvKey(RV.date), JSON.stringify(RV));
  pdfDirty = true;
  if (S.rvDays.indexOf(RV.date) < 0) {
    S.rvDays.push(RV.date);
    while (S.rvDays.length > RV_DAYS) Store.del(rvKey(S.rvDays.shift()));
    save();
  }
}
const cellRec = (c, sc) => [c.ch, sc, encStrokes(c.strokes)];

/* ---------- 畫面 ---------- */
const app = $('#app'), modal = $('#modal');
let screen = 'home';
function go(name, ...args) { screen = name; closeModal(); SCREENS[name](...args); if (name === 'home') autoPdf(); }
function closeModal() { modal.classList.add('hidden'); modal.innerHTML = ''; }
function openModal(html) { modal.innerHTML = `<div class="dialog">${html}</div>`; modal.classList.remove('hidden'); return modal.firstChild; }
window.appBack = function () {
  if (!modal.classList.contains('hidden')) { closeModal(); return true; }
  if (screen !== 'home' && S.pet) { go('home'); return true; }
  return false;
};

function companion() {
  if (!S.pet) return '';
  return `<div class="companion"><div class="speech">${esc(pick(CHEER))}</div><div class="pet">${petSVG(S.pet.type, 'normal', petLevel())}</div></div>`;
}

/* ---- 首次設定 ---- */
function screenSetup(step = 1, chosen = null) {
  if (step === 1) {
    app.innerHTML = `<div class="bar"><div class="title">かんじノート</div></div>
      <div class="home"><div class="big" style="text-align:center">いっしょに べんきょうする<br>なかまを えらんでね</div>
      <div class="pets">${PETS.map(p => `<button data-p="${p.id}"><div class="pet">${petSVG(p.id, 'normal', 1)}</div><span>${p.name}</span></button>`).join('')}</div></div>`;
    app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => screenSetup(2, b.dataset.p));
  } else {
    const nm = petInfo(chosen).name;
    app.innerHTML = `<div class="bar"><div class="title">かんじノート</div></div>
      <div class="home center"><div class="pet" style="width:200px;height:200px">${petSVG(chosen, 'happy', 1)}</div>
      <div class="big">なんねんせい？</div>
      <div class="opts">${[1, 2, 3, 4, 5, 6].map(g => `<button data-g="${g}" class="big">${g}</button>`).join('')}</div>
      <p class="zh small muted">（家長之後可在「設定」中變更年級與各項設定，預設 PIN：0000）</p></div>`;
    app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      S.cfg.grade = +b.dataset.g;
      S.pet = { type: chosen, name: nm, full: 80, xp: 0, food: 2, love: 0, pats: 0, last: today(), changed: today() };
      S.day = null; ensureDay(); go('home');
    });
  }
}

/* ---- なかまを かえる（こどもが じぶんで、1しゅうかんに 1かい） ---- */
const PET_LOCK_DAYS = 7;
function petNextChange() {
  if (!S.pet.changed) return null;
  const n = new Date(S.pet.changed); n.setDate(n.getDate() + PET_LOCK_DAYS);
  return today(n) > today() ? n : null;
}
function screenPetPick() {
  const next = petNextChange();
  app.innerHTML = `<div class="bar"><button id="back" class="ib">${IC.back}</button><div class="title">なかまを かえる</div></div>
    <div class="home">
      <div class="speech">${next ? `つぎに かえられるのは ${next.getMonth() + 1}がつ${next.getDate()}にち だよ` : 'あたらしい なかまを えらんでね。かえたら 1しゅうかんは かえられないよ'}</div>
      <div class="pets">${PETS.map(p => `<button data-p="${p.id}" class="${S.pet.type === p.id ? 'on' : ''}" ${next ? 'disabled' : ''}><div class="pet">${petSVG(p.id, S.pet.type === p.id ? 'happy' : 'normal', 1)}</div><span>${p.name}</span></button>`).join('')}</div>
    </div>`;
  $('#back').onclick = () => go('home');
  if (next) return;
  app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    const id = b.dataset.p;
    if (id === S.pet.type) return go('home');
    const info = petInfo(id);
    const dl = openModal(`<div class="pet" style="width:180px;height:180px;margin:0 auto">${petSVG(id, 'happy', petLevel())}</div>
      <div class="big" style="text-align:center">${info.name}に する？</div>
      <div class="small" style="text-align:center">1しゅうかんは かえられないよ</div>
      <div class="row" style="justify-content:center"><button id="y" class="primary">これに する</button><button id="n">やめる</button></div>`);
    dl.querySelector('#n').onclick = closeModal;
    dl.querySelector('#y').onclick = () => {
      const old = petInfo(S.pet.type).name;
      S.pet.type = id; if (S.pet.name === old) S.pet.name = info.name;
      S.pet.changed = today(); save();
      petMood = 'happy'; petMsg = 'よろしくね！'; go('home'); petMood = null; petMsg = null;
    };
  });
}

/* ---- ホーム ---- */
function screenHome() {
  ensureDay();
  const d = S.day, sc = dayScore(d), done = dayDone(d), p = S.pet;
  const can = done && sc >= S.cfg.pass;
  const pd = d.pScores.length, td = d.tRes.length;
  const dt = new Date();
  app.innerHTML = `
  <div class="bar"><div class="title">かんじノート <span class="small">${dt.getMonth() + 1}がつ${dt.getDate()}にち ・ ${d.grade}ねんせい</span></div>
    <button id="cfg" class="small">⚙ おうちの人</button></div>
  <div class="home grow">
    <div class="petbox">
      <div class="pet">${petSVG(p.type, petState(), petLevel())}</div>
      <div class="info">
        <div class="row"><b class="big">${esc(p.name)}</b><span>Lv.${petLevel()}</span><button id="chg" class="small" style="margin-left:auto">なかまを かえる</button></div>
        <div class="speech">${esc(petSay())}</div>
        <div class="row small">おなか <div class="meter grow"><div style="width:${p.full}%"></div></div></div>
        <div class="row">
          <button id="pat">なでる</button>
          <button id="feed" class="row"><span class="ficon">${foodIcon(p.type)}</span>× ${p.food}</button>
          <button id="play">あそぶ</button>
        </div>
      </div>
    </div>
    <div class="menu">
      <div class="card ${pd >= d.practice.length ? 'done' : ''}" id="m1"><div class="num">✎</div>
        <div><div class="t">れんしゅう</div><div class="s">1もん ${S.cfg.reps}かい かこう</div></div>
        <div class="st">${pd} / ${d.practice.length}</div></div>
      <div class="card ${td >= d.test.length ? 'done' : ''}" id="m2"><div class="num">✓</div>
        <div><div class="t">テスト <span class="small">（まいにち かならず）</span></div><div class="s">よみかたを みて かこう</div></div>
        <div class="st">${td} / ${d.test.length}${td >= d.test.length ? `<br><span class="small">${d.tRes.filter(Boolean).length}もん せいかい</span>` : ''}</div></div>
      <div class="card ${d.sScore != null ? 'done' : ''}" id="m3"><div class="num">文</div>
        <div><div class="t">きょうの ぶん</div><div class="s">ぶんを うつして かこう</div></div>
        <div class="st">${d.sScore != null ? d.sScore + 'てん' : 'まだ'}</div></div>
    </div>
    <div class="score-line">
      <div><div class="small">きょうの てんすう</div><div class="big">${sc}<span class="small">てん</span></div>
        <div class="small muted">${S.cfg.pass}てん いじょうで ごほうび</div></div>
      <button id="rw" class="${can ? 'primary' : ''}" ${can ? '' : 'disabled'}>${d.claimed ? 'ごほうび（もらったよ）' : 'ごほうび がめん'}</button>
    </div>
  </div>`;
  $('#m1').onclick = () => pd >= d.practice.length ? toast('れんしゅうは もう おわったよ！') : go('practice');
  $('#m2').onclick = () => td >= d.test.length ? go('testResult') : go('test');
  $('#m3').onclick = () => go('sentence');
  $('#rw').onclick = () => go('reward');
  $('#cfg').onclick = () => askPin(() => go('settings'));
  $('#chg').onclick = () => go('petPick');
  const react = (mood, msg) => { petMood = mood; petMsg = msg; save(); screenHome(); petMood = null; petMsg = null; };
  $('#pat').onclick = () => {
    if (p.pats >= 5) return react('happy', 'えへへ、もう いっぱい なでてもらったよ');
    p.pats++; p.love++; react('happy', pick(['きもちいい〜', 'うれしいな！', 'えへへ']));
  };
  $('#feed').onclick = () => {
    if (p.food <= 0) return react('normal', 'れんしゅうを すると ごはんが もらえるよ');
    if (p.full >= 100) return react('normal', 'おなか いっぱいだよ');
    p.food--; p.full = Math.min(100, p.full + 25); react('eat', pick(['おいしい！', 'もぐもぐ… ありがとう！', 'ごちそうさま！']));
  };
  $('#play').onclick = () => {
    if (td < d.test.length) return react('normal', 'テストが おわったら あそぼうね！');
    p.love += 2; react('play', pick(['たのしいね！', 'もう いっかい！', 'わーい！']));
  };
}
function toast(msg) {
  const b = openModal(`<div class="big" style="text-align:center">${esc(msg)}</div><button class="primary">OK</button>`);
  b.querySelector('button').onclick = closeModal;
}

/* ---- 書寫格 ---- */
function inputAllowed(e) {
  if (e.pointerType === 'pen') { if (!S.cfg.penSeen) { S.cfg.penSeen = true; save(); } return true; }
  if (e.pointerType === 'touch') {
    if (S.cfg.input === 'pen') return false;
    if (S.cfg.input === 'auto') return !S.cfg.penSeen;
  }
  return true;
}
function Pad() {
  const cells = [], history = [];
  const pad = { cells, eraser: false };
  pad.make = (size, opt = {}) => {
    const el = document.createElement('div');
    el.className = 'cell'; el.style.width = el.style.height = size + 'px';
    el.innerHTML = '<div class="guide-x"></div>';
    const c = { el, strokes: [], ch: opt.ch, fixed: !!opt.fixed, ghost: !!opt.ghost };
    if (opt.ghost || opt.fixed) {
      const g = document.createElement('div');
      g.className = 'ghost' + (opt.fixed ? ' fixed' : '');
      g.style.fontSize = Math.round(size * 0.8) + 'px';
      g.textContent = opt.ch; el.appendChild(g);
    }
    if (!opt.fixed) {
      const cv = document.createElement('canvas');
      const dpr = window.devicePixelRatio || 1;
      cv.width = cv.height = Math.round(size * dpr);
      el.appendChild(cv);
      const ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000'; ctx.fillStyle = '#000';
      const lw = Math.max(2.5, size * 0.04);
      ctx.lineWidth = lw;
      let cur = null, last = null, pid = null;
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      c.redraw = () => {
        ctx.clearRect(0, 0, size, size);
        for (const s of c.strokes) {
          ctx.beginPath(); ctx.moveTo(s[0][0] * size, s[0][1] * size);
          if (s.length === 1) { ctx.arc(s[0][0] * size, s[0][1] * size, lw / 2, 0, 7); ctx.fill(); continue; }
          for (const q of s) ctx.lineTo(q[0] * size, q[1] * size);
          ctx.stroke();
        }
      };
      const erase = (p) => {
        const before = c.strokes.length;
        c.strokes = c.strokes.filter(s => !s.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.07));
        if (c.strokes.length !== before) c.redraw();
      };
      cv.addEventListener('pointerdown', (e) => {
        if (c.locked || !inputAllowed(e)) return;
        e.preventDefault(); pid = e.pointerId;
        try { cv.setPointerCapture(pid); } catch (x) {}
        const p = pos(e);
        if (pad.eraser || e.button === 5 || (e.buttons & 32)) { cur = 'erase'; erase(p); return; }
        cur = [p]; last = p;
        ctx.beginPath(); ctx.arc(p[0] * size, p[1] * size, lw / 2, 0, 7); ctx.fill();
      });
      cv.addEventListener('pointermove', (e) => {
        if (!cur || e.pointerId !== pid) return;
        e.preventDefault();
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of (evs.length ? evs : [e])) {
          const p = pos(ev);
          if (cur === 'erase') { erase(p); continue; }
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004) continue;
          ctx.beginPath(); ctx.moveTo(last[0] * size, last[1] * size); ctx.lineTo(p[0] * size, p[1] * size); ctx.stroke();
          cur.push(p); last = p;
        }
      });
      const end = (e) => {
        if (!cur || e.pointerId !== pid) return;
        if (cur !== 'erase') { c.strokes.push(cur); history.push(c); }
        cur = null; pid = null;
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    c.mark = (sc, ok) => {
      let m = el.querySelector('.mark');
      if (!m) { m = document.createElement('div'); m.className = 'mark'; el.appendChild(m); }
      m.textContent = sc; m.classList.toggle('bad', !ok);
    };
    c.clearMark = () => { const m = el.querySelector('.mark'); if (m) m.remove(); };
    cells.push(c);
    return c;
  };
  pad.undo = () => { const c = history.pop(); if (c && c.strokes.length) { c.strokes.pop(); c.redraw(); } };
  pad.clear = () => { for (const c of cells) if (c.redraw) { c.strokes = []; c.redraw(); c.clearMark(); } history.length = 0; };
  pad.lock = (v) => { for (const c of cells) c.locked = v; };
  return pad;
}
function strokesOf(item, k) { return item.s ? item.s[k] : 0; }
function scoreCell(c, expected) { return Scorer.score(c.strokes, c.ch, expected); }
// 判定一批格子：漢字給分數；假名只看「認不認得出來」（'o' / 'x'），不算進分數
function judge(list, pass) {
  const res = [], kanji = [];
  let bad = 0;
  for (const [c, e] of list) {
    if (Scorer.isKanaChar(c.ch)) {
      const ok = Scorer.recognize(c.strokes, c.ch);
      res.push(ok ? 'o' : 'x'); if (!ok) bad++;
      c.mark(ok ? '○' : '？', ok);
    } else {
      const sc = scoreCell(c, e);
      res.push(sc); kanji.push(sc);
      c.mark(sc, sc >= pass);
    }
  }
  return { res, kanji, bad, score: kanji.length ? Math.round(avg(kanji)) : null };
}
const KANA_WARN = 'よみにくい かなが あるよ。「？」の じを たしかめてね';

// 找出能放下 n 組（每組 L 格）的最大格子尺寸
function fit(n, L, W, H, gapG = 14, gapL = 10, max = 210) {
  let best = { s: 0, per: 1 };
  for (let per = 1; per <= n; per++) {
    const lines = Math.ceil(n / per);
    const s = Math.min((W - (per - 1) * gapG) / (per * L), (H - (lines - 1) * gapL) / lines, max);
    if (s > best.s) best = { s: Math.floor(s), per };
  }
  return best;
}
const IC = {
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10a6 6 0 0 1 0 12h-3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="M15.5 3.8l4.7 4.7a1.6 1.6 0 0 1 0 2.3L11 20H6.5l-3-3a1.6 1.6 0 0 1 0-2.3L13.2 3.8a1.6 1.6 0 0 1 2.3 0z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M8.5 9.5l6 6" stroke="currentColor" stroke-width="2.4"/><path d="M11 20h9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M20 3v6h-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7M6 9.5V20h12V9.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const ib = (icon, text) => `${IC[icon]}<span>${text}</span>`;
function toolsHTML() {
  return `<div class="tools"><button id="undo" class="ib">${ib('undo', 'もどす')}</button><button id="era" class="ib">${ib('eraser', 'けしゴム')}</button>` +
         `<button id="redo" class="ib hidden">${ib('redo', 'やりなおす')}</button></div>`;
}
function bindTools(pad) {
  $('#undo').onclick = () => pad.undo();
  $('#era').onclick = (e) => { pad.eraser = !pad.eraser; e.currentTarget.classList.toggle('on', pad.eraser); };
}
function setGo(icon, text) { $('#go').innerHTML = ib(icon, text); }
// 評分後：鎖住、顯示「やりなおす」，按下會清空重寫
function afterScore(pad, onRedo) {
  pad.lock(true);
  $('#undo').classList.add('hidden'); $('#era').classList.add('hidden');
  const r = $('#redo'); r.classList.remove('hidden');
  r.onclick = () => {
    pad.clear(); pad.lock(false); pad.eraser = false;
    $('#era').classList.remove('on'); $('#undo').classList.remove('hidden'); $('#era').classList.remove('hidden'); r.classList.add('hidden');
    onRedo();
  };
}

/* ---- れんしゅう ---- */
const YS = 0.6;          // 讀音格相對於漢字格的大小
const MIN_CELL = 96;     // 漢字格太小時改成分兩頁
// 每一組：上面讀音格、下面漢字格。回傳格子大小、每行幾組、分幾頁
function practiceLayout(L, Y, reps, W, H) {
  const unitW = Math.max(L, Y * YS), unitH = 1 + (Y ? YS + 0.06 : 0);
  const tryFit = (n) => {
    let best = { s: 0, per: 1 };
    for (let per = 1; per <= n; per++) {
      const lines = Math.ceil(n / per);
      const sz = Math.min((W - (per - 1) * 16) / (per * unitW), (H - (lines - 1) * 12) / (lines * unitH), 200);
      if (sz > best.s) best = { s: Math.floor(sz), per };
    }
    return best;
  };
  let pages = 1, best = tryFit(reps);
  while (best.s < MIN_CELL && pages < 3 && reps / (pages + 1) >= 2) {
    pages++; best = tryFit(Math.ceil(reps / pages));
  }
  return { s: best.s, ys: Math.max(40, Math.floor(best.s * YS)), per: best.per, pages, perPage: Math.ceil(reps / pages) };
}
function screenPractice() {
  const d = S.day, idx = d.pScores.length;
  if (idx >= d.practice.length) return go('home');
  const item = ITEM.get(d.practice[idx]);
  const both = S.cfg.mode === 'both' && !isKana(item) && item.y;
  const label = { h: 'ひらがな', t: 'カタカナ', k: 'かんじ', w: 'おくりがな', c: 'ことば' }[item.k];
  const tag = { kun: '<span class="tag">くんよみ</span>', on: '<span class="tag">おんよみ</span>' }[readingTag(item)] || '';
  const strokesTxt = item.s.map((n, i) => n && !Scorer.isKanaChar(item.t[i]) ? `${item.t[i]}：${n}かく` : '').filter(Boolean).join('　');
  app.innerHTML = `
    <div class="bar"><button id="back" class="ib">${IC.back}</button><div class="title">れんしゅう ${idx + 1} / ${d.practice.length} ${tag}</div></div>
    ${companion()}
    <div class="qhead">${both ? `<ruby class="word">${esc(item.t)}<rt>${esc(item.y)}</rt></ruby>` : `<div class="word">${esc(item.t)}</div>`}
      <div><div class="meta">${label}・${item.g}ねん　${esc(strokesTxt)}</div>
      ${both ? '<div class="meta">うえの ちいさい ますに よみがなを かこう</div>' : ''}</div></div>
    <div class="grid-area"><div class="grid" id="grid"></div></div>
    <div class="bar bottom">${toolsHTML()}<button id="pg" class="ib hidden"></button>
      <div class="row"><span id="res" class="big"></span><button id="go" class="primary ib">${ib('check', 'さいてん')}</button></div></div>
    <div id="warn" class="warn hidden"></div>`;
  $('#back').onclick = () => go('home');
  const area = $('.grid-area'), L = item.t.length, reps = S.cfg.reps;
  const Y = both ? item.y.length : 0;
  const lay = practiceLayout(L, Y, reps, area.clientWidth - 12, area.clientHeight - 12);
  const pad = Pad(), grid = $('#grid'), info = [];
  const pageEls = [];
  let line;
  for (let r = 0; r < reps; r++) {
    const pi = Math.floor(r / lay.perPage), ri = r % lay.perPage;
    if (!pageEls[pi]) { const pe = document.createElement('div'); pe.className = 'gpage'; grid.appendChild(pe); pageEls[pi] = pe; }
    if (ri % lay.per === 0) { line = document.createElement('div'); line.className = 'line'; pageEls[pi].appendChild(line); }
    const grp = document.createElement('div'); grp.className = 'stack';
    if (Y) {
      const yg = document.createElement('div'); yg.className = 'group yomi-group';
      for (let k = 0; k < Y; k++) { const c = pad.make(lay.ys, { ch: item.y[k], ghost: r === 0 }); info.push([c, 0]); yg.appendChild(c.el); }
      grp.appendChild(yg);
    }
    const kg = document.createElement('div'); kg.className = 'group';
    for (let k = 0; k < L; k++) { const c = pad.make(lay.s, { ch: item.t[k], ghost: r === 0 }); info.push([c, item.s[k]]); kg.appendChild(c.el); }
    grp.appendChild(kg);
    line.appendChild(grp);
  }
  // 分頁
  let page = 0;
  const showPage = () => {
    pageEls.forEach((pe, i) => pe.classList.toggle('hidden', i !== page));
    if (lay.pages > 1) { const b = $('#pg'); b.classList.remove('hidden'); b.innerHTML = ib(page < lay.pages - 1 ? 'next' : 'back', `${page + 1} / ${lay.pages}`); }
  };
  $('#pg').onclick = () => { page = (page + 1) % lay.pages; showPage(); };
  showPage();
  bindTools(pad);
  let result = null;
  $('#go').onclick = () => {
    if (!result) {
      result = judge(info, S.cfg.markPass);
      $('#res').textContent = result.score != null ? `${result.score}てん` : (result.bad ? '' : 'OK！');
      const w = $('#warn');
      if (result.bad) { w.textContent = KANA_WARN; w.classList.remove('hidden'); }
      setGo('next', 'つぎへ');
      afterScore(pad, () => { result = null; $('#res').textContent = ''; $('#warn').classList.add('hidden'); setGo('check', 'さいてん'); });
      return;
    }
    const sc = result.score;
    d.pScores.push(sc);
    rv().practice.push({ id: item.id, sc, L, Y, v2: true, cells: info.map(([c], i) => cellRec(c, result.res[i])) }); rvSave();
    const st = stat(item.id); st.pn++; if (sc != null) st.ps = sc; st.pd = today();
    petXP(sc != null ? sc / 10 : 5);
    if (d.pScores.length % 5 === 0) petFood(1);
    save();
    if (d.pScores.length >= d.practice.length) { toast('れんしゅう おわり！ よく がんばったね！'); screenHome(); screen = 'home'; return; }
    screenPractice();
  };
}

/* ---- テスト ---- */
function screenTest() {
  const d = S.day, idx = d.tRes.length;
  if (idx >= d.test.length) return go('testResult');
  const item = ITEM.get(d.test[idx]);
  const hint = { t: 'カタカナで かこう', k: 'かんじで かこう', c: 'かんじで かこう', w: 'かんじと おくりがなで かこう' }[item.k];
  app.innerHTML = `
    <div class="bar"><button id="back" class="ib">${IC.back}</button><div class="title">テスト ${idx + 1} / ${d.test.length}</div></div>
    ${companion()}
    <div class="prompt"><div class="p">${esc(item.p)}</div><div class="hint">${hint}（${item.t.length}もじ）</div></div>
    <div class="grid-area"><div class="grid" id="grid"></div></div>
    <div class="answer" id="ans"></div>
    <div class="bar bottom">${toolsHTML()}<button id="go" class="primary ib">${ib('check', 'こたえあわせ')}</button></div>`;
  $('#back').onclick = () => go('home');
  const area = $('.grid-area'), L = item.t.length;
  const { s } = fit(1, L, area.clientWidth - 12, area.clientHeight - 12, 14, 10, 240);
  const pad = Pad(), line = document.createElement('div'), grp = document.createElement('div');
  line.className = 'line'; grp.className = 'group';
  for (let k = 0; k < L; k++) grp.appendChild(pad.make(s, { ch: item.t[k] }).el);
  line.appendChild(grp); $('#grid').appendChild(line);
  bindTools(pad);
  let checked = null, scores = [];
  $('#go').onclick = () => {
    if (checked === null) {
      const j = judge(pad.cells.map((c, i) => [c, strokesOf(item, i)]), S.cfg.testPass);
      scores = j.res;
      const kanjiOk = j.kanji.every(x => x >= S.cfg.testPass);
      const ok = kanjiOk && !j.bad;
      pad.lock(true); $('#undo').classList.add('hidden'); $('#era').classList.add('hidden');
      $('#ans').innerHTML = ok ? '<b>○</b> せいかい！'
        : `<b>×</b> こたえ：<b>${esc(item.t)}</b>${kanjiOk && j.bad ? '<div class="small">かなを たしかめてね</div>' : ''}`;
      setGo('next', 'つぎへ');
      checked = ok;
      return;
    }
    d.tRes.push(checked); d.tAns.push(item.id);
    rv().test.push({ id: item.id, ok: checked, cells: pad.cells.map((c, i) => cellRec(c, scores[i])) }); rvSave();
    const st = stat(item.id); st.tn++; if (!checked) st.tw++; st.lw = !checked;
    if (checked) petXP(5);
    if (d.tRes.length >= d.test.length) petFood(3);
    save();
    screenTest();
  };
}
function screenTestResult() {
  const d = S.day;
  const rows = d.test.map((id, i) => {
    const it = ITEM.get(id); const r = d.tRes[i];
    return `<tr><td>${esc(it.p)}</td><td style="font-weight:400;font-size:30px">${esc(it.t)}</td><td>${r === undefined ? '' : r ? '○' : '×'}</td></tr>`;
  }).join('');
  const c = d.tRes.filter(Boolean).length;
  app.innerHTML = `<div class="bar"><button id="back" class="ib">${IC.back}</button><div class="title">テストの けっか</div></div>
    <div class="result grow"><div class="big">${d.test.length}もん ちゅう ${c}もん せいかい</div>
    <div class="small">まちがえた もんだいは これから よく でるよ</div>
    <table>${rows}</table><button id="home" class="primary">ホームへ</button></div>`;
  $('#back').onclick = $('#home').onclick = () => go('home');
}

/* ---- きょうの ぶん ---- */
function screenSentence() {
  const d = S.day, sen = SENT.get(d.sentence);
  const chars = sen.segs.map(x => x[0]).join('').replace(/ /g, '').split('');
  const ruby = sen.segs.map(([t, r]) => t === ' ' ? '　' : r ? `<ruby>${esc(t)}<rt>${esc(r)}</rt></ruby>` : esc(t)).join('');
  app.innerHTML = `
    <div class="bar"><button id="back" class="ib">${IC.back}</button><div class="title">きょうの ぶん</div></div>
    ${companion()}
    <div class="ruby-line">${ruby}</div>
    <div class="small" style="padding:0 14px">うえの ぎょうは なぞって、したの ぎょうは じぶんで かこう</div>
    <div class="grid-area"><div class="grid" id="grid"></div></div>
    <div class="bar bottom">${toolsHTML()}<div class="row"><span id="res" class="big">${d.sScore != null ? 'まえ：' + d.sScore + 'てん' : ''}</span><button id="go" class="primary ib">${ib('check', 'さいてん')}</button></div></div>
    <div id="warn" class="warn hidden"></div>`;
  $('#back').onclick = () => go('home');
  const area = $('.grid-area'), n = chars.length;
  // 2 行：なぞり + 自分で
  let best = { s: 0, per: n };
  for (let per = n; per >= 4; per--) {
    const lines = 2 * Math.ceil(n / per);
    const s = Math.min((area.clientWidth - 12) / per, (area.clientHeight - 12 - (lines - 1) * 10 - 16) / lines, 150);
    if (s > best.s) best = { s: Math.floor(s), per };
  }
  const pad = Pad(), grid = $('#grid'), scored = [];
  for (let copy = 0; copy < 2; copy++) {
    for (let k = 0; k < n; k++) {
      if (k % best.per === 0) { var line = document.createElement('div'); line.className = 'line'; var grp = document.createElement('div'); grp.className = 'group'; line.appendChild(grp); grid.appendChild(line); }
      const ch = chars[k], fixed = PUNCT.has(ch);
      const c = pad.make(best.s, { ch, ghost: copy === 0 && !fixed, fixed });
      if (!fixed) scored.push([c, sen.s[k]]);
      grp.appendChild(c.el);
    }
    if (copy === 0) { const sp = document.createElement('div'); sp.style.height = '16px'; grid.appendChild(sp); }
  }
  bindTools(pad);
  let done = false;
  $('#go').onclick = () => {
    if (!done) {
      const j = judge(scored, S.cfg.markPass);
      // 有漢字：漢字平均；只有假名：認得出來的比例
      const sc = j.score != null ? j.score : Math.round(100 * (scored.length - j.bad) / Math.max(1, scored.length));
      const sm = new Map(scored.map(([c], i) => [c, j.res[i]]));
      if (j.bad) { $('#warn').textContent = KANA_WARN; $('#warn').classList.remove('hidden'); }
      rv().sentence = { id: sen.id, sc, per: best.per, n, cells: pad.cells.map(c => cellRec(c, sm.has(c) ? sm.get(c) : null)) }; rvSave();
      d.sScore = Math.max(d.sScore || 0, sc); petXP(5);
      if (!d.sentDone) { d.sentDone = true; petFood(1); }
      save();
      $('#res').textContent = `${sc}てん`; setGo('home', 'ホームへ'); done = true;
      afterScore(pad, () => go('sentence'));
      return;
    }
    go('home');
  };
}

/* ---- ごほうび ---- */
function screenReward() {
  const d = S.day, sc = dayScore(d);
  if (!(dayDone(d) && sc >= S.cfg.pass)) return go('home');
  const dt = new Date();
  app.innerHTML = `<div class="bar"><button id="back" class="ib">${IC.back}</button><div class="title">ごほうび</div></div>
    <div class="reward">
      <div class="small">${dt.getFullYear()}ねん ${dt.getMonth() + 1}がつ ${dt.getDate()}にち</div>
      <div class="big">きょうは <b style="font-size:64px">${sc}</b> てん！</div>
      <div class="pet">${petSVG(S.pet.type, 'happy', petLevel())}</div>
      <div>おこづかい</div><div class="amount">${S.cfg.allowance}えん</div>
      ${d.claimed ? '<div class="stamp">もらったよ</div>' : '<div>この がめんを おうちの人に みせてね</div><button id="ok" class="primary">おうちの人の かくにん</button>'}
    </div>`;
  $('#back').onclick = () => go('home');
  if (!d.claimed) $('#ok').onclick = () => askPin(() => {
    d.claimed = true;
    S.history.push({ date: d.date, score: sc, amount: S.cfg.allowance });
    save(); screenReward();
  });
}

/* ---- 學習紀錄（家長回顧）＋ PDF ---- */
// 一格：{ch, sc(分數 / 'o' / 'x' / null), d(筆跡), f(大小倍率), fixed}
const toCell = (r, f = 1) => ({ ch: r[0], sc: r[1], d: r[2], f });
const isLow = (sc) => sc === 'x' || (typeof sc === 'number' && sc < S.cfg.markPass);
const lowCells = (cells) => cells.some(c => isLow(c[1]));
// 把紀錄轉成「組」：每組有幾列格子（練習：上讀音、下漢字）
function practiceGroups(e) {
  const per = e.L + e.Y, groups = [];
  for (let k = 0; k < e.cells.length; k += per) {
    const chunk = e.cells.slice(k, k + per);
    const yomi = e.v2 ? chunk.slice(0, e.Y) : chunk.slice(e.L);
    const kanji = e.v2 ? chunk.slice(e.Y) : chunk.slice(0, e.L);
    const rows = [];
    if (yomi.length) rows.push(yomi.map(r => toCell(r, 0.6)));
    rows.push(kanji.map(r => toCell(r)));
    groups.push(rows);
  }
  return groups;
}
function sentenceGroups(e) {
  const groups = [];
  for (let cp = 0; cp < 2; cp++) for (let k = 0; k < e.n; k += e.per)
    groups.push([e.cells.slice(cp * e.n + k, cp * e.n + Math.min(k + e.per, e.n)).map(r => Object.assign(toCell(r), { fixed: PUNCT.has(r[0]) }))]);
  return groups;
}
function layoutGroups(groups, size, maxW, gap = 12) {
  const rowW = (row) => row.reduce((a, c) => a + c.f * size, 0);
  const rowH = (row) => Math.max(...row.map(c => c.f * size));
  const gw = (g) => Math.max(...g.map(rowW)), gh = (g) => g.reduce((a, r) => a + rowH(r), 0) + (g.length - 1) * 4;
  const lines = [];
  let cur = null;
  for (const g of groups) {
    const w = gw(g), h = gh(g);
    if (!cur || (cur.w + gap + w > maxW && cur.items.length)) { cur = { items: [], w: -gap, h: 0 }; lines.push(cur); }
    cur.items.push({ g, x: cur.w + gap, w }); cur.w += gap + w; cur.h = Math.max(cur.h, h);
  }
  let H = 0; for (const l of lines) { l.y = H; H += l.h + gap; }
  return { lines, H: Math.max(0, H - gap + 4), size, rowW, rowH };
}
function paintCell(x, c, px, top, sz) {
  x.strokeStyle = '#000'; x.lineWidth = Math.max(1.2, sz * 0.025); x.strokeRect(px + 0.5, top + 0.5, sz - 1, sz - 1);
  x.strokeStyle = '#bbb'; x.lineWidth = 1; x.setLineDash([3, 3]); x.beginPath();
  x.moveTo(px + sz / 2, top + 2); x.lineTo(px + sz / 2, top + sz - 2); x.moveTo(px + 2, top + sz / 2); x.lineTo(px + sz - 2, top + sz / 2); x.stroke();
  x.setLineDash([]);
  if (c.fixed) { x.fillStyle = '#000'; x.font = `400 ${sz * 0.7}px Klee`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.ch, px + sz / 2, top + sz / 2); }
  x.strokeStyle = '#000'; x.lineWidth = Math.max(1.6, sz * 0.045); x.lineCap = 'round'; x.lineJoin = 'round';
  for (const st of decStrokes(c.d)) {
    if (!st.length) continue;
    x.beginPath(); x.moveTo(px + st[0][0] * sz, top + st[0][1] * sz);
    if (st.length === 1) x.lineTo(px + st[0][0] * sz + 0.5, top + st[0][1] * sz + 0.5);
    for (const q of st) x.lineTo(px + q[0] * sz, top + q[1] * sz);
    x.stroke();
  }
  if (c.sc != null) {
    const bad = isLow(c.sc), t = c.sc === 'o' ? '○' : c.sc === 'x' ? '？' : String(c.sc);
    const fs = Math.max(11, sz * 0.22);
    x.font = `600 ${fs}px sans-serif`; x.textAlign = 'right'; x.textBaseline = 'bottom';
    const tw = x.measureText(t).width + 5, th = fs + 2;
    x.fillStyle = bad ? '#000' : '#fff'; x.fillRect(px + sz - tw - 1, top + sz - th - 1, tw, th);
    x.fillStyle = bad ? '#fff' : '#000'; x.fillText(t, px + sz - 3, top + sz - 1);
  }
}
function paintGroups(x, x0, y0, lay) {
  for (const ln of lay.lines) for (const it of ln.items) {
    let y = y0 + ln.y;
    for (const row of it.g) {
      const rh = lay.rowH(row);
      let px = x0 + it.x + (it.w - lay.rowW(row)) / 2;
      for (const c of row) { const sz = c.f * lay.size; paintCell(x, c, px, y + rh - sz, sz); px += sz; }
      y += rh + 4;
    }
  }
}
function groupsCanvas(groups, size, W) {
  const lay = layoutGroups(groups, size, W);
  const cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = lay.H * dpr; cv.style.width = W + 'px'; cv.style.height = lay.H + 'px';
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  paintGroups(x, 0, 0, lay);
  return cv;
}
// 一天的內容整理成區塊（畫面與 PDF 共用）
function dayBlocks(data, onlyLow) {
  const out = [];
  const pr = data.practice.map((e, i) => [e, i]).filter(([e]) => !onlyLow || lowCells(e.cells));
  out.push({ h: `練習（${data.practice.length} 題${onlyLow ? `，需注意 ${pr.length} 題` : ''}）` });
  for (const [e, i] of pr) {
    const it = ITEM.get(e.id) || { t: '?', r: '' };
    const tg = { kun: '訓讀', on: '音讀' }[readingTag(it)] || '';
    out.push({ label: [`${i + 1}.`, it.t, it.y || it.r || '', tg, e.sc != null ? `${e.sc} 分` : '假名'], groups: practiceGroups(e), size: e.L + e.Y > 5 ? 50 : 58 });
  }
  const te = data.test.map((e, i) => [e, i]).filter(([e]) => !onlyLow || !e.ok);
  out.push({ h: `測驗（${data.test.filter(e => e.ok).length} / ${data.test.length} 答對）` });
  for (const [e, i] of te) {
    const it = ITEM.get(e.id) || { t: '?', p: '' };
    out.push({ label: [`${i + 1}.`, e.ok ? '○' : '×', `${it.p} → ${it.t}`, '', ''], groups: [[e.cells.map(r => toCell(r))]], size: 64 });
  }
  if (data.sentence && (!onlyLow || lowCells(data.sentence.cells))) {
    const e = data.sentence, sen = SENT.get(e.id);
    const chars = sen ? sen.segs.map(x => x[0]).join('').replace(/ /g, '') : '';
    out.push({ h: `例句（${e.sc} 分）` });
    out.push({ label: ['', chars, '上：描寫　下：自己寫', '', ''], groups: sentenceGroups(e), size: 46 });
  }
  return out;
}
function rvSummary(date, data) {
  const m = data && data.sum;
  if (m) return `今日分數 ${m.score} 分　練習 ${m.p[0]}/${m.p[1]}（平均 ${m.p[2]}）　測驗 ${m.t[0]}/${m.t[1]}　例句 ${m.s != null ? m.s + ' 分' : '未完成'}${m.claimed ? '　✔ 已領零用錢' : ''}`;
  const lg = S.log.find(l => l.date === date);
  return lg ? `當天分數 ${lg.score} 分${lg.done ? '' : '（未全部完成）'}` : '';
}

let rvFilter = false;
function screenReview(date) {
  date = date || today();
  if (S.day && date === S.day.date) { rv(); rvUpdateSum(); }
  const data = S.day && date === S.day.date ? rv() : rvLoad(date);
  const days = Array.from(new Set([...S.rvDays, S.day.date])).sort().reverse();
  const W = Math.min(760, window.innerWidth - 40);
  app.innerHTML = `<div class="bar zh"><button id="back" class="ib">${IC.back}</button><div class="title">學習紀錄</div>
      <button id="flt" class="${rvFilter ? 'on' : ''}">只看需注意</button><button id="pdf">📄 PDF</button></div>
    <div class="settings zh grow" id="rvbody">
      <div class="opts days">${days.map(x => `<button data-day="${x}" class="${x === date ? 'on' : ''}">${x.slice(5).replace('-', '/')}</button>`).join('')}</div>
      <div>${esc(rvSummary(date, data))}</div>
      <div class="small muted">漢字格低於練習及格線（${S.cfg.markPass} 分）會反白；假名只看認不認得出來：○ 可以、？ 要再確認。<br>
      PDF 每天自動更新，存在「Documents/かんじノート」資料夾。</div>
    </div>`;
  $('#back').onclick = () => go('settings');
  $('#flt').onclick = () => { rvFilter = !rvFilter; screenReview(date); };
  $('#pdf').onclick = () => pdfMenu(date);
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => screenReview(b.dataset.day));
  const body = $('#rvbody');
  if (!data || (!data.practice.length && !data.test.length && !data.sentence)) {
    const sec = document.createElement('section'); sec.textContent = '這一天還沒有書寫紀錄。'; body.appendChild(sec); return;
  }
  for (const bl of dayBlocks(data, rvFilter)) {
    const sec = document.createElement('section');
    if (bl.h) { sec.innerHTML = `<h3>${esc(bl.h)}</h3>`; body.appendChild(sec); continue; }
    const [no, t, y, tg, sc] = bl.label;
    sec.innerHTML = `<div class="row"><span>${esc(no)}</span><b style="font-size:26px;font-family:Klee">${esc(t)}</b><span>${esc(y)}</span>${tg ? `<span class="tag">${esc(tg)}</span>` : ''}<span style="margin-left:auto">${esc(sc)}</span></div>`;
    sec.appendChild(groupsCanvas(bl.groups, bl.size, W));
    body.appendChild(sec);
  }
}
function pdfMenu(date) {
  const ym = date.slice(0, 7);
  const dl = openModal(`<div class="zh" style="display:flex;flex-direction:column;gap:12px">
    <b>PDF</b>
    <button id="p1" class="primary">${date} 這一天</button>
    <button id="p2">${ym} 整個月（合併）</button>
    <div class="small muted" id="pmsg"></div>
    <button id="pc">關閉</button></div>`);
  const msg = dl.querySelector('#pmsg');
  const run = (fn) => { msg.textContent = '產生中…'; setTimeout(() => { try { msg.textContent = fn(); } catch (e) { msg.textContent = '失敗：' + e.message; } }, 50); };
  dl.querySelector('#p1').onclick = () => run(() => exportPdf([date], `かんじノート_${date}.pdf`, true));
  dl.querySelector('#p2').onclick = () => run(() => exportPdf(S.rvDays.filter(x => x.startsWith(ym)).sort(), `かんじノート_${ym}.pdf`, true));
  dl.querySelector('#pc').onclick = closeModal;
}

/* ---- PDF 產生（A4，每頁一張 JPEG 影像，不需外部函式庫） ---- */
const PDF_W = 1240, PDF_H = 1754, PDF_M = 70;
function renderDayPages(date, pages) {
  const data = S.day && date === S.day.date ? (rvUpdateSum(), rv()) : rvLoad(date);
  if (!data) return;
  let cv, x, y;
  const newPage = () => {
    cv = document.createElement('canvas'); cv.width = PDF_W; cv.height = PDF_H;
    x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PDF_W, PDF_H);
    x.fillStyle = '#000'; x.textBaseline = 'top'; x.textAlign = 'left';
    x.font = '400 20px "Noto Sans CJK TC", sans-serif';
    x.fillText(`かんじノート　${date}`, PDF_M, PDF_H - PDF_M + 20);
    x.textAlign = 'right'; x.fillText(String(pages.length + 1), PDF_W - PDF_M, PDF_H - PDF_M + 20); x.textAlign = 'left';
    pages.push(cv); y = PDF_M;
  };
  const need = (h) => { if (y + h > PDF_H - PDF_M) newPage(); };
  newPage();
  const dt = date.split('-');
  x.font = '600 44px Klee, "Noto Sans CJK TC", sans-serif';
  x.fillText(`學習紀錄　${dt[0]}年${+dt[1]}月${+dt[2]}日${data.sum ? `（${data.sum.grade}年級）` : ''}`, PDF_M, y); y += 64;
  x.font = '500 24px "Noto Sans CJK TC", sans-serif';
  x.fillText(rvSummary(date, data), PDF_M, y); y += 44;
  x.fillRect(PDF_M, y, PDF_W - 2 * PDF_M, 3); y += 20;
  const W = PDF_W - 2 * PDF_M;
  for (const bl of dayBlocks(data, false)) {
    x.textAlign = 'left'; x.textBaseline = 'top'; x.fillStyle = '#000';
    if (bl.h) {
      need(70); y += 10;
      x.font = '700 30px "Noto Sans CJK TC", sans-serif'; x.fillText('■ ' + bl.h, PDF_M, y); y += 48; continue;
    }
    const lay = layoutGroups(bl.groups, bl.size, W - 20);
    need(44 + Math.min(lay.H, PDF_H - 2 * PDF_M - 60));
    const [no, t, yy, tg, sc] = bl.label;
    let px = PDF_M;
    const txt = (s2, font) => { if (!s2) return; x.font = font; x.fillText(s2, px, y); px += x.measureText(s2).width + 16; };
    txt(no, '500 24px sans-serif');
    txt(t, '400 30px Klee, "Noto Sans CJK JP", sans-serif');
    txt(yy, '400 24px Klee, "Noto Sans CJK JP", sans-serif');
    txt(tg ? `【${tg}】` : '', '500 22px "Noto Sans CJK TC", sans-serif');
    if (sc) { x.font = '600 24px "Noto Sans CJK TC", sans-serif'; x.textAlign = 'right'; x.fillText(sc, PDF_W - PDF_M, y); x.textAlign = 'left'; }
    y += 40;
    // 太長就逐行換頁
    for (const ln of lay.lines) {
      need(ln.h + 12);
      paintGroups(x, PDF_M + 10, y - ln.y, { ...lay, lines: [ln] });
      y += ln.h + 12;
    }
    y += 10;
  }
}
function pdfBytes(canvases) {
  const enc = new TextEncoder(), chunks = [], offs = [];
  let len = 0;
  const push = (u8) => { chunks.push(u8); len += u8.length; };
  const str = (t) => push(enc.encode(t));
  const n = canvases.length, objs = 2 + n * 3;
  str('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj = (id, body) => { offs[id] = len; str(`${id} 0 obj\n`); body(); str('\nendobj\n'); };
  obj(1, () => str('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => str(`<< /Type /Pages /Count ${n} /Kids [${canvases.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  canvases.forEach((cv, i) => {
    const pid = 3 + i * 3, cid = pid + 1, iid = pid + 2;
    const b64 = cv.toDataURL('image/jpeg', 0.82).split(',')[1], bin = atob(b64);
    const jpg = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) jpg[k] = bin.charCodeAt(k);
    const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
    obj(pid, () => str(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R >>`));
    obj(cid, () => str(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(iid, () => { str(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); str('\nendstream'); });
  });
  const xref = len;
  let t = `xref\n0 ${objs + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= objs; id++) t += String(offs[id]).padStart(10, '0') + ' 00000 n \n';
  t += `trailer\n<< /Size ${objs + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  str(t);
  const out = new Uint8Array(len); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
function toB64(u8) { let s2 = ''; for (let i = 0; i < u8.length; i += 0x8000) s2 += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s2); }
// 產生並儲存 PDF；open=true 時順便開啟（網頁版則下載）
function exportPdf(dates, fname, open) {
  const pages = [];
  for (const dte of dates) renderDayPages(dte, pages);
  if (!pages.length) return '沒有紀錄';
  const bytes = pdfBytes(pages);
  if (window.AndroidStore && AndroidStore.savePdf) {
    const where = AndroidStore.savePdf(fname, toB64(bytes));
    if (open) AndroidStore.openPdf(fname);
    return where ? `已儲存：${where}` : '儲存失敗';
  }
  if (open) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
  }
  return `已產生 ${fname}（${pages.length} 頁）`;
}
// 每天自動更新：回到主畫面或離開 App 時，若今天有新的書寫就重新產生今天的 PDF
let pdfDirty = false, pdfTimer = null;
function autoPdf() {
  if (!pdfDirty || !(window.AndroidStore && AndroidStore.savePdf)) return;
  clearTimeout(pdfTimer);
  pdfTimer = setTimeout(autoPdfNow, 600);
}
function autoPdfNow() {
  clearTimeout(pdfTimer);
  if (!pdfDirty || !(window.AndroidStore && AndroidStore.savePdf)) return;
  pdfDirty = false;
  try { exportPdf([S.day.date], `かんじノート_${S.day.date}.pdf`, false); } catch (e) {}
}

/* ---- PIN ---- */
function askPin(ok) {
  let v = '';
  const dl = openModal(`<div class="zh" style="text-align:center">請輸入家長 PIN</div><div class="pinview" id="pv"></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '×'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`);
  const pv = dl.querySelector('#pv');
  dl.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === '×') return closeModal();
    if (k === 'C') v = ''; else v += k;
    pv.textContent = '●'.repeat(v.length);
    if (v.length >= S.cfg.pin.length) {
      if (v === S.cfg.pin) { closeModal(); ok(); } else { v = ''; pv.textContent = '錯誤'; }
    }
  });
}

/* ---- 設定（家長用） ---- */
const SLIDER_FMT = {
  strictV: v => `${v}（${strictName(v)}）`, markPass: v => v + ' 分', testPass: v => v + ' 分',
};
const SLIDER_NAME = { strictV: '嚴格度', markPass: '練習格及格線', testPass: '測驗每字及格' };
function slider(key, min, max, step) {
  const v = S.cfg[key];
  return `<div class="slider" data-key="${key}"><div class="row"><span>${SLIDER_NAME[key]}</span><b class="sl-val">${SLIDER_FMT[key](v)}</b></div>
    <div class="row"><button data-sl="-">－</button><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><button data-sl="+">＋</button></div></div>`;
}
function screenSettings() {
  const c = S.cfg;
  const opt = (key, vals, fmt = (x) => x) => `<div class="opts">${vals.map(v => `<button data-k="${key}" data-v="${v}" class="${String(c[key]) === String(v) ? 'on' : ''}">${fmt(v)}</button>`).join('')}</div>`;
  const wrong = Object.entries(S.stats).filter(([, s]) => s.tw > 0).sort((a, b) => b[1].tw - a[1].tw).slice(0, 15)
    .map(([id, s]) => `${(ITEM.get(id) || {}).t || id}（錯 ${s.tw}/${s.tn}）`).join('、') || '尚無';
  const hist = S.history.slice().reverse().map(h => `<div>${h.date}　${h.score} 分　${h.amount} 円</div>`).join('') || '<div>尚無</div>';
  const log = S.log.slice(-14).reverse().map(l => `<div>${l.date}　${l.score} 分${l.done ? '' : '（未完成）'}</div>`).join('') || '<div>尚無</div>';
  app.innerHTML = `<div class="bar zh"><button id="back" class="ib">${IC.back}</button><div class="title">家長設定</div></div>
  <div class="settings zh grow">
    <button id="review" class="primary" style="font-size:22px">📄 查看孩子寫的字（學習紀錄）</button>
    <section><h3>年級</h3>${opt('grade', [1, 2, 3, 4, 5, 6], g => g + ' 年級')}
      <div class="row"><span>一併複習低年級</span>${opt('review', [true, false], v => v ? '開' : '關')}</div>
      <div class="row"><span>假名題比例</span>${opt('kanaRatio', [0, 10, 20, 30, 50], v => v ? v + '%' : '不出')}</div>
      <div class="small muted">變更後按「重新出今天的題目」才會套用到今天。</div></section>
    <section><h3>練習方式</h3>${opt('mode', ['both', 'kanji'], v => ({ both: '漢字＋讀音假名一起寫', kanji: '只寫漢字' }[v]))}
      <div class="row"><span>音讀・訓讀穿插</span>${opt('pair', [true, false], v => v ? '開' : '關')}</div>
      <div class="small muted">「音讀・訓讀穿插」：同一個漢字會連續出訓讀和音讀各一題（例：食べる → 食事、山 → 火山）。</div>
      <div class="small muted">「一起寫」：每一次都要寫漢字和它的讀音（例：山 → やま、買う → かう），讀音格比較小。</div></section>
    <section><h3>每日份量</h3>
      <div class="row"><span>練習題數</span>${opt('practiceN', [10, 20, 30])}</div>
      <div class="row"><span>每題寫幾次</span>${opt('reps', [5, 10])}</div>
      <div class="row"><span>測驗題數</span>${opt('testN', [10, 15, 20])}</div></section>
    <section><h3>零用錢</h3>
      <div class="row"><span>金額（円）</span>${opt('allowance', [50, 100, 200, 300, 500])}</div>
      <div class="row"><span>及格分數</span>${opt('pass', [70, 80, 90])}</div>
      <div class="row"><span>分數比重</span>${opt('weights', ['30/60/10', '40/50/10', '50/40/10', '20/70/10', '34/33/33'])}</div>
      <div class="small muted">比重順序：練習 / 測驗 / 例句。今日分數 = 練習平均 × 練習% ＋ 測驗答對率 × 測驗% ＋ 例句分數 × 例句%。三項都完成且達及格分數才會出現領取畫面。</div>
      <h3>領取紀錄</h3><div class="hist">${hist}</div></section>
    <section><h3>評分</h3>
      ${slider('strictV', 0, 100, 1, v => `${v}（${strictName(v)}）`)}
      <div class="row"><span>檢查筆畫數</span>${opt('strokeCheck', [true, false], v => v ? '開' : '關')}</div>
      ${slider('markPass', 0, 100, 5, v => v + ' 分')}
      ${slider('testPass', 0, 100, 5, v => v + ' 分')}
      <div class="small muted">嚴格度：0 最寬鬆、40 是標準、100 最嚴格，決定字形要多像才給高分；筆畫數差太多會扣分（關掉就不扣）。練習格低於及格線的分數會反白顯示；測驗時每個字都要達到「測驗每字及格」才算答對。</div>
      <h3>試寫看看</h3>
      <div class="row"><span>要寫的字</span><input id="tryc" value="右" maxlength="1" style="font:inherit;font-size:28px;width:70px;text-align:center;border:3px solid #000;border-radius:10px">
        <button id="tryclr">清除</button><button id="trygo" class="primary">評分</button></div>
      <div class="row"><div id="trycell"></div><div id="tryres" class="big"></div></div>
      <div class="small muted">可以讓孩子寫幾個字，看看目前設定給的分數是否合理，再調整嚴格度。</div></section>
    <section><h3>觸控筆</h3>${opt('input', ['auto', 'pen', 'any'], v => ({ auto: '自動（偵測到筆後忽略手指）', pen: '只用觸控筆', any: '手指也可以' }[v]))}</section>
    <section><h3>學習夥伴</h3>
      <div class="small muted">孩子可以在主畫面「なかまを かえる」自己換，每 ${PET_LOCK_DAYS} 天一次${S.pet.changed ? `（上次：${S.pet.changed}）` : ''}。這裡由家長換不受限制。</div>
      <div class="pets">${PETS.map(p => `<button data-pet="${p.id}" class="${S.pet.type === p.id ? 'on' : ''}"><div class="pet">${petSVG(p.id, 'normal', 1)}</div><span>${p.name}</span></button>`).join('')}</div>
      <div class="row"><span>名字</span><input id="pname" value="${esc(S.pet.name)}" maxlength="8" style="font:inherit;font-size:22px;border:3px solid #000;border-radius:10px;padding:6px;width:200px"><button id="savename">儲存</button></div></section>
    <section><h3>學習狀況</h3><div>最近 14 天：</div><div class="hist">${log}</div><div>常錯的字：${esc(wrong)}</div></section>
    <section><h3>其他</h3>
      <div class="opts"><button id="regen">重新出今天的題目</button><button id="pin">變更 PIN</button><button id="reset">清除全部資料</button></div></section>
  </div>`;
  $('#back').onclick = () => go('home');
  $('#review').onclick = () => go('review', today());
  // 滑桿
  app.querySelectorAll('.slider').forEach(el => {
    const key = el.dataset.key, inp = el.querySelector('input'), val = el.querySelector('.sl-val');
    const fmt = SLIDER_FMT[key];
    const commit = () => { c[key] = +inp.value; val.textContent = fmt(c[key]); save(); applyScoring(); rescoreTry(); };
    inp.addEventListener('input', () => { val.textContent = fmt(+inp.value); });
    inp.addEventListener('change', commit);
    el.querySelectorAll('[data-sl]').forEach(b => b.onclick = () => {
      inp.value = Math.max(+inp.min, Math.min(+inp.max, +inp.value + (b.dataset.sl === '+' ? 1 : -1) * +inp.step)); commit();
    });
  });
  app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k, v = b.dataset.v;
    c[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) || v.includes('/') ? v : +v;
    save(); applyScoring();
    const y = $('.settings').scrollTop; screenSettings(); $('.settings').scrollTop = y;
  });
  app.querySelectorAll('[data-pet]').forEach(b => b.onclick = () => {
    const old = petInfo(S.pet.type).name;
    S.pet.type = b.dataset.pet;
    if (S.pet.name === old) S.pet.name = petInfo(S.pet.type).name;
    save(); screenSettings();
  });
  // 試寫
  const tpad = Pad();
  let tcell = tpad.make(180, { ch: '右' });
  $('#trycell').appendChild(tcell.el);
  $('#tryclr').onclick = () => { tpad.clear(); $('#tryres').textContent = ''; };
  const rescoreTry = () => { if (tcell.strokes.length) $('#trygo').onclick(); };
  $('#trygo').onclick = () => {
    const ch = ($('#tryc').value || '').trim().slice(0, 1);
    if (!ch) return;
    tcell.ch = ch;
    const it = D.items.find(i => i.t === ch);
    const sc = scoreCell(tcell, it ? it.s[0] : 0);
    tcell.mark(sc, sc >= S.cfg.markPass);
    $('#tryres').textContent = `${sc} 分`;
  };
  $('#savename').onclick = () => { const v = $('#pname').value.trim(); if (v) { S.pet.name = v; save(); toast('OK'); } };
  $('#regen').onclick = () => {
    const dl = openModal('<div>今天的進度會清除並重新出題，確定嗎？</div><div class="row"><button id="y" class="primary">確定</button><button id="n">取消</button></div>');
    dl.querySelector('#n').onclick = closeModal;
    dl.querySelector('#y').onclick = () => { S.day = makeDay(); save(); closeModal(); toast('今天的題目已更新'); };
  };
  $('#pin').onclick = () => {
    let v = '';
    const dl = openModal(`<div style="text-align:center">輸入新的 4 位數 PIN</div><div class="pinview" id="pv"></div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '×'].map(k => `<button data-n="${k}">${k}</button>`).join('')}</div>`);
    dl.classList.add('zh');
    dl.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      const k = b.dataset.n;
      if (k === '×') return closeModal();
      v = k === 'C' ? '' : v + k; dl.querySelector('#pv').textContent = v;
      if (v.length === 4) { c.pin = v; save(); closeModal(); toast('PIN 已變更'); }
    });
  };
  $('#reset').onclick = () => {
    const dl = openModal('<div>所有學習紀錄、寵物、領取紀錄都會刪除，確定嗎？</div><div class="row"><button id="y" class="primary">全部刪除</button><button id="n">取消</button></div>');
    dl.classList.add('zh');
    dl.querySelector('#n').onclick = closeModal;
    dl.querySelector('#y').onclick = () => { S = defaults(); save(); closeModal(); go('setup'); };
  };
}

const SCREENS = { setup: screenSetup, home: screenHome, practice: screenPractice, test: screenTest, testResult: screenTestResult,
                  sentence: screenSentence, reward: screenReward, settings: screenSettings, review: screenReview, petPick: screenPetPick };

/* ---------- 啟動 ---------- */
(async function init() {
  try {
    await Promise.race([
      Promise.all([document.fonts.load('600 40px Klee', '漢あ'), document.fonts.load('400 40px Klee', '漢あ')]),
      new Promise(r => setTimeout(r, 3000)),
    ]);
  } catch (e) {}
  if (!S.pet) go('setup'); else go('home');
  Scorer.warmup();
  // 跨過午夜時自動換日
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPdf(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.day && S.day.date !== today() && screen === 'home') go('home');
  });
})();
