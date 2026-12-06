// 手寫評分：把手寫筆跡與標準字形都「裁切置中 → 縮放 → 細線化(骨架)」，
// 再用距離轉換比較兩邊骨架的吻合度（精確率 / 召回率），最後加上筆畫數修正。
'use strict';
const Scorer = (() => {
  const BIG = 256;     // 原始繪製解析度
  const N = 64;        // 比對解析度
  const BOX = 52;      // 正規化後字的最大邊長
  const R1 = 1.5, R2 = 4.5;  // 容許誤差（像素，N 尺度）：R1 內滿分，R2 外 0 分
  const CAL = { lo: 0.28, hi: 0.70, strokes: true };  // 相似度 → 0~100 分的對應區間（家長設定可調）
  const FONT = '600 210px Klee, "Noto Sans CJK JP", sans-serif';
  const refCache = new Map();

  const canvas = (s) => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
  const big = canvas(BIG), bctx = big.getContext('2d', { willReadFrequently: true });
  const small = canvas(N), sctx = small.getContext('2d', { willReadFrequently: true });

  function bbox(ctx, size) {
    const d = ctx.getImageData(0, 0, size, size).data;
    let x0 = size, y0 = size, x1 = -1, y1 = -1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (d[(y * size + x) * 4 + 3] > 90) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  // 把 big canvas 上的墨跡正規化到 N×N 的二值陣列
  function normalize(srcCanvas, srcSize, srcCtx) {
    const bb = bbox(srcCtx, srcSize);
    if (!bb) return null;
    const sc = BOX / Math.max(bb.w, bb.h);
    const w = bb.w * sc, h = bb.h * sc;
    sctx.clearRect(0, 0, N, N);
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(srcCanvas, bb.x0, bb.y0, bb.w, bb.h, (N - w) / 2, (N - h) / 2, w, h);
    const d = sctx.getImageData(0, 0, N, N).data;
    const m = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) m[i] = d[i * 4 + 3] > 70 ? 1 : 0;
    return { m, aspect: bb.w / bb.h };
  }

  // Zhang-Suen 細線化
  function thin(m) {
    const a = m.slice();
    const idx = (x, y) => y * N + x;
    let changed = true, iter = 0;
    const del = [];
    while (changed && iter++ < 40) {
      changed = false;
      for (let step = 0; step < 2; step++) {
        del.length = 0;
        for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
          if (!a[idx(x, y)]) continue;
          const p2 = a[idx(x, y - 1)], p3 = a[idx(x + 1, y - 1)], p4 = a[idx(x + 1, y)], p5 = a[idx(x + 1, y + 1)],
                p6 = a[idx(x, y + 1)], p7 = a[idx(x - 1, y + 1)], p8 = a[idx(x - 1, y)], p9 = a[idx(x - 1, y - 1)];
          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;
          const seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
          let A = 0; for (let k = 0; k < 8; k++) if (!seq[k] && seq[k + 1]) A++;
          if (A !== 1) continue;
          if (step === 0) { if (p2 * p4 * p6 || p4 * p6 * p8) continue; }
          else { if (p2 * p4 * p8 || p2 * p6 * p8) continue; }
          del.push(idx(x, y));
        }
        if (del.length) { changed = true; for (const i of del) a[i] = 0; }
      }
    }
    return a;
  }

  // 3-4 chamfer 距離轉換（回傳以像素為單位的近似歐氏距離）
  function dist(m) {
    const INF = 1e6, d = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) d[i] = m[i] ? 0 : INF;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 3);
      if (y > 0) { v = Math.min(v, d[i - N] + 3); if (x > 0) v = Math.min(v, d[i - N - 1] + 4); if (x < N - 1) v = Math.min(v, d[i - N + 1] + 4); }
      d[i] = v;
    }
    for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) {
      const i = y * N + x; let v = d[i];
      if (x < N - 1) v = Math.min(v, d[i + 1] + 3);
      if (y < N - 1) { v = Math.min(v, d[i + N] + 3); if (x < N - 1) v = Math.min(v, d[i + N + 1] + 4); if (x > 0) v = Math.min(v, d[i + N - 1] + 4); }
      d[i] = v;
    }
    for (let i = 0; i < N * N; i++) d[i] /= 3;
    return d;
  }

  function credit(dv) { return dv <= R1 ? 1 : dv >= R2 ? 0 : (R2 - dv) / (R2 - R1); }

  // 每個骨架像素的局部方向（0:橫 1:／ 2:豎 3:＼），用 5x5 鄰域的共變異數估計
  function directions(sk) {
    const dir = new Int8Array(N * N).fill(-1);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!sk[y * N + x]) continue;
      let sxx = 0, syy = 0, sxy = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= N || yy >= N || !sk[yy * N + xx]) continue;
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy; n++;
      }
      if (n < 2) { dir[y * N + x] = 4; continue; }  // 孤立點
      let a = 0.5 * Math.atan2(2 * sxy, sxx - syy); // -90..90 度，y 軸向下
      let deg = a * 180 / Math.PI; if (deg < 0) deg += 180;
      dir[y * N + x] = Math.round(deg / 45) % 4;
    }
    return dir;
  }

  function features(sk) {
    const dir = directions(sk);
    const maps = [];
    for (let k = 0; k < 4; k++) {
      const m = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) if (dir[i] === k || dir[i] === 4) m[i] = 1;
      maps.push(dist(m));
    }
    return { sk, dir, all: dist(sk), maps };
  }

  function matchSide(A, B) {
    let n = 0, c = 0;
    for (let i = 0; i < N * N; i++) {
      if (!A.sk[i]) continue;
      n++;
      const k = A.dir[i];
      if (k === 4) { c += credit(B.all[i]); continue; }
      const same = credit(B.maps[k][i]);
      const adj = Math.max(credit(B.maps[(k + 1) % 4][i]), credit(B.maps[(k + 3) % 4][i])) * 0.5;
      c += Math.max(same, adj);
    }
    return n ? c / n : 0;
  }

  function compare(A, B) {
    const P = matchSide(A, B), R = matchSide(B, A);
    return P + R ? 2 * P * R / (P + R) : 0;
  }

  function ref(ch) {
    if (refCache.has(ch)) return refCache.get(ch);
    bctx.clearRect(0, 0, BIG, BIG);
    bctx.fillStyle = '#000'; bctx.font = FONT;
    bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
    bctx.fillText(ch, BIG / 2, BIG / 2 + 8);
    const n = normalize(big, BIG, bctx);
    const r = n ? { f: features(thin(n.m)), aspect: n.aspect } : null;
    refCache.set(ch, r);
    return r;
  }

  // strokes: [[ [x,y], ... ], ...]，座標 0~1（相對於格子）
  function inkFromStrokes(strokes) {
    bctx.clearRect(0, 0, BIG, BIG);
    bctx.strokeStyle = '#000'; bctx.lineWidth = 7; bctx.lineCap = 'round'; bctx.lineJoin = 'round';
    for (const s of strokes) {
      bctx.beginPath();
      if (s.length === 1) { bctx.arc(s[0][0] * BIG, s[0][1] * BIG, 3.5, 0, 7); bctx.fillStyle = '#000'; bctx.fill(); continue; }
      bctx.moveTo(s[0][0] * BIG, s[0][1] * BIG);
      for (let i = 1; i < s.length; i++) bctx.lineTo(s[i][0] * BIG, s[i][1] * BIG);
      bctx.stroke();
    }
    return normalize(big, BIG, bctx);
  }

  function inkFromCanvas(c) {
    bctx.clearRect(0, 0, BIG, BIG);
    bctx.drawImage(c, 0, 0, BIG, BIG);
    return normalize(big, BIG, bctx);
  }

  function similarity(ink, ch, feat) {
    const r = ref(ch);
    if (!ink || !r) return 0;
    let s = compare(feat || features(thin(ink.m)), r.f);
    // 長寬比差太多（例如把「口」寫成扁長）稍微扣分
    const ar = Math.abs(Math.log(ink.aspect / r.aspect));
    if (ar > 0.5) s *= Math.max(0.75, 1 - (ar - 0.5) * 0.4);
    return s;
  }

  function toScore(sim, nStrokes, expected) {
    let sc = (sim - CAL.lo) / (CAL.hi - CAL.lo);
    sc = Math.max(0, Math.min(1, sc));
    if (CAL.strokes && expected > 0 && nStrokes != null) {
      const d = Math.abs(nStrokes - expected);
      const tol = Math.max(1, Math.round(expected * 0.2));
      if (d > tol) sc *= Math.max(0.6, 1 - 0.07 * (d - tol));
    }
    return Math.round(sc * 100);
  }

  // 主要介面：回傳 0~100
  function score(strokes, ch, expectedStrokes) {
    if (!strokes || !strokes.length) return 0;
    const ink = inkFromStrokes(strokes);
    if (!ink) return 0;
    return toScore(similarity(ink, ch), strokes.length, expectedStrokes);
  }

  // ---- 假名辨識：只要「認得出是哪個字」就算過 ----
  const HIRA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
  const KATA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンー';
  const SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ',
                  'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ' };
  // 濁音・半濁音・小字 → 清音（比對時當成同一個字）
  function baseKana(ch) {
    if (SMALL[ch]) return SMALL[ch];
    const d = ch.normalize ? ch.normalize('NFD') : ch;
    return d.length > 1 && (d[1] === '\u3099' || d[1] === '\u309a') ? d[0] : ch;
  }
  function isKanaChar(ch) { return /^[\u3041-\u3096\u30a1-\u30fa\u30fc]$/.test(ch); }
  // 回傳 true（認得出來）/ false（看起來像別的字或空白）
  function recognize(strokes, ch) {
    if (!strokes || !strokes.length) return false;
    const ink = inkFromStrokes(strokes);
    if (!ink) return false;
    const feat = features(thin(ink.m));
    const target = baseKana(ch);
    const set = /[\u30a1-\u30fc]/.test(target) ? KATA : HIRA;
    const mine = similarity(ink, target, feat);
    if (mine < 0.3) return false;
    let better = 0;
    for (const c of set) {
      if (c === target) continue;
      if (similarity(ink, c, feat) > mine + 0.01 && ++better >= 5) return false;
    }
    return true;
  }
  // 閒置時先把假名的標準字形算好，避免第一次評分卡頓
  function warmup() {
    const all = (HIRA + KATA).split('');
    const step = () => { for (let i = 0; i < 8 && all.length; i++) ref(all.pop()); if (all.length) setTimeout(step, 30); };
    setTimeout(step, 500);
  }

  function configure(o) { Object.assign(CAL, o); }
  return { score, similarity, inkFromCanvas, toScore, configure, CAL, ref, recognize, isKanaChar, warmup };
})();
