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
  S.day = makeDay();
  save();
}
const pAvg = (d) => avg(d.pScores);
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
const RV_DAYS = 14;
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
function rvSave() {
  Store.set(rvKey(RV.date), JSON.stringify(RV));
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
function go(name, ...args) { screen = name; closeModal(); SCREENS[name](...args); }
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
      S.pet = { type: chosen, name: nm, full: 80, xp: 0, food: 2, love: 0, pats: 0, last: today() };
      S.day = null; ensureDay(); go('home');
    });
  }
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
        <div class="row"><b class="big">${esc(p.name)}</b><span>Lv.${petLevel()}</span></div>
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
function toolsHTML(extra = '') {
  return `<div class="tools"><button id="undo">もどす</button><button id="clr">けす</button><button id="era">けしゴム</button></div>${extra}`;
}
function bindTools(pad) {
  $('#undo').onclick = () => pad.undo();
  $('#clr').onclick = () => pad.clear();
  $('#era').onclick = (e) => { pad.eraser = !pad.eraser; e.currentTarget.classList.toggle('on', pad.eraser); };
}

/* ---- れんしゅう ---- */
const YS = 0.6;  // 讀音格相對於漢字格的大小
function screenPractice() {
  const d = S.day, idx = d.pScores.length;
  if (idx >= d.practice.length) return go('home');
  const item = ITEM.get(d.practice[idx]);
  const both = S.cfg.mode === 'both' && !isKana(item) && item.y;
  const label = { h: 'ひらがな', t: 'カタカナ', k: 'かんじ', w: 'おくりがな', c: 'ことば' }[item.k];
  const tag = { kun: '<span class="tag">くんよみ</span>', on: '<span class="tag">おんよみ</span>' }[readingTag(item)] || '';
  const strokesTxt = item.s.map((n, i) => n ? `${item.t[i]}：${n}かく` : '').filter(Boolean).join('　');
  app.innerHTML = `
    <div class="bar"><button id="back">◀</button><div class="title">れんしゅう ${idx + 1} / ${d.practice.length} ${tag}</div></div>
    ${companion()}
    <div class="qhead"><div class="word">${esc(item.t)}</div>
      <div><div class="reading">${both ? `よみ：<b class="yomi">${esc(item.y)}</b>　` : ''}<span class="small">${esc(item.r || '')}</span></div>
      <div class="meta">${label}・${item.g}ねん　${esc(strokesTxt)}</div>
      ${both ? '<div class="meta">かんじと よみがなを いっしょに かこう</div>' : ''}</div></div>
    <div class="grid-area"><div class="grid" id="grid"></div></div>
    <div class="bar bottom">${toolsHTML()}<div class="row"><span id="res" class="big"></span><button id="go" class="primary">さいてん</button></div></div>`;
  $('#back').onclick = () => go('home');
  const area = $('.grid-area'), L = item.t.length, reps = S.cfg.reps;
  const Y = both ? item.y.length : 0;
  // 一組的寬度（以漢字格為 1 單位）
  const unitW = L + (both ? 0.25 + Y * YS : 0);
  let best = { s: 0, per: 1 };
  const W = area.clientWidth - 12, H = area.clientHeight - 12;
  for (let per = 1; per <= reps; per++) {
    const lines = Math.ceil(reps / per);
    const sz = Math.min((W - (per - 1) * 14) / (per * unitW), (H - (lines - 1) * 10) / lines, 200);
    if (sz > best.s) best = { s: Math.floor(sz), per };
  }
  const s = best.s, ys = Math.floor(s * YS);
  const pad = Pad(), grid = $('#grid'), info = [];  // info: [cell, 筆畫數]
  let line;
  for (let r = 0; r < reps; r++) {
    if (r % best.per === 0) { line = document.createElement('div'); line.className = 'line'; grid.appendChild(line); }
    const grp = document.createElement('div'); grp.className = 'group pair';
    const kg = document.createElement('div'); kg.className = 'group';
    for (let k = 0; k < L; k++) { const c = pad.make(s, { ch: item.t[k], ghost: r === 0 }); info.push([c, item.s[k]]); kg.appendChild(c.el); }
    grp.appendChild(kg);
    if (both) {
      const yg = document.createElement('div'); yg.className = 'group yomi-group';
      for (let k = 0; k < Y; k++) { const c = pad.make(ys, { ch: item.y[k], ghost: r === 0 }); info.push([c, (item.ys || [])[k] || 0]); yg.appendChild(c.el); }
      grp.appendChild(yg);
    }
    line.appendChild(grp);
  }
  bindTools(pad);
  let scored = null, scores = [];
  $('#go').onclick = () => {
    if (scored === null) {
      scores = info.map(([c, e]) => scoreCell(c, e));
      info.forEach(([c], i) => c.mark(scores[i], scores[i] >= S.cfg.markPass));
      const sc = Math.round(avg(scores));
      $('#res').textContent = `${sc}てん`;
      $('#go').textContent = 'つぎへ ▶';
      pad.lock(true); scored = sc;
      $('#clr').textContent = 'やりなおす';
      $('#clr').onclick = () => { pad.clear(); pad.lock(false); scored = null; $('#res').textContent = ''; $('#go').textContent = 'さいてん'; $('#clr').textContent = 'けす'; bindTools(pad); };
      return;
    }
    d.pScores.push(scored);
    rv().practice.push({ id: item.id, sc: scored, L, Y, cells: info.map(([c], i) => cellRec(c, scores[i])) }); rvSave();
    const st = stat(item.id); st.pn++; st.ps = scored; st.pd = today();
    petXP(scored / 10);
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
    <div class="bar"><button id="back">◀</button><div class="title">テスト ${idx + 1} / ${d.test.length}</div></div>
    ${companion()}
    <div class="prompt"><div class="p">${esc(item.p)}</div><div class="hint">${hint}（${item.t.length}もじ）</div></div>
    <div class="grid-area"><div class="grid" id="grid"></div></div>
    <div class="answer" id="ans"></div>
    <div class="bar bottom">${toolsHTML()}<button id="go" class="primary">こたえあわせ</button></div>`;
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
      scores = pad.cells.map((c, i) => scoreCell(c, strokesOf(item, i)));
      const ok = scores.every(x => x >= S.cfg.testPass);
      pad.cells.forEach((c, i) => c.mark(scores[i], scores[i] >= S.cfg.testPass));
      pad.lock(true);
      $('#ans').innerHTML = ok ? '<b>○</b> せいかい！' : `<b>×</b> こたえ：<b>${esc(item.t)}</b>`;
      $('#go').textContent = 'つぎへ ▶';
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
  app.innerHTML = `<div class="bar"><button id="back">◀</button><div class="title">テストの けっか</div></div>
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
    <div class="bar"><button id="back">◀</button><div class="title">きょうの ぶん</div></div>
    ${companion()}
    <div class="ruby-line">${ruby}</div>
    <div class="small" style="padding:0 14px">うえの ぎょうは なぞって、したの ぎょうは じぶんで かこう</div>
    <div class="grid-area"><div class="grid" id="grid"></div></div>
    <div class="bar bottom">${toolsHTML()}<div class="row"><span id="res" class="big">${d.sScore != null ? 'まえ：' + d.sScore + 'てん' : ''}</span><button id="go" class="primary">さいてん</button></div></div>`;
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
      const scores = scored.map(([c, e]) => { const x = scoreCell(c, e); c.mark(x, x >= S.cfg.markPass); return x; });
      const sc = Math.round(avg(scores));
      const sm = new Map(scored.map(([c], i) => [c, scores[i]]));
      rv().sentence = { id: sen.id, sc, per: best.per, n, cells: pad.cells.map(c => cellRec(c, sm.has(c) ? sm.get(c) : null)) }; rvSave();
      d.sScore = Math.max(d.sScore || 0, sc); petXP(5);
      if (!d.sentDone) { d.sentDone = true; petFood(1); }
      save();
      $('#res').textContent = `${sc}てん`; $('#go').textContent = 'ホームへ'; done = true; pad.lock(true);
      $('#clr').textContent = 'もういちど'; $('#clr').onclick = () => go('sentence');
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
  app.innerHTML = `<div class="bar"><button id="back">◀</button><div class="title">ごほうび</div></div>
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

/* ---- 學習紀錄（家長回顧） ---- */
// 把一組格子畫成一張 canvas。groups: [[cell, ...], ...]，cell = [字, 分數, 筆跡]
function drawStrip(groups, size, maxW) {
  const gap = 10, gw = (g) => g.reduce((a, c) => a + (c.small ? size * 0.65 : size), 0);
  const lines = [];
  let cur = [], w = 0;
  for (const g of groups) {
    const ww = gw(g);
    if (cur.length && w + gap + ww > maxW) { lines.push(cur); cur = []; w = 0; }
    cur.push(g); w += (cur.length > 1 ? gap : 0) + ww;
  }
  if (cur.length) lines.push(cur);
  const W = maxW, H = lines.length * (size + gap);
  const cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  x.lineCap = 'round'; x.lineJoin = 'round';
  let y = 0;
  for (const ln of lines) {
    let px = 0;
    for (const g of ln) {
      for (const c of g) {
        const sz = c.small ? size * 0.65 : size, top = y + (size - sz);
        x.strokeStyle = '#000'; x.lineWidth = 1.5; x.strokeRect(px + 0.5, top + 0.5, sz - 1, sz - 1);
        x.strokeStyle = '#ccc'; x.lineWidth = 1; x.beginPath();
        x.moveTo(px + sz / 2, top + 2); x.lineTo(px + sz / 2, top + sz - 2); x.moveTo(px + 2, top + sz / 2); x.lineTo(px + sz - 2, top + sz / 2); x.stroke();
        if (c.fixed) { x.fillStyle = '#000'; x.font = `400 ${sz * 0.7}px Klee`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.ch, px + sz / 2, top + sz / 2); }
        x.strokeStyle = '#000'; x.lineWidth = Math.max(1.6, sz * 0.045);
        for (const st of decStrokes(c.d)) {
          x.beginPath(); x.moveTo(px + st[0][0] * sz, top + st[0][1] * sz);
          if (st.length === 1) x.lineTo(px + st[0][0] * sz + 0.5, top + st[0][1] * sz + 0.5);
          for (const q of st) x.lineTo(px + q[0] * sz, top + q[1] * sz);
          x.stroke();
        }
        if (c.sc != null) {
          const bad = c.sc < S.cfg.markPass, t = String(c.sc);
          x.font = `600 ${Math.max(10, sz * 0.22)}px sans-serif`; x.textAlign = 'right'; x.textBaseline = 'bottom';
          const tw = x.measureText(t).width + 4, th = Math.max(10, sz * 0.22) + 2;
          x.fillStyle = bad ? '#000' : '#fff'; x.fillRect(px + sz - tw - 1, top + sz - th - 1, tw, th);
          x.fillStyle = bad ? '#fff' : '#000'; x.fillText(t, px + sz - 3, top + sz - 1);
        }
        px += sz;
      }
      px += gap;
    }
    y += size + gap;
  }
  return cv;
}
const toCell = (r, small) => ({ ch: r[0], sc: r[1], d: r[2], small });
let rvFilter = false;
function screenReview(date) {
  date = date || today();
  const data = date === S.day.date ? rv() : rvLoad(date);
  const days = Array.from(new Set([...S.rvDays, S.day.date])).sort().reverse();
  const isToday = date === S.day.date;
  const lg = S.log.find(l => l.date === date);
  let summary = '';
  if (isToday) {
    const d = S.day;
    summary = `今日分數 <b>${dayScore(d)}</b> 分　練習 ${d.pScores.length}/${d.practice.length}（平均 ${Math.round(pAvg(d))}）　測驗 ${d.tRes.filter(Boolean).length}/${d.test.length}　例句 ${d.sScore != null ? d.sScore + ' 分' : '未完成'}${d.claimed ? '　✔ 已領零用錢' : ''}`;
  } else if (lg) summary = `當天分數 <b>${lg.score}</b> 分${lg.done ? '' : '（未全部完成）'}`;
  const W = Math.min(760, window.innerWidth - 40);
  app.innerHTML = `<div class="bar zh"><button id="back">◀</button><div class="title">學習紀錄</div>
      <button id="flt" class="${rvFilter ? 'on' : ''}">只看低分</button></div>
    <div class="settings zh grow" id="rvbody">
      <div class="opts">${days.map(x => `<button data-day="${x}" class="${x === date ? 'on' : ''}">${x.slice(5).replace('-', '/')}</button>`).join('')}</div>
      <div>${summary}</div>
      <div class="small muted">低於練習及格線（${S.cfg.markPass} 分）的格子分數會反白。紀錄保留最近 ${RV_DAYS} 天。</div>
    </div>`;
  $('#back').onclick = () => go('settings');
  $('#flt').onclick = () => { rvFilter = !rvFilter; screenReview(date); };
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => screenReview(b.dataset.day));
  const body = $('#rvbody');
  const add = (html, canvas) => {
    const sec = document.createElement('section'); sec.innerHTML = html;
    if (canvas) sec.appendChild(canvas);
    body.appendChild(sec);
  };
  if (!data || (!data.practice.length && !data.test.length && !data.sentence)) {
    add('<div>這一天還沒有書寫紀錄。</div>'); return;
  }
  const low = (cells) => cells.some(c => c[1] != null && c[1] < S.cfg.markPass);
  // 練習
  const pr = data.practice.map((e, i) => [e, i]).filter(([e]) => !rvFilter || low(e.cells));
  add(`<h3>練習（${data.practice.length} 題${rvFilter ? `，低分 ${pr.length} 題` : ''}）</h3>`);
  for (const [e, i] of pr) {
    const it = ITEM.get(e.id) || { t: '?', r: '' };
    const tg = { kun: '訓', on: '音' }[readingTag(it)] || '';
    const per = e.L + e.Y, groups = [];
    for (let k = 0; k < e.cells.length; k += per)
      groups.push(e.cells.slice(k, k + per).map((r, j) => toCell(r, j >= e.L)));
    add(`<div class="row"><b style="font-size:26px;font-family:Klee">${esc(it.t)}</b><span>${esc(it.y || it.r || '')}</span>${tg ? `<span class="tag">${tg}</span>` : ''}<span style="margin-left:auto">${e.sc} 分</span></div>`,
        drawStrip(groups, e.L > 2 ? 46 : 56, W));
  }
  // 測驗
  const te = data.test.filter(e => !rvFilter || !e.ok);
  add(`<h3>測驗（${data.test.filter(e => e.ok).length} / ${data.test.length} 答對）</h3>`);
  for (const e of te) {
    const it = ITEM.get(e.id) || { t: '?', p: '' };
    add(`<div class="row"><span style="font-size:22px">${e.ok ? '○' : '×'}</span><span>${esc(it.p)}</span>→<b style="font-size:26px;font-family:Klee">${esc(it.t)}</b></div>`,
        drawStrip([e.cells.map(r => toCell(r))], 64, W));
  }
  // 例句
  if (data.sentence && (!rvFilter || low(data.sentence.cells))) {
    const e = data.sentence, sen = SENT.get(e.id);
    const chars = sen ? sen.segs.map(x => x[0]).join('').replace(/ /g, '') : '';
    const groups = [];
    for (let cp = 0; cp < 2; cp++) for (let k = 0; k < e.n; k += e.per)
      groups.push(e.cells.slice(cp * e.n + k, cp * e.n + Math.min(k + e.per, e.n)).map(r => Object.assign(toCell(r), { fixed: PUNCT.has(r[0]) })));
    add(`<h3>例句（${e.sc} 分）</h3><div style="font-family:Klee;font-size:22px">${esc(chars)}</div><div class="small muted">上：描寫　下：自己寫</div>`,
        drawStrip(groups, 44, W));
  }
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
  app.innerHTML = `<div class="bar zh"><button id="back">◀</button><div class="title">家長設定</div></div>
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
                  sentence: screenSentence, reward: screenReward, settings: screenSettings, review: screenReview };

/* ---------- 啟動 ---------- */
(async function init() {
  try {
    await Promise.race([
      Promise.all([document.fonts.load('600 40px Klee', '漢あ'), document.fonts.load('400 40px Klee', '漢あ')]),
      new Promise(r => setTimeout(r, 3000)),
    ]);
  } catch (e) {}
  if (!S.pet) go('setup'); else go('home');
  // 跨過午夜時自動換日
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.day && S.day.date !== today() && screen === 'home') go('home');
  });
})();
