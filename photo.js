/* 照片轉刺繡：分色塊、單色濃淡線條。純函式，瀏覽器與 Node 皆可用；圖片不會離開這台電腦。 */
(function (root) {
'use strict';
const S = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Stitch, NONE = 255;
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, LUT = Float64Array.from({ length: 256 }, (_, i) => lin(i));
function lab(r, g, b) { r = LUT[r]; g = LUT[g]; b = LUT[b]; const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
/** Kuwahara：抹平雜訊與紋理但保留邊界，讓照片變成可繡的大色面 */
function flatten(d, W, H, r) {
  const o = new Uint8ClampedArray(d);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let bv = Infinity, br = 0, bg = 0, bb = 0;
    for (let q = 0; q < 4; q++) {
      const x0 = Math.max(0, q & 1 ? x : x - r), x1 = Math.min(W - 1, q & 1 ? x + r : x), y0 = Math.max(0, q & 2 ? y : y - r), y1 = Math.min(H - 1, q & 2 ? y + r : y); let n = 0, R = 0, G = 0, B = 0, l = 0, l2 = 0;
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const p = (j * W + i) * 4; if (d[p + 3] < 128) continue; const a = d[p], b = d[p + 1], c = d[p + 2], L = .3 * a + .59 * b + .11 * c; n++; R += a; G += b; B += c; l += L; l2 += L * L; }
      if (!n) continue; const v = l2 / n - (l / n) ** 2; if (v < bv) { bv = v; br = R / n; bg = G / n; bb = B / n; }
    }
    if (bv < Infinity) { const p = (y * W + x) * 4; o[p] = br; o[p + 1] = bg; o[p + 2] = bb; }
  }
  return o;
}
function kmeans(P, k) {
  let seed = 7, best = null; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  for (let t = 0; t < 3; t++) {
    let C = [P[Math.floor(rnd() * P.length)]]; const D = P.map(p => d2(p, C[0]));
    while (C.length < k) { let s = D.reduce((a, b) => a + b, 0); if (s < 1) break; s *= rnd(); let i = 0; while (i < P.length - 1 && (s -= D[i]) > 0) i++; C.push(P[i]); P.forEach((p, j) => { D[j] = Math.min(D[j], d2(p, P[i])); }); }
    let err = 0; for (let it = 0; it < 14; it++) { const A = C.map(() => [0, 0, 0, 0]); err = 0; for (const p of P) { let b = 0, m = Infinity; C.forEach((c, i) => { const e = d2(p, c); if (e < m) { m = e; b = i; } }); err += m; const a = A[b]; a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; a[3]++; } C = C.map((c, i) => A[i][3] ? [A[i][0] / A[i][3], A[i][1] / A[i][3], A[i][2] / A[i][3]] : c); }
    if (!best || err < best.err) best = { C, err };
  }
  const o = []; for (const c of best.C) if (!o.some(q => d2(q, c) < 36)) o.push(c); return o; // 太接近的顏色合併，省得換線
}
function components(L, W, H) {
  const id = new Int32Array(W * H).fill(-1), list = [], st = [];
  for (let s = 0; s < L.length; s++) { if (id[s] >= 0) continue; const c = { label: L[s], px: [], edge: false }, n = list.length; id[s] = n; st.push(s);
    while (st.length) { const p = st.pop(), x = p % W, y = (p - x) / W; c.px.push(p); if (!x || !y || x === W - 1 || y === H - 1) c.edge = true; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && id[q] < 0 && L[q] === L[s]) { id[q] = n; st.push(q); } }
    list.push(c); }
  return list;
}
const INK = 254;
/** 太小的碎塊併入相鄰最多的顏色 */
function absorb(L, W, H, minPx) {
  const N = W * H;
  for (let t = 0; t < 3; t++) { // 太小的碎塊併入相鄰最多的顏色
    let hit = false; for (const c of components(L, W, H).filter(c => c.label !== NONE && c.label !== INK && c.px.length < minPx).sort((a, b) => a.px.length - b.px.length)) { const n = new Map(); for (const p of c.px) { const x = p % W; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < N && L[q] !== c.label) n.set(L[q], (n.get(L[q]) || 0) + 1); } let b = c.label, m = 0; for (const [k, v] of n) { const w = k === NONE ? v / 4 : v; if (w > m) { m = w; b = k; } } if (b !== c.label) { hit = true; for (const p of c.px) L[p] = b; } } if (!hit) break; }
}
/** 去除與圖片邊緣相連的背景色 */
function dropBg(L, W, H) {
  const N = W * H;
  const n = new Map(); for (let i = 0; i < N; i++) { const x = i % W; if ((!x || x === W - 1 || i < W || i >= N - W) && L[i] !== NONE && L[i] !== INK) n.set(L[i], (n.get(L[i]) || 0) + 1); } const bg = [...n].sort((a, b) => b[1] - a[1])[0]; if (bg) for (const c of components(L, W, H)) if (c.label === bg[0] && c.edge) for (const p of c.px) L[p] = NONE;
}
/** 標籤圖 → 各色輪廓，由大到小 */
function regions(L, W, H, d, count) {
  const N = W * H;
  const out = [];
  Array.from({ length: count }, (_, k) => {
    const A = new Uint8Array(N); let area = 0, r = 0, g = 0, b = 0;
    for (let i = 0; i < N; i++) if (L[i] === k) { area++; r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; } if (!area) return;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (L[Math.min(H - 1, Math.max(0, y + j)) * W + Math.min(W - 1, Math.max(0, x + i))] === k) s += (i ? 1 : 2) * (j ? 1 : 2); A[y * W + x] = s * 255 / 16; }
    const parts = S.parts(S.trace(A, W, H, .45).filter(p => p.length > 2).map(p => ({ closed: true, pts: p.map(q => [q[0] + .5, q[1] + .5]) }))); if (!parts.length) return;
    out.push({ k, area, color: '#' + [r, g, b].map(v => Math.round(v / area).toString(16).padStart(2, '0')).join(''), rings: parts.flat(), groups: parts.map(p => p.length) });
  });
  return out.sort((a, b) => b.area - a.area);
}
/** 相近色的碎塊併入鄰居：顏色越接近，允許併掉的面積越大 */
function tidy(L, W, H, C, minPx) {
  const N = W * H, de = (a, b) => Math.hypot(C[a][0] - C[b][0], C[a][1] - C[b][1], C[a][2] - C[b][2]);
  for (let t = 0; t < 3; t++) {
    let hit = false; for (const c of components(L, W, H).filter(c => c.label < INK && c.px.length < minPx * 16).sort((a, b) => a.px.length - b.px.length)) {
      const n = new Map(); for (const p of c.px) { const x = p % W; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < N && L[q] !== c.label && L[q] < INK) n.set(L[q], (n.get(L[q]) || 0) + 1); }
      let b = -1, m = 0; for (const [k, v] of n) { const w = v / (4 + de(k, c.label)); if (w > m) { m = w; b = k; } } if (b < 0) continue; const lim = minPx * Math.max(1, Math.min(16, (25 / Math.max(1, de(b, c.label))) ** 2)); if (c.px.length < lim) { hit = true; for (const p of c.px) L[p] = b; }
    } if (!hit) break;
  }
}
/** 讓色塊邊界平順：每個像素改成附近占比最高的顏色 */
function smoothLabels(L, W, H, r) {
  if (r < 1) return; const N = W * H, B = new Float32Array(N).fill(-1), O = new Uint8Array(N); for (const k of new Set(L)) { let A = Float32Array.from(L, v => v === k ? 1 : 0); A = boxBlur(boxBlur(A, W, H, r), W, H, r); for (let i = 0; i < N; i++) if (A[i] > B[i] + 1e-4) { B[i] = A[i]; O[i] = k; } } L.set(O);
}
/** 與圖片邊緣相連的主要底色獨立成一個標籤，之後放在自己的圖層；沒有明顯背景時回傳 -1 */
function splitBg(L, W, H, label) {
  const n = new Map(); let t = 0; for (let i = 0; i < L.length; i++) { const x = i % W; if (x && x < W - 1 && i >= W && i < L.length - W) continue; t++; if (L[i] < INK) n.set(L[i], (n.get(L[i]) || 0) + 1); } const b = [...n].sort((p, q) => q[1] - p[1])[0]; if (!b || b[1] < t * .35) return -1;
  for (const c of components(L, W, H)) if (c.label === b[0] && c.edge) for (const p of c.px) L[p] = label; return b[0];
}
function outlineOf(M, W, H, r) { let A = Float32Array.from(M, v => v ? 255 : 0); A = boxBlur(boxBlur(A, W, H, r), W, H, r); return S.parts(S.trace(A, W, H, .2).filter(p => p.length > 2).map(p => ({ closed: true, pts: p.map(q => [q[0] + .5, q[1] + .5]) }))); }
/** 標籤圖 → 由下往上疊的完整色塊：下層在上層底下鋪滿（小於 holeMm2 的洞）並多延伸一點，不會露縫也不必繞路 */
function plates(L, W, H, ppm, colors, bg, top, holeMm2, hollow, seq) {
  const N = W * H, area = new Map(); for (const v of L) if (v < INK) area.set(v, (area.get(v) || 0) + 1); const order = seq ? seq.filter(k => area.has(k)) : [...area.keys()].sort((a, b) => (b === bg) - (a === bg) || area.get(b) - area.get(a)), rank = new Uint8Array(256); order.forEach((k, i) => { rank[k] = i + 1; }); const out = [];
  for (const k of order) {
    const M = Uint8Array.from(L, (v, i) => v === k && !(hollow && hollow[i]) ? 1 : 0), ok = i => !(hollow && hollow[i]) && (L[i] < INK ? rank[L[i]] > rank[k] : !!(top && top[i])) /* 上層只到線的正中間，由下層往上層底下延伸，線的另一邊才不會露出顏色 */, t = edt(M, W, H), O = Uint8Array.from(M, (v, i) => v || t[i] <= .35 * ppm && ok(i) ? 1 : 0);
    for (const c of components(O, W, H)) if (!c.label && !c.edge && c.px.length <= holeMm2 * ppm * ppm) for (const p of c.px) if (ok(p)) O[p] = 1;
    for (const c of components(O, W, H)) if (c.px.length < .3 * ppm * ppm) for (const p of c.px) if (c.label || ok(p)) O[p] = 1 - c.label;
    const G = outlineOf(O, W, H, Math.max(1, Math.round(.08 * ppm))); if (G.length) out.push({ k, bg: k === bg, area: area.get(k), color: colors[k], rings: G.flat(), groups: G.map(g => g.length) });
  }
  return out;
}
/** opt:{colors, radius, minPx, removeBg, mask, ppm}；回傳依面積由大到小的 [{color, rings, groups}]，座標為像素 */
function segment(data, W, H, opt) {
  const N = W * H, d = opt.radius ? flatten(data, W, H, opt.radius) : data, on = i => d[i * 4 + 3] >= 128 && (!opt.mask || opt.mask[i]), smp = [], step = Math.max(1, Math.floor(N / 16000));
  for (let i = 0; i < N; i += step) if (on(i)) smp.push(lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])); if (smp.length < 20) throw new Error('可轉換的範圍太小');
  const C = kmeans(smp, opt.colors); let L = new Uint8Array(N).fill(NONE);
  for (let i = 0; i < N; i++) if (on(i)) { const p = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); let m = Infinity; C.forEach((c, j) => { const e = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (e < m) { m = e; L[i] = j; } }); }
  const mr = opt.maj || 2; for (let t = 0; t < 2; t++) { const M = new Uint8Array(L), n = new Uint16Array(256); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (L[i] === NONE) continue; let b = L[i], bn = 0; const u = []; for (let j = Math.max(0, y - mr); j <= Math.min(H - 1, y + mr); j++) for (let k = Math.max(0, x - mr); k <= Math.min(W - 1, x + mr); k++) { const q = L[j * W + k]; if (q !== NONE) { if (!n[q]++) u.push(q); } } for (const q of u) { if (n[q] > bn) { bn = n[q]; b = q; } n[q] = 0; } M[i] = b; } L = M; }
  absorb(L, W, H, opt.minPx); if (!opt.ppm) { if (opt.removeBg) dropBg(L, W, H); return regions(L, W, H, d, C.length); }
  tidy(L, W, H, C, opt.minPx); smoothLabels(L, W, H, Math.round(.3 * opt.ppm)); absorb(L, W, H, opt.minPx); if (opt.removeBg) dropBg(L, W, H);
  const s = C.map(() => [0, 0, 0, 0]); for (let i = 0; i < N; i++) if (L[i] < INK) { const q = s[L[i]]; q[0]++; for (let k = 0; k < 3; k++) q[k + 1] += d[i * 4 + k]; } const colors = s.map(q => '#' + [1, 2, 3].map(k => Math.round(q[k] / (q[0] || 1)).toString(16).padStart(2, '0')).join('')), bg = opt.removeBg ? -1 : splitBg(L, W, H, C.length); if (bg >= 0) colors.push(colors[bg]);
  return plates(L, W, H, opt.ppm, colors, bg >= 0 ? C.length : -1, null, 90);
}
/* ---------- 前後層次：誰擋住誰 ---------- */
/** 每個像素屬於哪一塊。同色但被輪廓線隔開的算不同塊（白色名牌不會和白色背景黏在一起）；seed 是還沒延伸到線下時的分塊 */
function pieces(L, W, H, seed) {
  const N = W * H, Q = new Int32Array(N).fill(-1), K = []; let q = [];
  for (const s of seed) { const id = K.length; let n = 0; for (const p of s.px) if (L[p] === s.label) { Q[p] = id; q.push(p); n++; } if (n) K.push(s.label); }
  const flood = () => { while (q.length) { const nx = []; for (const i of q) { const x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && Q[j] < 0 && L[j] === L[i]) { Q[j] = Q[i]; nx.push(j); } } q = nx; } };
  flood(); for (let i = 0; i < N; i++) if (L[i] < INK && Q[i] < 0) { Q[i] = K.length; K.push(L[i]); q = [i]; flood(); } return { Q, K };
}
/** 背景：與圖片邊緣相連的主要底色，加上緊貼著它（中間沒有輪廓線）又占住圖片角落的顏色 */
function backdrop(P, W, H, soft) {
  const N = W * H, n = P.K.length, E = new Float64Array(n), cor = new Uint8Array(n), out = new Set(); let t = 0; for (let i = 0; i < N; i++) { const x = i % W; if (x && x < W - 1 && i >= W && i < N - W) continue; t++; if (P.Q[i] >= 0) E[P.Q[i]]++; } for (const i of [0, W - 1, N - W, N - 1]) if (P.Q[i] >= 0) cor[P.Q[i]] = 1;
  const sum = f => { const m = new Map(); for (let p = 0; p < n; p++) if (E[p] && f(p)) m.set(P.K[p], (m.get(P.K[p]) || 0) + E[p]); return m; }, best = [...sum(p => cor[p])].sort((a, b) => b[1] - a[1])[0] || [...sum(() => true)].sort((a, b) => b[1] - a[1])[0]; if (!cor.some(Boolean) && E.reduce((a, b) => a + b, 0) < t * .85) return out; /* 已經去背、只剩主角的圖：碰到邊的是主角自己 */ if (!best || sum(() => true).get(best[0]) < t * .35) return out;
  for (let p = 0; p < n; p++) if (P.K[p] === best[0] && E[p]) out.add(p); const area = new Float64Array(n); for (const p of P.Q) if (p >= 0) area[p]++; const open = p => Math.max(0, ...[...out].map(b => soft.get(p < b ? p + '_' + b : b + '_' + p) || 0)) / Math.sqrt(area[p]);
  for (let p = 0; p < n; p++) if (cor[p] && !out.has(p) && open(p) > .2) out.add(p); const ks = new Set([...out].map(p => P.K[p])); for (let p = 0; p < n; p++) if (E[p] && !out.has(p) && ks.has(P.K[p]) && open(p) > .5) out.add(p); /* 被背景的線切開的另一片天空 */ return out;
}
/**
 * 決定由後往前的順序。交界往外凸的那一塊在前面（臉的圓弧壓住鬃毛、名牌的圓角壓住身體），完全被包住的也在前面。
 * hint：線條的 T 形交會（被截斷的線在後面），'後_前' → 次數。
 * 回傳 [[塊, 塊…], …]：每一步一種線色，在前後正確的條件下換線次數最少。
 */
function stack(P, W, H, ppm, back, hint, off) {
  const f = Math.max(1, Math.round(ppm * .2)), w = Math.ceil(W / f), h = Math.ceil(H / f), G = new Int32Array(w * h), n = P.K.length, A = new Float64Array(n); for (const p of P.Q) if (p >= 0) A[p]++; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) G[y * w + x] = P.Q[Math.min(H - 1, y * f + (f >> 1)) * W + Math.min(W - 1, x * f + (f >> 1))];
  const all = [...Array(n).keys()].filter(p => A[p] && !back.has(p)).sort((a, b) => A[b] - A[a]), T = new Map(), nb = new Map(all.map(p => [p, new Set()]));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; for (const j of [x < w - 1 ? i + 1 : -1, y < h - 1 ? i + w : -1]) { if (j < 0) continue; let a = G[i], b = G[j]; if (a === b || a < 0 || b < 0) continue; if (nb.has(a)) nb.get(a).add(b); if (nb.has(b)) nb.get(b).add(a); if (!nb.has(a) || !nb.has(b) || P.K[a] === P.K[b]) continue; if (a > b) [a, b] = [b, a]; const k = a + '_' + b, t = T.get(k) || [a, b, []]; t[2].push([x + (j === i + 1 ? .5 : 0), y + (j === i + 1 ? 0 : .5)]); T.set(k, t); } }
  const edge = p => { for (let x = 0; x < w; x++) if (G[x] === p || G[(h - 1) * w + x] === p) return true; for (let y = 0; y < h; y++) if (G[y * w] === p || G[y * w + w - 1] === p) return true; return false; }, open = new Set(all.filter(edge)), memo = new Map(); if (off) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (off(Math.min(H - 1, y * f + (f >> 1)) * W + Math.min(W - 1, x * f + (f >> 1)))) for (let b = -3; b < 4; b++) for (let a = -3; a < 4; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && G[Y * w + X] >= 0) open.add(G[Y * w + X]); } }
  // a 和緊鄰它的幾塊（眼白＋瞳孔）整群被 b 包住，也算在 b 裡面
  const inside = (a, b) => { const key = a + '_' + b; if (memo.has(key)) return memo.get(key); const st = [a], seen = new Set(st); let ok = true, sum = 0; while (st.length && ok) { const p = st.pop(); if (!nb.has(p) || open.has(p)) { ok = false; break; } sum += A[p]; for (const q of nb.get(p)) if (q !== b && !seen.has(q)) { seen.add(q); st.push(q); } } ok = ok && sum < A[b]; memo.set(key, ok); return ok; };
  // 交界上任兩點的中點落在誰裡面，交界就是往外凸向另一邊，那一塊在前面
  const vote = new Map(), kk = (a, b) => P.K[a] + '_' + P.K[b], pairs = [...T.values()].map(([a, b, R]) => { const c = R.length, st = Math.max(1, Math.floor(c / 90)); let na = 0, nb2 = 0; for (let i = 0; i < c; i += st) for (let j = i + st; j < c; j += st) { const v = G[Math.round((R[i][1] + R[j][1]) / 2) * w + Math.round((R[i][0] + R[j][0]) / 2)]; if (v === a) na++; else if (v === b) nb2++; } const m = (na - nb2) / (na + nb2 || 1); let [lo, hi] = m > 0 ? [b, a] : [a, b], v = Math.abs(m) * Math.sqrt(c); if (inside(a, b)) [lo, hi, v] = [b, a, 99]; else if (inside(b, a)) [lo, hi, v] = [a, b, 99]; else if (Math.abs(m) < .12 || c < 6) { [lo, hi] = A[a] > A[b] ? [a, b] : [b, a]; v = .001; } else vote.set(kk(lo, hi), (vote.get(kk(lo, hi)) || 0) + v); if (hint && v < 99) { const h = 3 * ((hint.get(lo + '_' + hi) || 0) - (hint.get(hi + '_' + lo) || 0)), z = (v > .01 ? v : 0) + h; if (h) { if (z < 0) [lo, hi] = [hi, lo]; v = Math.max(.02, Math.abs(z)); } } return { lo, hi, v }; }).map(e => { if (e.v > .01) return e; const x = vote.get(kk(e.lo, e.hi)) || 0, y = vote.get(kk(e.hi, e.lo)) || 0; /* 看不出來時，跟著同樣兩色的其他交界（六片鬃毛都在臉後面） */ return y > x ? { lo: e.hi, hi: e.lo, v: .06 } : x ? { ...e, v: .06 } : e; }).sort((a, b) => b.v - a.v), colors = new Set(all.map(p => P.K[p])).size;
  let seq = null; for (let min = 0; !seq || seq.length > colors + 4 && min < 2; min = min ? min * 2 : .05) { // 換線太多時，先放掉看不太出來的前後關係
    const up = new Map(all.map(p => [p, []])), need = new Map(all.map(p => [p, []])), reach = (a, b) => { const S1 = [a], seen = new Set(S1); while (S1.length) { const p = S1.pop(); if (p === b) return true; for (const q of up.get(p)) if (!seen.has(q)) { seen.add(q); S1.push(q); } } return false; };
    for (const { lo, hi, v } of pairs) if (v >= min && !reach(hi, lo)) { up.get(lo).push(hi); need.get(hi).push(lo); }
    const take = (done, c) => { const D = new Set(done), got = []; for (let hit = true; hit;) { hit = false; for (const p of all) if (P.K[p] === c && !D.has(p) && need.get(p).every(q => D.has(q))) { D.add(p); got.push(p); hit = true; } } return [D, got]; }, cs = [...new Set(all.map(p => P.K[p]))];
    let F = [[new Set(), []]], ans = null; const seen = new Set(); while (F.length && !ans) { const nx = []; for (const [D, L2] of F) { for (const c of cs) { const [E, got] = take(D, c); if (!got.length) continue; const S2 = [...L2, got]; if (E.size === all.length) { ans = S2; break; } const key = [...E].sort((a, b) => a - b).join(); if (seen.has(key)) continue; seen.add(key); nx.push([E, S2]); } if (ans) break; } F = nx.sort((a, b) => b[0].size - a[0].size).slice(0, 400); } seq = ans || []; if (!all.length) break;
  }
  return seq;
}
/* ---------- 插畫：色塊 + 輪廓線 ---------- */
/** 到最近 src 像素的距離（像素），Felzenszwalb 精確歐氏距離 */
function edt(src, W, H) {
  const INF = 1e12, D = new Float64Array(W * H), n = Math.max(W, H), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < D.length; i++) D[i] = src[i] ? 0 : INF;
  const pass = (o, st, m) => { for (let q = 0; q < m; q++) f[q] = D[o + q * st]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; D[o + q * st] = (q - v[k]) ** 2 + f[v[k]]; } };
  for (let x = 0; x < W; x++) pass(x, W, H); for (let y = 0; y < H; y++) pass(y * W, 1, W); for (let i = 0; i < D.length; i++) D[i] = Math.sqrt(D[i]); return D;
}
function boxBlur(A, W, H, r) { // 可分離的均值模糊
  if (r < 1) return A; let I = Float32Array.from(A); for (const [n, m, a, b] of [[H, W, W, 1], [W, H, 1, W]]) { const O = new Float32Array(I.length); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = 0; j < Math.min(r, m); j++) { s += I[i * a + j * b]; c++; } for (let j = 0; j < m; j++) { if (j + r < m) { s += I[i * a + (j + r) * b]; c++; } if (j - r - 1 >= 0) { s -= I[i * a + (j - r - 1) * b]; c--; } O[i * a + j * b] = s / c; } } I = O; } return I;
}
function maxFilter(A, W, H, r) { let I = A; for (const [n, m, a, b] of [[H, W, W, 1], [W, H, 1, W]]) { const O = new Float32Array(I.length), q = new Int32Array(m); for (let i = 0; i < n; i++) { let h = 0, t = 0; for (let j = 0; j < m + r; j++) { if (j < m) { const v = I[i * a + j * b]; while (t > h && I[i * a + q[t - 1] * b] <= v) t--; q[t++] = j; } if (j >= r) { while (q[h] < j - 2 * r) h++; O[i * a + (j - r) * b] = I[i * a + q[h] * b]; } } } I = O; } return I; }
/** 細化成一像素寬的骨架（8 連通） */
function skeleton(M, W, H) {
  const A = new Uint8Array(M), nb = [-W, 1 - W, 1, W + 1, W, W - 1, -1, -W - 1]; for (let x = 0; x < W; x++) A[x] = A[(H - 1) * W + x] = 0; for (let y = 0; y < H; y++) A[y * W] = A[y * W + W - 1] = 0;
  let L = []; for (let i = 0; i < A.length; i++) if (A[i]) L.push(i);
  for (let hit = true; hit;) { hit = false; for (let t = 0; t < 2; t++) { const del = []; for (const i of L) { let b = 0, a = 0; for (let k = 0; k < 8; k++) { const v = A[i + nb[k]]; b += v; if (!v && A[i + nb[(k + 1) % 8]]) a++; } if (b < 2 || b > 6 || a !== 1) continue; const n = A[i - W], e = A[i + 1], s = A[i + W], w = A[i - 1]; if (t ? !(n && e && w) && !(n && s && w) : !(n && e && s) && !(e && s && w)) del.push(i); } for (const i of del) A[i] = 0; if (del.length) { hit = true; L = L.filter(i => A[i]); } } }
  for (const i of L) { let b = 0, y = 0; for (let k = 0; k < 8; k++) b += A[i + nb[k]]; for (let k = 0; k < 8; k += 2) { const p = 1 - A[i + nb[k]], q = 1 - A[i + nb[k + 1]], r = 1 - A[i + nb[(k + 2) % 8]]; y += p - p * q * r; } if (b > 1 && y === 1) A[i] = 0; } // 去掉階梯轉角
  return { A, nb, L: L.filter(i => A[i]) };
}
/** 骨架 → 連續的筆畫 [{pts:[x,y,r], closed, free:[頭,尾]}]，在交叉處接成最順的線並剪掉毛刺 */
function strokesOf(ink, D, W, H, ppm, slim) {
  const { A, nb, L } = skeleton(ink, W, H), deg = i => { let b = 0; for (const n of nb) b += A[i + n]; return b; }, J = new Int32Array(W * H).fill(-1), nodes = [], rad = i => Math.max(.5, D[i] - .5), P = i => [i % W + .5, Math.floor(i / W) + .5, rad(i)];
  const isJ = new Uint8Array(W * H); for (const i of L) if (deg(i) > 2) isJ[i] = 1;
  for (const i of L) if (isJ[i] && J[i] < 0) { const st = [i], px = []; J[i] = nodes.length; while (st.length) { const p = st.pop(); px.push(p); for (const n of nb) if (isJ[p + n] && J[p + n] < 0) { J[p + n] = nodes.length; st.push(p + n); } } const c = px.map(P), m = k => c.reduce((s, q) => s + q[k], 0) / c.length; nodes.push([m(0), m(1), Math.max(...c.map(q => q[2]))]); }
  const seen = new Uint8Array(W * H); let C = []; const free = i => { const o = []; for (const n of nb) if (A[i + n] && !isJ[i + n]) o.push(i + n); return o; }, at = (i, no) => { for (const n of nb) if (J[i + n] >= 0 && J[i + n] !== no) return J[i + n]; return -1; };
  const walk = (s, loop) => { const px = [s]; seen[s] = 1; let p = s; for (;;) { const q = free(p).find(k => !seen[k]); if (q === undefined) break; seen[q] = 1; px.push(q); p = q; } const a = loop ? -1 : at(s), b = loop ? -1 : px.length > 1 ? at(p) : a < 0 ? -1 : at(p, a) >= 0 || px.length < 5 ? at(p, a) : at(p); /* 繞一圈回到同一個交叉點的小圈（例如「タ」）也要留 */ C.push({ pts: px.map(P), a, b, closed: loop && px.length > 6 }); };
  for (const i of L) if (!isJ[i] && !seen[i] && free(i).length < 2) walk(i, false); for (const i of L) if (!isJ[i] && !seen[i]) walk(i, true);
  for (let t = 0; t < 2; t++) C = C.filter(c => { const e = c.a >= 0 ? c.b < 0 ? c.a : -1 : c.b; return c.closed || e < 0 || c.pts.length + (c.a < 0 ? c.pts[0] : c.pts[c.pts.length - 1])[2] > nodes[e][2] * (slim && slim[Math.floor(c.pts[0][1]) * W + Math.floor(c.pts[0][0])] ? 1.15 : 1.5) + .1 * ppm; }); // 毛刺
  nodes.forEach((n, k) => {
    for (;;) {
      const E = []; for (const c of C) { if (c.closed) continue; const v = f => { const q = c.pts[Math.min(c.pts.length - 1, Math.round(.7 * ppm))], z = c.pts[Math.max(0, c.pts.length - 1 - Math.round(.7 * ppm))], p = f ? q : z, l = Math.hypot(p[0] - n[0], p[1] - n[1]) || 1; return [(p[0] - n[0]) / l, (p[1] - n[1]) / l]; }; if (c.a === k) E.push({ c, head: true, v: v(true) }); if (c.b === k) E.push({ c, head: false, v: v(false) }); }
      if (E.length < 2) break; let b = null, m = E.length === 2 ? 1.1 : -.5; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const d = E[i].v[0] * E[j].v[0] + E[i].v[1] * E[j].v[1]; if (d < m) { m = d; b = [E[i], E[j]]; } } if (!b) break;
      const [p, q] = b; if (p.c === q.c) { p.c.pts.push([...n, 1]); p.c.closed = true; p.c.a = p.c.b = -1; continue; }
      const X = p.head ? p.c.pts.slice().reverse() : p.c.pts, Y = q.head ? q.c.pts : q.c.pts.slice().reverse(); C = C.filter(c => c !== p.c && c !== q.c); C.push({ pts: [...X, [...n, 1] /* 1＝交會點 */, ...Y], a: p.head ? p.c.b : p.c.a, b: q.head ? q.c.b : q.c.a, closed: false });
    }
  });
  return C.map(c => ({ closed: c.closed, free: [c.a < 0, c.b < 0], pts: [...(c.a >= 0 ? [nodes[c.a].slice()] : []), ...c.pts, ...(c.b >= 0 ? [nodes[c.b].slice()] : [])] }));
}
/** 筆畫 → 兩條邊線；座標仍為像素 */
function rails(c, ppm, minR) {
  const Q = flow(c, ppm), n = Q.length, N = Q.map((p, i) => { const a = c.closed ? Q[(i - 2 + n - 1) % (n - 1)] : Q[Math.max(0, i - 2)], b = c.closed ? Q[(i + 2) % (n - 1)] : Q[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), A = [], B = [], add = (p, v, r) => { A.push([p[0] + v[0] * r, p[1] + v[1] * r]); B.push([p[0] - v[0] * r, p[1] - v[1] * r]); }, wide = p => Math.max(minR, p[2] - .2 * ppm);
  // 真正的線尾收成圓頭；接在別的線上的那一端維持原樣
  const cap = (p, v, side) => { const r = wide(p), e = p[2] * .75; for (const t of side < 0 ? [1, .8, .45] : [.45, .8, 1]) add([p[0] + v[1] * e * t * side, p[1] - v[0] * e * t * side], v, r * Math.max(.3, Math.sqrt(1 - t * t * .92))); };
  if (!c.closed && c.free[0]) cap(Q[0], N[0], -1); Q.forEach((p, i) => add(p, N[i], wide(p))); if (!c.closed && c.free[1]) cap(Q[n - 1], N[n - 1], 1); return [A, B];
}
/** 讓筆畫流暢：先去掉交會處被拉歪的一小段，再依尖角分段、各段分別抹平；尖角留著，弧線不會縮水。回傳每 0.25 mm 一點的 [x, y, 半徑] */
function flow(c, ppm) {
  let P = c.pts.map(p => p.slice()); const step = .25 * ppm, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const even = (P, m) => { const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + d(P[i], P[i - 1])); const T = cum[cum.length - 1], O = []; let j = 0; for (let i = 0; i <= m; i++) { const t = T * i / m; while (j < P.length - 2 && cum[j + 1] < t) j++; const u = (t - cum[j]) / (cum[j + 1] - cum[j] || 1), a = P[j], b = P[j + 1] || a; O.push([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * u)); } return O; }, size = P => P.reduce((s, p, i) => i ? s + d(p, P[i - 1]) : 0, 0);
  for (let i = P.length - 2; i > 0; i--) if (P[i][3]) { // 順順穿過交會點的線：前後直接接起來
    const r = P[i][2] * 1.1; let a = i, b = i; while (a > 0 && d(P[a], P[i]) < r) a--; while (b < P.length - 1 && d(P[b], P[i]) < r) b++; const g = Math.round(.8 * ppm), u = P[Math.max(0, a - g)], v = P[Math.min(P.length - 1, b + g)], x = Math.atan2(P[a][1] - u[1], P[a][0] - u[0]), y = Math.atan2(v[1] - P[b][1], v[0] - P[b][0]); if (a < 2 || b > P.length - 3) continue; if (Math.abs(Math.atan2(Math.sin(y - x), Math.cos(y - x))) < .8) { P.splice(a + 1, b - a - 1); i = Math.min(i, a + 1); }
  }
  if (c.closed) P.push(P[0].slice()); const fine = Math.max(4, Math.round(size(P) / (.08 * ppm))); P = even(P, fine); const h = size(P) / fine, n = P.length - 1, wrap = i => c.closed ? (i % n + n) % n : i;
  // 尖角：前後各 0.7 mm 的方向差超過 55 度，而且集中在一小段
  const g = Math.max(2, Math.round(.7 * ppm / h)), near = Math.max(1, Math.round(.22 * ppm / h)), dir = (a, b) => Math.atan2(P[wrap(b)][1] - P[wrap(a)][1], P[wrap(b)][0] - P[wrap(a)][0]), diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), turn = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) if (c.closed ? n > g * 4 : i >= g && i <= n - g) { const t = diff(dir(i - g, i - near), dir(i + near, i + g)); const q = Math.max(near + 1, g >> 1), z = diff(dir(i - q, i - (near >> 1)), dir(i + (near >> 1), i + q)); turn[i] = t > .96 && z > t * .72 ? t : 0; /* 小圓弧是慢慢轉，近看轉得少，不算尖角 */ }
  const K = []; for (let i = 0; i < n + (c.closed ? 0 : 1); i++) if (turn[i]) { let top = true; for (let k = -g; k <= g; k++) { const j = wrap(i + k); if (j >= 0 && j <= n && (turn[j] > turn[i] || turn[j] === turn[i] && k < 0)) { top = false; break; } } if (top) K.push(i); }
  const blur = (V, s, loop) => { const m = V.length, w = Math.max(1, Math.round(s * 2.5)), G = Array.from({ length: w + 1 }, (_, i) => Math.exp(-i * i / (2 * s * s))), at = i => loop ? V[(i % m + m) % m] : i < 0 ? 2 * V[0] - V[Math.min(m - 1, -i)] : i >= m ? 2 * V[m - 1] - V[Math.max(0, 2 * m - 2 - i)] : V[i]; return V.map((v, i) => { let t = v, q = 1; for (let k = 1; k <= w; k++) { t += G[k] * (at(i - k) + at(i + k)); q += 2 * G[k]; } return t / q; }); };
  const calm = (V, s, loop) => { const a = blur(V, s, loop), b = blur(V.map((v, i) => v - a[i]), s, loop); return a.map((v, i) => v + b[i]); }, soft = (S, loop) => { const L = S.length * h / ppm, s = Math.min(.42, L * .12) * ppm / h; if (s < .5) return S; const X = calm(S.map(p => p[0]), s, loop), Y = calm(S.map(p => p[1]), s, loop); return S.map((p, i) => [X[i], Y[i], p[2]]); };
  let O; if (c.closed && !K.length) { O = soft(P.slice(0, n), true); O.push(O[0].slice()); } else { if (c.closed) { P = [...P.slice(K[0], n), ...P.slice(0, K[0] + 1)]; const k0 = K[0]; for (let i = 0; i < K.length; i++) K[i] -= k0; K.shift(); } const E = [0, ...K, n]; O = [P[0]]; for (let i = 1; i < E.length; i++) O.push(...soft(P.slice(E[i - 1], E[i] + 1), false).slice(1)); }
  const W = blur(O.map(p => p[2]), Math.min(.6 * ppm / h, O.length * .15 + .5), false), lo = Math.min(...O.map(p => p[2])), hi = Math.max(...O.map(p => p[2])); O.forEach((p, i) => { p[2] = Math.max(lo, Math.min(hi, W[i])); }); /* 粗細慢慢變化 */ if (c.closed) O[O.length - 1] = O[0].slice(); return even(O, Math.max(2, Math.round(size(O) / step)));
}
/**
 * 線條的遠近。每條線屬於它旁邊最前面的那塊顏色；尾端頂到別的線時，被截斷的在後面、先繡。
 * 被前面的顏色擋住、又沒有外框線可以蓋住接頭的線，以及背景的線，會排在前面那塊顏色之前（before＝第幾步之前繡）。
 * 回傳依車縫先後排好的 [{ink, before, level, bg, rails|thin, bold}]；level 0 在最前面，負的在後面
 */
function lineOrder(lines, { ppm, nb, bare, seq, sideOf, ahead, rear, stepAt, front, W }) {
  const firstFront = seq.findIndex((g, i) => i >= nb && !g.some(p => rear.has(p)));
  for (const l of lines) {
    const n = l.pts.length, st = Math.max(1, Math.round(.3 * ppm)), v = []; for (let i = 0; i < n; i += st) v.push(Math.max(...sideOf(l, i, .35 * ppm).map(stepAt))); v.sort((a, b) => a - b); l.step = v[v.length >> 1]; l.max = seq.length; l.after = new Set(); l.level = 0;
    if (l.bg && nb && !bare) l.max = nb; else if (rear.size && firstFront > l.step && front) { let k = 0; for (const p of l.pts) k += front[Math.floor(p[1]) * W + Math.floor(p[0])]; if (k < n * .35) l.max = firstFront; }
  }
  // 尾端碰到誰：a 被 b 截斷 → a 先繡；但 a 屬於更前面的顏色時相反（例如伸到身體前面的手）
  for (const a of lines) if (!a.closed) for (const end of [0, 1]) {
    const e = a.pts[end ? a.pts.length - 1 : 0]; let hit = false; for (const b of lines) { if (b === a) continue; let d = Infinity, k = 0; for (let i = 0; i < b.pts.length; i++) { const p = b.pts[i], q = Math.hypot(p[0] - e[0], p[1] - e[1]) - p[2]; if (q < d) { d = q; k = i; } } if (d > .6 * ppm) continue; const tail = !b.closed && Math.min(k, b.pts.length - 1 - k) < .8 * ppm; if (tail && a.step === b.step) continue; hit = true; if (a.step > b.step) b.after.add(a); else if (!tail || a.step < b.step) a.after.add(b); }
    if (!hit && a.step >= nb && a.max === seq.length && a.pts.length > 5 * ppm) { /* 太短的線不值得多換一次線 */ const t = ahead(a, end, .5 * ppm).map(stepAt), m = Math.min(...t); if (m > a.step && m >= nb) a.max = m; }
  }
  // 換線次數有限：能排在同一次繡的就一起，最多多換兩次；其餘照舊放在色塊之後
  const cuts = []; for (const l of lines.filter(l => l.max < seq.length).sort((a, b) => a.max - b.max)) { if (cuts.some(c => c > l.step && c <= l.max)) continue; if (cuts.length < 2 || l.bg) cuts.push(l.max); } for (const l of lines) l.before = l.max < seq.length ? cuts.filter(c => c > l.step && c <= l.max).pop() ?? seq.length : seq.length;
  for (let t = 0; t < 3; t++) for (const a of lines) for (const b of a.after) if (a.before === b.before && !b.after.has(a) && a.level >= b.level && b.level > -2) a.level = b.level - 1;
  const G = new Map(), K = ['rails', 'bold', 'thin']; for (const l of lines) { const k = [l.before, l.bg ? 0 : 1, l.ink, l.level + 2, K.indexOf(l.type)].join(); if (!G.has(k)) G.set(k, { k: k.split(',').map(Number), l, P: [] }); G.get(k).P.push(l.path); }
  return [...G.values()].sort((a, b) => { for (let i = 0; i < 5; i++) if (a.k[i] !== b.k[i]) return a.k[i] - b.k[i]; return 0; }).map(({ l, P }) => ({ ink: l.ink, before: l.before, last: l.before === seq.length, level: l.level, bg: l.bg, ...(l.type === 'rails' ? { rails: P } : { thin: P, ...(l.type === 'bold' && { bold: true }) }) }));
}
/** 有清楚深色輪廓線的圖。opt:{colors, ppm(每 mm 像素), minMm2, minLen(mm), removeBg, mask}
 *  回傳 {fills:[{color,rings,groups}], strokes:[{color,rails:[[A,B]…]}]} */
/** 小零件裡的橫紋：兩邊都夾著亮色的深色帶才算，取中心線，兩端接到外框線底下。lit＝亮色的點，rim＝離外緣多遠 */
function stripes(c, lit, rim, W, H, ppm) {
  const M = new Uint8Array(W * H), R = Math.round(.8 * ppm), own = new Uint8Array(W * H), dirs = Array.from({ length: 12 }, (_, k) => [Math.cos(k * Math.PI / 12), Math.sin(k * Math.PI / 12)]); for (const p of c) own[p] = 1;
  const hit = (x, y, dx, dy) => { for (let t = 1; t <= R; t++) { const X = Math.round(x + dx * t), Y = Math.round(y + dy * t); if (X < 0 || Y < 0 || X >= W || Y >= H) break; if (lit[Y * W + X]) return t; } return 1e9; };
  for (const p of c) if (!lit[p]) { const x = p % W, y = (p - x) / W; if (dirs.some(([a, b]) => hit(x, y, a, b) + hit(x, y, -a, -b) <= R)) M[p] = 1; }
  const D = edt(M.map(v => 1 - v), W, H), at = q => Math.floor(q[1]) * W + Math.floor(q[0]), out = [];
  for (const s of strokesOf(M, D, W, H, ppm)) {
    if (s.closed || s.pts.length < .65 * ppm) continue; const P = s.pts, k = Math.min(P.length - 1, Math.round(.5 * ppm));
    // 接到外框：正前方有亮色擋住時，左右偏一點找最近的外框
    const on = (a, b) => { const th = Math.atan2(a[1] - b[1], a[0] - b[0]); let best = []; for (const t of [0, .3, -.3, .6, -.6, .9, -.9]) { const dx = Math.cos(th + t), dy = Math.sin(th + t), o = []; let ok = false; for (let r = 1; r < 1.3 * ppm; r++) { const q = [a[0] + dx * r, a[1] + dy * r, a[2]], i = at(q); if (lit[i]) break; if (!own[i] || rim[i] < .5 * ppm) { ok = true; break; } o.push(q); } if (ok && o.length && (!best.length || o.length + Math.abs(t) * ppm < best.w)) { best = o; best.w = o.length + Math.abs(t) * ppm; } } return best; };
    const a = on(P[0], P[k]), b = on(P[P.length - 1], P[P.length - 1 - k]), pts = [...a.reverse(), ...P, ...b]; if (pts.length >= .85 * ppm) out.push({ closed: false, free: [!a.length, !b.length], pts });
  }
  // 兩條紋的中心至少隔 0.7 mm，繡出來才分得開
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const A = out[i].pts, B = out[j].pts, m = B[B.length >> 1]; let d = Infinity, q; for (const p of A) { const v = Math.hypot(p[0] - m[0], p[1] - m[1]); if (v < d) { d = v; q = p; } } const g = .7 * ppm - d; if (g <= 0 || d < 1) continue; const x = (m[0] - q[0]) / d * g / 2, y = (m[1] - q[1]) / d * g / 2; for (const p of A) { p[0] -= x; p[1] -= y; } for (const p of B) { p[0] += x; p[1] += y; } }
  return out;
}
/** 線上突出來的小尖端（睫毛、嘴角）取中心線時會被磨掉：找出沒有被任何一筆蓋到的深色尖端，從最近的線補一小撇 */
function tipsOf(ink, C, lay, off, W, H, ppm) {
  const free = Uint8Array.from(ink, (v, i) => v && !lay[i] ? 1 : 0), all = C.flatMap((c, k) => { const w = c.pts.map(p => p[2]).sort((a, b) => a - b)[c.pts.length >> 1] * 2 / ppm; return c.pts.map((p, i) => [p[0], p[1], p[2], w, k, i]); }), un = Uint8Array.from(ink); for (const [x, y, r] of all) { const R = r + .12 * ppm; for (let v = Math.max(0, Math.floor(y - R)); v <= Math.min(H - 1, y + R); v++) for (let u = Math.max(0, Math.floor(x - R)); u <= Math.min(W - 1, x + R); u++) if ((u + .5 - x) ** 2 + (v + .5 - y) ** 2 <= R * R) un[v * W + u] = 0; }
  const out = []; for (const g of components(un, W, H)) { if (!g.label || g.edge || g.px.length < .02 * ppm * ppm || g.px.length > 1.2 * ppm * ppm || g.px.some(p => !free[p])) continue; let best = null; for (const p of g.px) { const x = p % W + .5, y = Math.floor(p / W) + .5; let d = Infinity, q; for (const a of all) { const e = Math.hypot(a[0] - x, a[1] - y) - a[2]; if (e < d) { d = e; q = a; } } if (!best || d > best.d) best = { d, q, x, y }; }
    if (!best || best.d < .2 * ppm || g.px.some(p => off(p - 2) || off(p + 2) || off(p - 2 * W) || off(p + 2 * W))) continue; /* 緊貼去背邊緣的是殘留的背景，不是尖角 */
    if (best.q[3] > .62) { // 粗外框的尖角：把線拉過去一點，角才尖；線頭和交會處不動
      const [a, b, r, , k, i] = best.q, c = C[k], n = c.pts.length, e = best.d, l = Math.hypot(best.x - a, best.y - b) || 1, w = Math.round(r + e * 1.6), dx = (best.x - a) / l * e, dy = (best.y - b) / l * e; if (e < .26 * ppm || e > 1.2 * ppm || r > .9 * ppm || !c.closed && (i < w + 2 || i > n - w - 3)) continue;
      let busy = false; for (let t = -w; t <= w; t++) if (c.pts[(i + t + n) % n][3]) busy = true; if (busy) continue; for (let t = -w; t <= w; t++) { const p = c.pts[(i + t + n) % n], v = 1 - Math.abs(t) / (w + 1); p[0] += dx * v; p[1] += dy * v; } continue; } const { q, x, y } = best, l = Math.hypot(x - q[0], y - q[1]), e = l - .15 * ppm, n = Math.max(3, Math.round(e)); if (l < .55 * ppm) continue; out.push({ closed: false, free: [false, true], pts: Array.from({ length: n + 1 }, (_, i) => [q[0] + (x - q[0]) / l * e * i / n, q[1] + (y - q[1]) / l * e * i / n, .17 * ppm]) }); }
  return out;
}
function cartoon(data, W, H, opt) {
  const N = W * H, ppm = opt.ppm, d = flatten(data, W, H, Math.max(1, Math.round(ppm * .1))), on = i => d[i * 4 + 3] >= 128 && (!opt.mask || opt.mask[i]), Lb = [0, 1, 2].map(() => new Float32Array(N)), cnt = []; let any = 0;
  for (let i = 0; i < N; i++) if (on(i)) { const q = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); Lb[0][i] = q[0]; Lb[1][i] = q[1]; Lb[2][i] = q[2]; any++; if (i % 7 === 0) cnt.push(q[0]); } if (any < 50) throw new Error('可轉換的範圍太小');
  const col = i => [Lb[0][i], Lb[1][i], Lb[2][i]], d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // 1. 輪廓線：比周圍暗很多的地方，門檻取深淺的中間，線寬才準
  cnt.sort((a, b) => a - b); const dark = cnt[Math.floor(cnt.length * .015)], around = boxBlur(maxFilter(Lb[0], W, H, Math.round(1.2 * ppm)), W, H, Math.round(.5 * ppm)); let ink = new Uint8Array(N);
  if (dark < 45) { for (let i = 0; i < N; i++) if (on(i)) ink[i] = Lb[0][i] < dark + .46 * (Math.max(around[i], dark + 40) - dark) ? 1 : 0; const s = boxBlur(ink, W, H, Math.max(1, Math.round(.05 * ppm))); for (let i = 0; i < N; i++) ink[i] = s[i] > .5 && on(i) ? 1 : 0;
    // 細小的字和五官：改看原圖（沒有抹平）和身邊最亮、最暗的中間值，細線不會斷，小洞也不會糊掉
    const raw = new Float32Array(N); for (let i = 0; i < N; i++) raw[i] = on(i) ? lab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])[0] : 100; const hi = boxBlur(maxFilter(raw, W, H, Math.round(.7 * ppm)), W, H, Math.round(.4 * ppm)), lo0 = maxFilter(raw.map(v => -v), W, H, Math.round(.5 * ppm)), lo = boxBlur(lo0, W, H, Math.round(.3 * ppm));
    for (let i = 0; i < N; i++) if (on(i) && hi[i] + lo[i] > 30 && -lo0[i] < dark + .42 * (Math.max(hi[i], dark + 40) - dark) /* 附近真的有夠黑的線才算，灰色陰影的邊不是線 */) ink[i] = raw[i] < (hi[i] - lo[i]) / 2 && raw[i] < dark + .62 * (Math.max(hi[i], dark + 40) - dark) ? 1 : 0; }
  // 小字、小照片：整組線都很細就全部用細線，小洞也留著，不要因為筆畫擠在一起就填成一塊
  const slim = new Uint8Array(N), byThin = c => { const at = c.px.find(p => c.label ? slim[p] : slim[p + 1] || slim[p - 1] || slim[p + W] || slim[p - W]); return at !== undefined; }; { const E = edt(ink.map(v => 1 - v), W, H), id = new Int32Array(N), G = components(ink, W, H).filter(c => c.label), T = G.map(() => [0, 0]), all = []; G.forEach((c, k) => { for (const p of c.px) id[p] = k; }); for (const c of strokesOf(ink, E, W, H, ppm)) { const q = c.pts[c.pts.length >> 1], t = T[id[Math.floor(q[1]) * W + Math.floor(q[0])]]; for (const p of c.pts) { const v = p[2] * 2 / ppm; all.push(v); if (t) { t[0] += v; t[1]++; } } } all.sort((a, b) => a - b); const mid = all[all.length >> 1] || 0; G.forEach((c, k) => { if (T[k][1] && T[k][0] / T[k][1] < Math.min(.54, mid * .82)) for (const p of c.px) slim[p] = 1; }); }
  for (const c of components(ink, W, H)) if (c.px.length < (c.label ? .14 : byThin(c) ? .02 : .06) * ppm * ppm) for (const p of c.px) if (on(p)) ink[p] = 1 - c.label;
  const fake = new Uint8Array(N), marks = []; { // 條紋太密的小零件（例如爪子上的橫紋）：繡不出來又會糊成黑塊。外框和顏色分開，橫紋另外用一條條細線繡
    const q = edt(ink, W, H), A = q.map(v => v > .38 * ppm ? 1 : 0), e = edt(A, W, H), Cl = e.map(v => v > .38 * ppm ? 1 : 0), t = edt(Cl.map(v => 1 - v), W, H), r = .62 * ppm, core = t.map(v => v > r ? 1 : 0); if (core.some(Boolean)) { const u = edt(core, W, H), O = Uint8Array.from(Cl, (v, i) => v && u[i] <= r + 1 ? 1 : 0), rawL = i => lab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      for (const c of components(O, W, H)) { if (!c.label || c.px.length < 2 * ppm * ppm || c.px.length > 60 * ppm * ppm) continue; const lit = []; for (const p of c.px) if (on(p) && !slim[p]) { const v = rawL(p); if (v[0] > dark + 26) lit.push(v); } if (lit.length < c.px.length * .2) continue; lit.sort((a, b) => b[0] - a[0]); const top = lit.slice(0, Math.max(5, lit.length >> 2)), m = [0, 1, 2].map(k => top.reduce((s, v) => s + v[k], 0) / top.length), M = new Uint8Array(N); for (const p of c.px) M[p] = 1;
        const out = edt(M, W, H), ring = []; for (let i = 0; i < N; i++) if (out[i] > .3 * ppm && out[i] < 1.4 * ppm && on(i) && !ink[i]) ring.push(col(i)); if (!ring.length || ring.filter(v => Math.hypot(v[1] - m[1], v[2] - m[2]) < 9).length > ring.length * .35) continue; /* 裡外同色是字或亂線，不動 */
        const rim = edt(M.map(v => 1 - v), W, H), n0 = marks.length; { const lt = new Uint8Array(N); for (const p of c.px) if (rim[p] > .4 * ppm && on(p)) { const v = rawL(p); if (v[0] > dark + .4 * (m[0] - dark) && !(v[0] > m[0] + 3 && Math.hypot(v[1] - m[1], v[2] - m[2]) > 9) /* 旁邊別的顏色不算 */) lt[p] = 1; } marks.push(...stripes(c.px, lt, rim, W, H, ppm)); } const px = c.px.filter(p => rim[p] > (marks.length > n0 ? .68 : .8) * ppm); /* 有橫紋的小零件，外框細一點，紋路和顏色才看得清楚 */ for (const p of px) { ink[p] = 0; fake[p] = 1; for (let k = 0; k < 3; k++) Lb[k][p] = m[k]; } } } }
  // 2. 其餘部分分色：只用平坦處取色，邊緣的混色不會變成多餘的線色
  const f = Math.max(1, Math.round(.18 * ppm)), far = edt(ink, W, H), flat = i => { const x = i % W, y = (i - x) / W; if (far[i] <= f + 1) return false; const c = col(i); for (const [a, b] of [[f, 0], [-f, 0], [0, f], [0, -f]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (!on(j) || d2(c, col(j)) > 25) return false; } return true; };
  const F = new Uint8Array(N), idx = []; for (let i = 0; i < N; i++) if (on(i) && !ink[i] && flat(i)) { F[i] = 1; idx.push(i); } const smp = [], step = Math.max(1, Math.floor(idx.length / 16000)); for (let i = 0; i < idx.length; i += step) smp.push(col(idx[i]));
  if (smp.length < 20) for (let i = 0; i < N; i += Math.max(1, N / 8000 | 0)) if (on(i) && !ink[i]) smp.push(col(i)); const C = smp.length ? kmeans(smp, Math.max(1, opt.colors - 1)) : [];
  { const odd = new Uint8Array(N); for (const i of idx) { const c = col(i); if (C.every(q => d2(q, c) > 300)) odd[i] = 1; } for (const c of components(odd, W, H).filter(c => c.label && c.px.length > .7 * ppm * ppm).sort((a, b) => b.px.length - a.px.length)) { if (C.length > opt.colors + 1) break; const m = [0, 1, 2].map(k => c.px.reduce((s, p) => s + Lb[k][p], 0) / c.px.length); if (C.every(q => d2(q, m) > 300)) C.push(m); } } // 面積小但很醒目的顏色（舌頭、角）另外留一色
  const near = c => { let b = 0, m = Infinity; C.forEach((q, k) => { const e = d2(c, q); if (e < m) { m = e; b = k; } }); return [b, m]; }, L = new Uint8Array(N).fill(NONE); for (let i = 0; i < N; i++) if (ink[i]) L[i] = INK; else if (F[i]) L[i] = near(col(i))[0];
  const nbr = i => { const x = i % W, o = []; if (x) o.push(i - 1); if (x < W - 1) o.push(i + 1); if (i >= W) o.push(i - W); if (i < N - W) o.push(i + W); return o; };
  const grow = (ok, pick, max) => { let fr = []; const q = new Uint8Array(N); for (let i = 0; i < N; i++) if (ok(i) && nbr(i).some(j => L[j] < INK)) { fr.push(i); q[i] = 1; } for (let t = 0; fr.length && t < max; t++) { const set = fr.map(i => [i, pick(i, [...new Set(nbr(i).map(j => L[j]).filter(v => v < INK))])]); for (const [i, v] of set) L[i] = v; const nx = []; for (const i of fr) for (const j of nbr(i)) if (!q[j] && ok(j)) { q[j] = 1; nx.push(j); } fr = nx; } };
  grow(i => on(i) && L[i] === NONE, (i, V) => { const c = col(i); let b = V[0], m = Infinity; for (const v of V) { const e = d2(c, C[v]); if (e < m) { m = e; b = v; } } const [n, e] = near(c); return m > 400 && e < 100 ? n : b; }, 1e4); for (let i = 0; i < N; i++) if (on(i) && L[i] === NONE && C.length) L[i] = near(col(i))[0];
  for (const c of components(L, W, H)) if (c.label < INK && c.px.length < .18 * ppm * ppm && !byThin(c) && c.px.every(p => nbr(p).every(j => L[j] === c.label || L[j] === INK))) for (const p of c.px) { L[p] = INK; ink[p] = 1; } 
  // 混色邊緣形成的細長假色帶：比 0.6 mm 窄的部分交給旁邊的顏色
  { const keep = new Uint8Array(N), rr = .32 * ppm; C.forEach((_, k) => { const q = edt(L.map(v => v === k ? 0 : 1), W, H), c = q.map(v => v > rr ? 1 : 0); if (!c.some(Boolean)) return; const t = edt(c, W, H); for (let i = 0; i < N; i++) if (L[i] === k && t[i] <= rr + 1.5) keep[i] = 1; });
    for (const c of components(L, W, H)) if (c.label < INK && c.px.every(p => nbr(p).every(j => L[j] === c.label || L[j] === INK))) for (const p of c.px) keep[p] = 1;
    for (const c of components(L, W, H)) { // 顏色剛好介於左右兩色之間的窄帶，是圖片壓縮造成的暈色
      if (c.label >= INK) continue; const m = new Map(); for (const p of c.px) for (const j of nbr(p)) if (L[j] < INK && L[j] !== c.label) m.set(L[j], (m.get(L[j]) || 0) + 1); const [a, b] = [...m].sort((p, q) => q[1] - p[1]); if (!b || b[1] < a[1] * .15) continue; const A = C[a[0]], B = C[b[0]], K = C[c.label], l = d2(A, B), t = [0, 1, 2].reduce((s, k) => s + (K[k] - A[k]) * (B[k] - A[k]), 0) / l; if (t < .15 || t > .85 || d2(K, A.map((v, k) => v + (B[k] - v) * t)) > 80) continue;
      const M = new Uint8Array(N).fill(1); for (const p of c.px) M[p] = 0; const q = edt(M, W, H); let mx = 0; for (const p of c.px) mx = Math.max(mx, q[p]); if (mx < 1.15 * ppm) for (const p of c.px) keep[p] = 0; }
    for (let i = 0; i < N; i++) if (L[i] < INK && !keep[i]) L[i] = NONE; grow(i => on(i) && L[i] === NONE, (i, V) => { const c = col(i); return V.reduce((b, v) => d2(c, C[v]) < d2(c, C[b]) ? v : b, V[0]); }, 1e4); for (let i = 0; i < N; i++) if (on(i) && L[i] === NONE && C.length) L[i] = near(col(i))[0]; }
  absorb(L, W, H, opt.minMm2 * ppm * ppm); tidy(L, W, H, C, opt.minMm2 * ppm * ppm);
  // 被輪廓線圍住的小亮點（例如眼睛的反光）保留；其餘色塊延伸到線下約一半，車縫後不會露縫
  const D = edt(ink.map((v, i) => v ? 0 : 1), W, H), sk = [...D].filter((v, i) => v > 1 && i >= W && i < N - W && v >= D[i - 1] && v >= D[i + 1] && v >= D[i - W] && v >= D[i + W]).sort((a, b) => a - b), usual = Math.max(.35 * ppm, Math.min(.9 * ppm, sk[sk.length >> 1] || 0)), Rt = usual * 1.75, core = D.map(v => v > Rt ? 1 : 0), hasCore = core.some(Boolean), toCore = hasCore ? edt(core, W, H) : null, thick = i => hasCore && ink[i] && toCore[i] <= Rt + .12 * ppm;
  const lay = new Uint8Array(N); for (let i = 0; i < N; i++) if (thick(i)) lay[i] = 1;
  { // 眼睛這類「深色圓塊帶反光」：連同小洞一起看是一大塊，就整塊填滿、只留洞
    const E = Uint8Array.from(ink); for (const c of components(ink, W, H)) if (!c.label && !c.edge && c.px.length < 25 * ppm * ppm) for (const p of c.px) E[p] = 1; const R = usual * 3.1, q = edt(E.map(v => 1 - v), W, H).map(v => v > R ? 1 : 0);
    if (q.some(Boolean)) { const t = edt(q, W, H), O = Uint8Array.from(E, (v, i) => v && t[i] <= R + .3 * ppm ? 1 : 0); for (const c of components(O, W, H)) if (c.label) { let k = 0; for (const p of c.px) k += ink[p]; let m = 0; for (const p of c.px) m = Math.max(m, D[p]); if (k > c.px.length * .66 && m > usual * 1.9 /* 只是線繞成的小圈不算 */) for (const p of c.px) if (ink[p]) lay[p] = 1; } } }
  for (let i = 0; i < N; i++) if (lay[i] && !ink[i]) lay[i] = 0;
  { const own = new Int32Array(N), G = components(ink, W, H); for (const c of G) if (c.label) for (const p of c.px) own[p] = c.px.length; for (const c of components(lay, W, H)) if (c.label && c.px.length < Math.PI * (3.3 * usual) ** 2 && own[c.px[0]] > c.px.length * 2.5 && (c.px.length < Math.PI * (2.4 * usual) ** 2 || c.px.reduce((m, p) => Math.max(m, D[p]), 0) < usual * 2.6)) for (const p of c.px) lay[p] = 0; } /* 線條交會處的小鼓包仍當線 */
  for (let i = 0; i < N; i++) if (slim[i]) lay[i] = 0; const S2 = strokesOf(ink, D, W, H, ppm, slim), nubs = tipsOf(ink, S2, lay, any < N ? i => !on(i) : () => false, W, H, ppm);
  // 眼睛和眉毛、睫毛的線連在一起時，先把相連的細處斷開再找圓形
  const neck = new Uint8Array(N), round = []; if (opt.eyes) { const E = Uint8Array.from(ink); for (const c of components(ink, W, H)) if (!c.label && !c.edge && c.px.length < 25 * ppm * ppm) { const s = [0, 0, 0]; for (const p of c.px) for (let k = 0; k < 3; k++) s[k] += Lb[k][p] / c.px.length; if (s[0] > 72 && Math.hypot(s[1], s[2]) < 11 && s[1] < 4.5) for (const p of c.px) E[p] = 1; }
    const q = edt(E.map(v => 1 - v), W, H), used = new Uint8Array(N); for (const r of [.5, .75, 1, 1.3, 1.6]) { const c = q.map(v => v > r * ppm ? 1 : 0); if (!c.some(Boolean)) break; const t = edt(c, W, H), O = Uint8Array.from(E, (v, i) => v && t[i] <= r * ppm + .5 ? 1 : 0); for (const g of components(O, W, H)) { if (!g.label || g.px.length < 6 * ppm * ppm || g.px.some(p => used[p])) continue; let x = 0, y = 0, m = 0, k = 0; for (const p of g.px) { x += p % W; y += Math.floor(p / W); k += ink[p]; } x /= g.px.length; y /= g.px.length; for (const p of g.px) m = Math.max(m, (p % W - x) ** 2 + (Math.floor(p / W) - y) ** 2); const lit = g.px.length - k; if (g.px.length / (Math.PI * m) < .72 || lit < .4 * ppm * ppm || lit > g.px.length * .42) continue; const m2 = new Uint8Array(N).fill(1); for (const p of g.px) m2[p] = 0; for (const h of components(m2, W, H)) if (h.label && !h.edge) for (const p of h.px) { g.px.push(p); m2[p] = 0; } /* 眼睛裡顏色較淡的小反光也算 */ for (const p of g.px) { used[p] = 1; if (ink[p]) lay[p] = 1; } round.push(g.px); const t2 = edt(m2.map(v => 1 - v), W, H); for (let i = 0; i < N; i++) if (ink[i] && !lay[i] && t2[i] <= .9 * ppm) neck[i] = 1; /* 相連的細處也補滿，底下的顏色才不會從縫裡露出來 */ } } }
  const seed = components(L, W, H).filter(c => c.label < INK), soft = new Map(); { const id = new Int32Array(N).fill(-1); let k = 0; for (const s of seed) { for (const p of s.px) id[p] = k; k++; } const cnt2 = new Map(); for (let i = 0; i < N; i++) for (const j of [i % W < W - 1 ? i + 1 : -1, i + W < N ? i + W : -1]) if (j >= 0 && id[i] >= 0 && id[j] >= 0 && id[i] !== id[j]) { const a = Math.min(id[i], id[j]), b = Math.max(id[i], id[j]); cnt2.set(a + '_' + b, (cnt2.get(a + '_' + b) || 0) + 1); } for (const [e, v] of cnt2) soft.set(e, v); }
  let half = null; if (any < N) { const off = edt(Uint8Array.from(ink, (_, i) => on(i) ? 0 : 1), W, H), near = edt(L.map(v => v < INK ? 1 : 0), W, H); const small = marks.length ? edt(fake, W, H) : null; half = Uint8Array.from(ink, (v, i) => v && off[i] < near[i] + (small && small[i] < .9 * ppm ? .22 * ppm : 0) /* 細外框的小零件，顏色再收進去一點 */ ? 1 : 0); } // 去背的圖：顏色只到外框線正中間，不會露到線外
  grow(i => L[i] === INK, (i, V) => V[0], Math.round(1.1 * ppm)); if (half) for (let i = 0; i < N; i++) if (half[i]) L[i] = INK; for (let i = 0; i < N; i++) if (L[i] === INK) L[i] = NONE;
  smoothLabels(L, W, H, Math.round(.3 * ppm)); if (half) for (let i = 0; i < N; i++) if (half[i] || !on(i)) L[i] = NONE; for (let i = 0; i < N; i++) if (lay[i] && D[i] > .45 * ppm) L[i] = NONE; const P = pieces(L, W, H, seed), back = backdrop(P, W, H, soft);
  if (back.size) { // 字外面一圈細白邊：太細繡不好，又只會繡出一部分，當成背景
    const m = new Uint8Array(P.K.length).fill(1), t = new Float64Array(P.K.length), a = new Float64Array(P.K.length), dark = new Float64Array(P.K.length), e = edt(P.Q.map((v, i) => { const x = i % W; return x < W - 1 && P.Q[i + 1] !== v || i + W < N && P.Q[i + W] !== v || ink[i] ? 1 : 0; }), W, H); for (let i = 0; i < N; i++) { const p = P.Q[i]; if (p < 0) continue; a[p]++; if (ink[i]) dark[p]++; t[p] = Math.max(t[p], e[i]); for (const j of nbr(i)) if (P.Q[j] >= 0 && P.Q[j] !== p && !back.has(P.Q[j])) m[p] = 0; }
    for (let p = 0; p < P.K.length; p++) if (m[p] && !back.has(p) && dark[p] > a[p] * .12 && t[p] < .8 * ppm) { const b = [...back][0]; for (let i = 0; i < N; i++) if (P.Q[i] === p) P.Q[i] = b; } }
  // 眼睛：接近圓形、裡面有反光的深色塊。底下的顏色鏤空，反光另外成為最後才繡的亮點
  const hollow = new Uint8Array(N), shine = new Uint8Array(N); let eyes = 0;
  if (opt.eyes) { const E = Uint8Array.from(lay), id = new Int32Array(N).fill(-1); for (const c of components(lay, W, H)) if (!c.label && !c.edge) for (const p of c.px) E[p] = 1;
    for (const px of round) { eyes++; for (const p of px) id[p] = 1; }
    for (const c of components(E, W, H)) { if (!c.label || c.px.length < 6 * ppm * ppm || c.px.some(p => id[p] > 0)) continue; let x = 0, y = 0, r = 0; for (const p of c.px) { x += p % W; y += Math.floor(p / W); } x /= c.px.length; y /= c.px.length; for (const p of c.px) r = Math.max(r, (p % W - x) ** 2 + (Math.floor(p / W) - y) ** 2); const hole = c.px.filter(p => !lay[p]), lit = hole.length; if (hole.reduce((s, p) => s + Lb[1][p], 0) > 4.5 * lit || c.px.length / (Math.PI * r) < .8 || lit < .4 * ppm * ppm || lit > c.px.length * .6) continue; eyes++; for (const p of c.px) id[p] = 1; }
    if (eyes) { const t = edt(id.map(v => v < 0 ? 1 : 0), W, H); for (let i = 0; i < N; i++) if (id[i] > 0) { if (t[i] > .6 * ppm) hollow[i] = 1; if (!lay[i]) shine[i] = 1; } const q = edt(shine.map(v => 1 - v), W, H); for (const c of components(shine, W, H)) if (c.label) { let m = 0; for (const p of c.px) m = Math.max(m, q[p]); if (m < .25 * ppm) for (const p of c.px) { shine[p] = 0; lay[p] = 1; } } } }
  if (opt.eyes) for (const c of components(ink, W, H)) { // 深色塊裡的小白點（例如牙齒）太小，不挖空，直接繡在上面
    if (c.label || c.edge || c.px.length < .12 * ppm * ppm || c.px.length > 1.5 * ppm * ppm || c.px.some(p => shine[p])) continue; const m = [0, 0, 0]; for (const p of c.px) for (let k = 0; k < 3; k++) m[k] += Lb[k][p] / c.px.length; if (m[0] < 62 || Math.hypot(m[1], m[2]) > 11 || m[1] > 4.5) continue;
    let a = 0, b = 0; for (const p of c.px) for (const j of nbr(p)) if (ink[j]) { b++; a += lay[j]; } if (a < b * .8) continue; for (const p of c.px) shine[p] = 1; eyes++; }
  // 3. 線：粗的當色塊，細的走中心線
  const main = [0, 0, 0, 0], comps = components(ink, W, H).filter(c => c.label), tone = c => { const m = Math.max(...c.px.map(p => D[p]).slice(0, 5e4).reduce((a, v) => v > a[0] ? [v] : a, [0])), s = [0, 0, 0, 0, 0, 0, 0]; for (const p of c.px) if (D[p] >= m * .7) { const q = col(p); s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; s[3]++; s[4] += d[p * 4]; s[5] += d[p * 4 + 1]; s[6] += d[p * 4 + 2]; } s.wide = m; s.n = c.px.length; return s; }, T = comps.map(tone);
  for (const t of T) for (let k = 0; k < 4; k++) main[k] += t[k]; const mid = main.map(v => v / (main[3] || 1)), alt = T.map(t => d2([t[0] / t[3], t[1] / t[3], t[2] / t[3]], mid) > 420 && (Math.hypot(t[1] / t[3] - mid[1], t[2] / t[3] - mid[2]) > 14 || t.wide > usual * 1.8 && t.n > 8 * ppm * ppm) ? 1 : 0) /* 細線和旁邊混色會顯得比較淡，不算另一種線色 */, kind = new Uint8Array(N), rgb = [[0, 0, 0, 0], [0, 0, 0, 0]];
  { const id = new Int32Array(N).fill(-1), V = comps.map(() => []); comps.forEach((c, i) => { for (const p of c.px) id[p] = i; }); for (const c of S2) for (const p of c.pts) if (p[2] < usual * 1.5) { const i = Math.floor(p[1]) * W + Math.floor(p[0]); if (id[i] >= 0) V[id[i]].push(i); } // 外框線和旁邊的深灰色塊連在一起時，看線本身的顏色
    comps.forEach((c, i) => { if (!alt[i] || V[i].length < 3 * ppm) return; const m = [0, 1, 2].map(k => V[i].map(p => Lb[k][p]).sort((a, b) => a - b)[V[i].length >> 1]); if (d2(m, mid) <= 420) alt[i] = 0; }); } comps.forEach((c, i) => { for (const p of c.px) kind[p] = alt[i]; if (alt[i] || d2([0, 1, 2].map(k => T[i][k] / T[i][3]), mid) <= 420 || comps.length === 1) T[i].slice(3).forEach((v, k) => { rgb[alt[i]][k] += v; }); }); if (!rgb[0][0]) comps.forEach((c, i) => { if (!alt[i]) T[i].slice(3).forEach((v, k) => { rgb[0][k] += v; }); });
  const hex = q => '#' + [1, 2, 3].map(k => Math.round(q[k] / q[0]).toString(16).padStart(2, '0')).join(''), tint = C.map((_, k) => { const s = [0, 0, 0, 0]; for (const i of idx) if (L[i] === k && !fake[i]) { s[0]++; for (let q = 0; q < 3; q++) s[q + 1] += d[i * 4 + q]; } if (s[0] < 10) for (let i = 0; i < N; i++) if (L[i] === k && !ink[i] && !fake[i]) { s[0]++; for (let q = 0; q < 3; q++) s[q + 1] += d[i * 4 + q]; } return s[0] ? hex(s) : '#888888'; });
  // 由後往前：背景 → 被擋住的 → 主體 → 擋在前面的
  const sideOf = (c, i, m) => { const Q = c.pts, a = Q[Math.max(0, i - 3)], b = Q[Math.min(Q.length - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = Q[i][2] + m; return [1, -1].map(k => pieceAt(Q[i][0] - (b[1] - a[1]) / l * r * k, Q[i][1] + (b[0] - a[0]) / l * r * k)); }, pieceAt = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : P.Q[Math.floor(y) * W + Math.floor(x)];
  const ahead = (c, end, m) => { const Q = end ? c.pts.slice().reverse() : c.pts, a = Q[0], b = Q[Math.min(Q.length - 1, Math.max(3, Math.round(.7 * ppm)))], th = Math.atan2(a[1] - b[1], a[0] - b[0]), r = a[2] + m; return [0, .6, -.6].map(t => pieceAt(a[0] + Math.cos(th + t) * r, a[1] + Math.sin(th + t) * r)); };
  const hint = new Map(); for (const c of S2) if (!c.closed && c.pts.length > ppm) for (const end of [0, 1]) if (!c.free[end]) { const n = Math.min(c.pts.length - 1, Math.round(1.1 * ppm)), [a, b] = sideOf(c, end ? c.pts.length - 1 - n : n, .35 * ppm), F = ahead(c, end, .5 * ppm), f = F[0]; if (a < 0 || b < 0 || f < 0 || a === b || f === a || f === b || !F.every(v => v === f)) continue; for (const q of [a, b]) hint.set(q + '_' + f, (hint.get(q + '_' + f) || 0) + 1); }
  // 已知主角範圍時，範圍外的東西（樹、地面）一律在主角後面
  const rear = new Set(); if (opt.front) { const a = new Float64Array(P.K.length), b = new Float64Array(P.K.length); for (let i = 0; i < N; i++) if (P.Q[i] >= 0) { a[P.Q[i]]++; b[P.Q[i]] += opt.front[i]; } for (let p = 0; p < a.length; p++) if (a[p] && !back.has(p) && b[p] < a[p] * .5) rear.add(p); }
  const off = any < N ? i => !on(i) : null, order = rear.size ? [...stack(P, W, H, ppm, new Set([...back, ...P.K.map((_, p) => p).filter(p => !rear.has(p))]), hint, off), ...stack(P, W, H, ppm, new Set([...back, ...rear]), hint, off)] : stack(P, W, H, ppm, back, hint, off);
  const far2 = [...new Set([...back].map(p => P.K[p]))].map(k => [...back].filter(p => P.K[p] === k)), seq = [...far2, ...order], big = new Float64Array(P.K.length), at = new Uint8Array(P.K.length).fill(NONE); for (const p of P.Q) if (p >= 0) big[p]++; const sum = g => g.reduce((s, p) => s + big[p], 0), nb = far2.length; far2.sort((a, b) => sum(b) - sum(a)); far2.forEach((g, i) => { seq[i] = g; });
  seq.slice(0, 200).forEach((g, i) => { for (const p of g) at[p] = i; }); const body = seq.reduce((b, g, i) => i >= nb && !g.some(p => rear.has(p)) && (b < 0 || Math.max(...g.map(p => big[p])) > Math.max(...seq[b].map(p => big[p]))) ? i : b, -1), Z = Uint8Array.from(P.Q, p => p < 0 || opt.removeBg && back.has(p) ? NONE : at[p]);
  const fills = plates(Z, W, H, ppm, seq.map(g => tint[P.K[g[0]]]), -1, opt.removeBg ? ink.map((v, i) => v && !back.has(P.Q[i]) ? 1 : 0) : half ? ink.map((v, i) => v && !half[i] ? 1 : 0) : ink, 90, hollow, seq.map((_, i) => i)); /* 去背時顏色不可以越過外框線 */ for (const f of fills) { f.bg = f.k < nb; f.depth = f.bg ? '背景' : f.k < body ? '後方' : f.k === body ? '主體' : '前方'; }
  const loose = new Uint8Array(N); if (nb) for (const c of comps) if (c.px.every(p => P.Q[p] < 0 || back.has(P.Q[p]))) for (const p of c.px) loose[p] = 1; // 只落在背景上的線
  const mm = P => P.reduce((s, p) => s + p[2], 0) / P.length * 2 / ppm, spot = c => { const p = c.pts[c.pts.length >> 1]; return Math.floor(p[1]) * W + Math.floor(p[0]); }, tips = S2.filter(c => loose[spot(c)] || c.pts.length < 5 * ppm).map(c => ({ c, w: mm(c.pts), n: c.pts.length, p: c.pts[c.pts.length >> 1], g: 0, k: slim[spot(c)] ? 1 : 0, b: loose[spot(c)] ? 1 : 0 })), kin = new Map(); tips.forEach((t, i) => t.g = i); // 靠在一起的短線（腮紅斜線、鼻子、字）算同一組，用同一種粗細
  tips.forEach((t, i) => tips.forEach((u, j) => { if (j > i && t.g !== u.g && t.b === u.b && Math.hypot(t.p[0] - u.p[0], t.p[1] - u.p[1]) < (t.b ? 8 : 3.5) * ppm && Math.abs(t.w - u.w) < .3) { const g = u.g; for (const q of tips) if (q.g === g) q.g = t.g; } }));
  for (const t of tips) { const M = tips.filter(q => q.g === t.g), n = M.reduce((s, q) => s + q.n, 0); kin.set(t.c, { w: M.reduce((s, q) => s + q.w * q.n, 0) / n, k: M.reduce((s, q) => s + q.k * q.n, 0) > n / 2, many: M.length > 1 }); }
  // 特效的速度線、髒點比真正的輪廓線淡：周圍的線都夠黑時就不繡
  const pale = c => { const v = c.pts.map(p => { const x = Math.floor(p[0]), y = Math.floor(p[1]); let m = 100; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const i = Math.max(0, Math.min(H - 1, y + b)) * W + Math.max(0, Math.min(W - 1, x + a)); if (on(i)) m = Math.min(m, lab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])[0]); } return m; }).sort((a, b) => a - b); return v[v.length >> 1]; }, tones = new Map(S2.map(c => [c, pale(c)])), usualL = (v => v[v.length >> 1])([...tones].flatMap(([c, l]) => Array(Math.ceil(c.pts.length / ppm)).fill(l)).sort((a, b) => a - b)) || 0, faint = c => (opt.front ? opt.front[spot(c)] : half) && !loose[spot(c)] /* 只在熱鬧背景的圖裡清理，背景自己的線不動 */ && usualL < 32 && tones.get(c) > usualL + (slim[spot(c)] ? 20 : 14) && mm(c.pts) < usual * 1.7 / ppm;
    const strokes = [], lines = [], put = (ink, type, path, o, c, w) => { const q = c.pts[c.pts.length >> 1]; lines.push({ ink, type, path, pts: o.pts, free: o.free, closed: o.closed, w, bg: !!loose[Math.floor(q[1]) * W + Math.floor(q[0])] }); };
  for (const a of [0, 1]) {
    if (!rgb[a][0]) continue; const color = hex(rgb[a]), K = new Uint8Array(N).fill(NONE); let n = 0; for (let i = 0; i < N; i++) if ((lay[i] || neck[i]) && kind[i] === a) { K[i] = 0; n++; } if (n) { const M = K.map(v => v ? 0 : 1); if (eyes) { const s = edt(M, W, H); for (let i = 0; i < N; i++) if (shine[i] && s[i] <= .3 * ppm) M[i] = 1; } /* 洞縮小一點，讓亮點壓住邊緣 */ const t = edt(M, W, H); for (const c of components(M, W, H)) if (!c.label && !c.edge) { let m = 0; for (const p of c.px) m = Math.max(m, t[p]); if (m < .42 * ppm) for (const p of c.px) M[p] = 1; } /* 小到繡不出來的反光直接補滿 */ const G = outlineOf(M, W, H, Math.max(1, Math.round(.08 * ppm))); if (G.length) fills.push({ color, ink: true, rings: G.flat(), groups: G.map(g => g.length) }); }
    for (const c of S2) {
      const id = p => Math.floor(p[1]) * W + Math.floor(p[0]), q = c.pts[c.pts.length >> 1]; if (kind[id(q)] !== a || faint(c)) continue; const deep = c.pts.map(p => lay[id(p)]), cut = deep.some(Boolean); /* 已經整塊填滿的地方不再疊線 */ let run = [], out = []; if (!cut) out = [c]; else { c.pts.forEach((p, i) => { if (!deep[i]) run.push(p); else if (run.length) { out.push(run); run = []; } }); if (run.length) out.push(run); out = out.map(pts => ({ pts, closed: false, free: [c.free[0] && pts[0] === c.pts[0], c.free[1] && pts[pts.length - 1] === c.pts[c.pts.length - 1]] })); }
      for (const o of out) { const r = o.pts.reduce((s, p) => s + p[2], 0) / o.pts.length; const G = kin.get(c) || (o.pts.length < 5 * ppm ? { w: mm(o.pts), k: slim[id(q)] } : null), w = G ? G.w : mm(o.pts), tiny = !!(G ? G.k : slim[id(q)]), thin = tiny || (G ? w < (G.many ? Math.min(.72, usual * 2 / ppm) : Math.min(.6, usual * 1.6 / ppm)) : !cut && w < (loose[id(q)] ? Math.min(.68, usual * 1.9 / ppm) : Math.min(.56, usual * 1.5 / ppm))); if ((o.pts.length + (o.free[0] ? r : 0) + (o.free[1] ? r : 0)) / ppm < (slim[id(q)] ? .35 : thin ? Math.min(.6, opt.minLen) : opt.minLen) || o.pts.length < 3) continue;
        if (thin) { // 比繡線粗不了多少的線用細線繡，硬做成緞面會變粗、字會糊；0.5 mm 以上的並排走三趟，粗細才夠
          const [A, B] = rails(o, ppm, .26 * ppm), M = A.map((p, i) => [(p[0] + B[i][0]) / 2, (p[1] + B[i][1]) / 2]), h = tiny || w < .5 ? 0 : Math.max(.16, Math.min(.2, (w - .3) / 2)) * ppm; if (!h) put(a, 'thin', M, o, c, w); else { const at = k => M.map((p, i) => { const l = Math.hypot(A[i][0] - p[0], A[i][1] - p[1]) || 1; return [p[0] + (A[i][0] - p[0]) / l * h * k, p[1] + (A[i][1] - p[1]) / l * h * k]; }); put(a, 'bold', [...at(1), ...at(-1).reverse(), ...at(0)], o, c, w /* 兩邊相距 0.3 mm 以上，折返那一針才不會被省略 */); } continue; } put(a, 'rails', rails(o, ppm, .26 * ppm), o, c, w); }
    }
  }
  const extra = [...marks, ...nubs].filter(o => { let k = 0; for (const p of o.pts) k += lay[Math.floor(p[1]) * W + Math.floor(p[0])]; return k < o.pts.length * .5 /* 已經是整塊深色的地方不用再畫 */ && !(half && loose[spot(o)]); });
  for (const o of extra) { const [A, B] = rails(o, ppm, .26 * ppm); lines.push({ ink: rgb[0][0] ? 0 : 1, type: 'thin', path: A.map((p, i) => [(p[0] + B[i][0]) / 2, (p[1] + B[i][1]) / 2]), pts: o.pts, free: o.free, closed: false, w: mm(o.pts), bg: false }); }
  strokes.push(...lineOrder(lines, { W, H, ppm, at, nb, bare: opt.removeBg, seq, sideOf, ahead, rear, stepAt: p => p < 0 || at[p] === NONE ? -1 : at[p], front: opt.front }).map(g => ({ ...g, color: hex(rgb[g.ink]) })));
  if (!fills.length && !strokes.length) throw new Error('沒有找到可以刺繡的圖案。'); let light = null;
  if (eyes) { const G = outlineOf(shine, W, H, Math.max(1, Math.round(.06 * ppm))), s = [0, 0, 0, 0], q = edt(shine.map(v => 1 - v), W, H); for (let i = 0; i < N; i++) if (shine[i] && q[i] > .15 * ppm) { s[0]++; for (let k = 0; k < 3; k++) s[k + 1] += d[i * 4 + k]; } if (G.length && s[0]) { const m = [1, 2, 3].map(k => s[k] / s[0]), c = lab(...m.map(Math.round)); let color = hex(s), b = 100; C.forEach((e, k) => { const v = d2(c, e); if (v < b) { b = v; color = tint[k]; } }); light = { color, rings: G.flat(), groups: G.map(g => g.length) }; } }
  return { fills, strokes, light };
}
/** 平坦面積比例高、又有深色線的圖，較適合插畫模式 */
function looksDrawn(data, W, H) { let n = 0, f = 0, k = 0; for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 2; x += 2) { const i = (y * W + x) * 4; if (data[i + 3] < 128) continue; n++; let m = 0; for (const o of [8, W * 8]) for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(data[i + c] - data[i + c + o] || 0)); if (m < 8) f++; if (data[i] + data[i + 1] + data[i + 2] < 210) k++; } return n > 0 && f / n > .55 && k / n > .01 && k / n < .4; }
/** 灰階照片 → 振幅隨深淺變化的來回線。w,h,row 為 mm；回傳多條折線，每點就是一針 */
function lines(data, W, H, w, h, opt) {
  const N = W * H, T = new Float32Array(N), v = []; const on = i => data[i * 4 + 3] >= 128 && (!opt.mask || opt.mask[i]);
  for (let i = 0; i < N; i++) { T[i] = .299 * data[i * 4] + .587 * data[i * 4 + 1] + .114 * data[i * 4 + 2]; if (on(i)) v.push(T[i]); } if (v.length < 20) throw new Error('可轉換的範圍太小');
  v.sort((a, b) => a - b); const lo = v[Math.floor(v.length * .02)], hi = Math.max(lo + 20, v[Math.floor(v.length * .97)]), rad = Math.max(0, Math.round(opt.row / 5 * W / w));
  const dark = (x, y) => { const cx = Math.round(x / w * W - .5), cy = Math.round(y / h * H - .5); let s = 0, n = 0; for (let j = cy - rad; j <= cy + rad; j++) for (let i = cx - rad; i <= cx + rad; i++) if (i >= 0 && j >= 0 && i < W && j < H && on(j * W + i)) { s += T[j * W + i]; n++; } if (!n) return 0; const m = s / n; let a = 0, b = v.length; while (a < b) { const q = (a + b) >> 1; if (v[q] < m) a = q + 1; else b = q; } // 一半線性、一半依排名，拉開中間調
    const k = .5 * Math.max(0, Math.min(1, (hi - m) / (hi - lo))) + .5 * (1 - a / v.length); return Math.max(0, Math.min(1, (k - .12) / .76)) ** 1.25; };
  let out = [], cur = null, dir = 1;
  for (let y = opt.row / 2; y < h; y += opt.row, dir = -dir) {
    let x = 0, side = 1; cur = null; const at = p => dir > 0 ? p : w - p;
    while (x <= w) {
      const X = at(x), k = dark(X, y); if (k < .05) { x += .4; continue; }
      const p = [X, y + side * opt.row / 2 * 1.15 * k ** .7], l = cur && cur[cur.length - 1], d = l ? Math.hypot(l[0] - p[0], l[1] - p[1]) : Infinity;
      if (d > 6) { cur = [p]; out.push(cur); } else { const n = Math.ceil(d / 3); for (let i = 1; i <= n; i++) cur.push([l[0] + (p[0] - l[0]) * i / n, l[1] + (p[1] - l[1]) * i / n]); } // 短空白直接帶線，長空白才剪線
      side = -side; x += .3 + 1.1 * (1 - k) ** 1.6;
    }
  }
  // 就近串接相鄰列的線段，近的直接帶過去，減少剪線
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), rest = out.filter(p => D(p[0], p[p.length - 1]) > 2.5), R = []; cur = null;
  while (rest.length) {
    let b = 0, bd = Infinity, rev = false; const c = cur ? cur[cur.length - 1] : [0, 0]; rest.forEach((p, i) => { const e = D(p[0], c), f = D(p[p.length - 1], c); if (Math.min(e, f) < bd) { bd = Math.min(e, f); b = i; rev = f < e; } });
    const p = rest.splice(b, 1)[0]; if (rev) p.reverse(); if (cur && bd <= 5) { const n = Math.ceil(bd / 2.5); for (let i = 1; i < n; i++) cur.push([c[0] + (p[0][0] - c[0]) * i / n, c[1] + (p[0][1] - c[1]) * i / n]); for (const q of p) cur.push(q); } else { cur = p; R.push(cur); }
  }
  return R.map(pts => ({ closed: false, pts }));
}
/** 十字繡：每格取一個代表色。opt:{colors, removeBg, mask}；W、H 為格數，回傳各色的直角外框 */
function crossGrid(d, W, H, opt) {
  const N = W * H, on = i => d[i * 4 + 3] >= 128 && (!opt.mask || opt.mask[i]), col = i => lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), P = []; for (let i = 0; i < N; i++) if (on(i)) P.push(col(i)); if (P.length < 4) throw new Error('可轉換的範圍太小'); const C = kmeans(P, opt.colors), L = new Uint8Array(N).fill(NONE);
  for (let i = 0; i < N; i++) if (on(i)) { const c = col(i); let b = 0, m = Infinity; C.forEach((q, k) => { const e = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (e < m) { m = e; b = k; } }); L[i] = b; } if (opt.removeBg) dropBg(L, W, H);
  return C.map((_, k) => { const s = [0, 0, 0, 0], E = new Map(), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && L[y * W + x] === k, add = (a, b, c, e) => { const q = a + ',' + b; if (!E.has(q)) E.set(q, []); E.get(q).push([c, e]); }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) { const i = (y * W + x) * 4; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; if (!at(x, y - 1)) add(x, y, x + 1, y); if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!at(x - 1, y)) add(x, y + 1, x, y); }
    const rings = []; for (const [q0, V] of E) while (V.length) { const pts = []; let q = q0; while (E.get(q) && E.get(q).length) { const p = E.get(q).pop(); pts.push(p); q = p.join(','); } const R = pts.filter((p, i) => { const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); }); rings.push({ closed: true, pts: R }); }
    return { n: s[3], color: '#' + s.slice(0, 3).map(v => Math.round(v / (s[3] || 1)).toString(16).padStart(2, '0')).join(''), rings }; }).filter(s => s.n).sort((a, b) => b.n - a.n);
}
/** 素色背景裡的主角在哪裡。bg＝四周大多是同一個顏色；x0…y1 是主角的範圍（0–1） */
function subject(d, W, H) {
  const N = W * H, st = Math.max(1, Math.round(Math.max(W, H) / 500)), w = Math.ceil(W / st), h = Math.ceil(H / st), n = w * h, C = new Array(n), on = new Uint8Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.min(H - 1, y * st) * W + Math.min(W - 1, x * st)) * 4; on[y * w + x] = d[i + 3] >= 128 ? 1 : 0; C[y * w + x] = lab(d[i], d[i + 1], d[i + 2]); }
  const E = []; for (let i = 0; i < n; i++) { const x = i % w; if (!x || x === w - 1 || i < w || i >= n - w) E.push(i); } const near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 < 64, clear = E.filter(i => !on[i]).length / E.length, V = E.filter(i => on[i]); let c = null, m = 0; for (let k = 0; k < V.length; k += Math.max(1, V.length >> 6)) { const s = V.reduce((t, i) => t + near(C[i], C[V[k]]), 0); if (s > m) { m = s; c = C[V[k]]; } }
  const share = clear + m / E.length, full = { bg: false, share, x0: 0, y0: 0, x1: 1, y1: 1 }; if (share < .7) return full; const B = new Uint8Array(n), q = []; const go = i => { if (!B[i] && (!on[i] || c && near(C[i], c))) { B[i] = 1; q.push(i); } }; E.forEach(go); while (q.length) { const i = q.pop(), x = i % w; if (x) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < n - w) go(i + w); }
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (const k of components(B.map(v => v ? NONE : 1), w, h)) { if (k.label === NONE || k.px.length < n * 2e-5 + 3) continue; for (const p of k.px) { const x = p % w, y = Math.floor(p / w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } if (x1 - x0 < 4 || y1 - y0 < 4) return full; return { bg: true, share, x0: x0 / w, y0: y0 / h, x1: (x1 + 1) / w, y1: (y1 + 1) / h };
}
/** 影片截圖常有由上到下的暗影，會把一塊白色切成好幾段。大家一起變暗才算暗影；回傳校正後的圖，沒有就回傳 null */
function relight(d, W, H) {
  const st = Math.max(2, Math.round(H / 60)), sx = Math.max(1, Math.round(W / 300)), ok = (a, b) => { for (let k = 0; k < 3; k++) if (Math.abs(d[a + k] - d[b + k]) > 26) return false; return d[a + 3] > 127 && d[b + 3] > 127 && d[a] + d[a + 1] + d[a + 2] > 240; }, R = [1]; let bad = 0, all = 0;
  for (let y = 0; y + st < H; y += st) { const v = []; for (let x = 0; x < W; x += sx) { const a = (y * W + x) * 4, b = a + st * W * 4, m = a + (st >> 1) * W * 4; if (ok(a, b) && ok(a, m) && ok(m, b)) v.push((d[b] + d[b + 1] + d[b + 2]) / (d[a] + d[a + 1] + d[a + 2])); } if (v.length < W / sx * .12) { R.push(1); continue; } v.sort((a, b) => a - b); const q = v[v.length >> 1]; R.push(q); if (Math.abs(q - 1) > .004) { all += v.length; bad += v.filter(t => (t - 1) * (q - 1) <= 0 || Math.abs(t - q) > .022).length; } }
  const c = [1]; for (let i = 1; i < R.length; i++) c.push(c[i - 1] * R[i]); const top = Math.max(...c), s = c.map((_, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(c.length - 1, i + 2); j++) { t += c[j]; n++; } return t / n / top; }); if (Math.min(...s) > .93 || bad > all * .3) return null;
  const o = new Uint8ClampedArray(d); for (let y = 0; y < H; y++) { const t = Math.min(s.length - 1, y / st), i = Math.floor(t), k = 1 / Math.max(.4, s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (t - i)); for (let x = 0; x < W; x++) { const p = (y * W + x) * 4; const w = Math.max(0, Math.min(1, (Math.max(d[p], d[p + 1], d[p + 2]) - 60) / 60)), m = 1 + (k - 1) * w; /* 深色線本來就暗，提亮會變成另一種線色 */ for (let q = 0; q < 3; q++) o[p + q] = d[p + q] * m; } } return o;
}
/** 熱鬧背景裡的主角：前景人物的外框線比背景的線粗。回傳 {on(每像素 1＝主角), share, x0…y1} 或 null */
function figure(d0, W0, H0) {
  const k = Math.max(1, Math.max(W0, H0) / 840), W = Math.round(W0 / k), H = Math.round(H0 / k), N = W * H, L = new Float32Array(N), u = Math.max(W, H) / 840;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let j = Math.floor(y * k); j < Math.max(Math.floor(y * k) + 1, Math.floor((y + 1) * k)) && j < H0; j++) for (let i = Math.floor(x * k); i < Math.max(Math.floor(x * k) + 1, Math.floor((x + 1) * k)) && i < W0; i++) { const p = (j * W0 + i) * 4; if (d0[p + 3] < 128) return null; s += lab(d0[p], d0[p + 1], d0[p + 2])[0]; n++; } L[y * W + x] = n ? s / n : 100; }
  const srt = L.slice().sort(), dark = srt[Math.floor(N * .015)]; if (dark > 45) return null; const hi = boxBlur(maxFilter(L, W, H, Math.round(11 * u)), W, H, Math.round(5 * u)), ink = Uint8Array.from(L, (v, i) => v < dark + .5 * (Math.max(hi[i], dark + 40) - dark) ? 1 : 0), D = edt(ink.map(v => 1 - v), W, H), S2 = strokesOf(ink, D, W, H, 9 * u).filter(c => c.pts.length > 14 * u);
  // 長線的粗細分成兩群：粗的是主角外框
  const w = []; for (const c of S2) for (const p of c.pts) w.push(p[2]); if (w.length < 200 * u) return null; w.sort((a, b) => a - b); const lim2 = w[Math.floor(w.length * .97)], v = w.map(q => Math.min(q, lim2)), sum = v.reduce((a, b) => a + b, 0); let t = 0, best = 0, cut = 0; for (let i = 0; i < v.length - 1; i++) { t += v[i]; const n = i + 1, m = v.length - n, g = n * m * (t / n - (sum - t) / m) ** 2; if (v[i + 1] > v[i] && g > best) { best = g; cut = (v[i] + v[i + 1]) / 2; } }
  const thin = v.filter(q => q < cut), fat = v.filter(q => q >= cut), av = a => a.reduce((p, q) => p + q, 0) / (a.length || 1); if (thin.length < v.length * .12 || fat.length < v.length * .12 || av(fat) < av(thin) * 1.6) return null;
  const T = new Uint8Array(N), run = Math.round(9 * u); for (const c of S2) { const P = c.pts, F = P.map((_, i) => { let a = 0, n = 0; for (let j = Math.max(0, i - run); j <= Math.min(P.length - 1, i + run); j++) { a += Math.min(P[j][2], lim2); n++; } return a / n >= cut; }); let i = 0; while (i < P.length) { let j = i; while (j < P.length && F[j] === F[i]) j++; if (F[i] && j - i > 18 * u) for (let q = i; q < j; q++) { const [x, y, r] = P[q], R = Math.min(r + 1, lim2 + 1); for (let b = Math.floor(-R); b <= R; b++) for (let a = Math.floor(-R); a <= R; a++) { const X = Math.floor(x + a), Y = Math.floor(y + b); if (a * a + b * b <= R * R && X >= 0 && Y >= 0 && X < W && Y < H) T[Y * W + X] = 1; } } i = j; } }
  // 外框的小缺口（耳朵與頭之間）先堵起來再分區：占住圖片角落的是背景，中間最大的是主角
  const far = edt(T, W, H), own = new Int8Array(N).fill(-1), corner = new Set([0, W - 1, N - W, N - 1]); let G = null, hero = -1;
  for (const gap of [8, 10, 12, 15, 18]) { // 缺口大一點的圖，堵的範圍也大一點
    G = components(far.map(q => q > gap * u ? 1 : 0), W, H).filter(c => c.label); if (G.length < 2) continue; const mass = G.map(c => { let m = 0; for (const p of c.px) { const x = (p % W) / W - .5, y = Math.floor(p / W) / H - .5; m += Math.max(0, 1 - 2 * Math.hypot(x, y)); } return m; }), inner = mass.map((m, i) => G[i].px.some(p => corner.has(p)) ? 0 : m), top = Math.max(...inner); if (top > Math.max(...mass) * .4) { hero = inner.indexOf(top); break; }
  }
  if (hero < 0) return null;
  let q = []; G.forEach((c, i) => { const side = i !== hero && c.px.some(p => corner.has(p)) ? 0 : 1; for (const p of c.px) { own[p] = side; q.push(p); } }); if (!q.some(p => !own[p])) return null;
  const nbr = p => { const x = p % W; return [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W].filter(j => j >= 0 && j < N); }; while (q.length) { const nx = []; for (const p of q) for (const j of nbr(p)) if (own[j] < 0 && !T[j]) { own[j] = own[p]; nx.push(j); } q = nx; }
  for (const c of components(own.map(v => v < 0 ? 1 : 0), W, H)) if (c.label) { const near = c.px.some(p => nbr(p).some(j => own[j] === 1)); for (const p of c.px) own[p] = near ? 1 : 0; }
  // 只留和主角相連的，補掉小洞、去掉毛邊
  let M = Uint8Array.from(own, v => v === 1 ? 1 : 0); M = Uint8Array.from(boxBlur(boxBlur(Float32Array.from(M), W, H, Math.round(2 * u)), W, H, Math.round(2 * u)), v => v > .5 ? 1 : 0); const B = components(M, W, H), h0 = G[hero].px[G[hero].px.length >> 1]; let area = 0; for (const c of B) if (c.label ? !c.px.includes(h0) && c.px.length < N * .01 : !c.edge && c.px.length < N * .004) for (const p of c.px) M[p] = 1 - c.label; for (const m of M) area += m; if (area < N * .08 || area > N * .88) return null;
  const on = new Uint8Array(W0 * H0); let x0 = W0, y0 = H0, x1 = -1, y1 = -1; const f2 = Float32Array.from(M), g2 = boxBlur(f2, W, H, 1); for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) { const X = Math.max(0, Math.min(W - 1.001, (x + .5) / k - .5)), Y = Math.max(0, Math.min(H - 1.001, (y + .5) / k - .5)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, p = j * W + i, v = (g2[p] * (1 - a) + g2[p + 1] * a) * (1 - b) + (g2[p + W] * (1 - a) + g2[p + W + 1] * a) * b; if (v > .5) { on[y * W0 + x] = 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  return { on, share: area / N, x0: x0 / W0, y0: y0 / H0, x1: (x1 + 1) / W0, y1: (y1 + 1) / H0 };
}
const API = { kmeans, components, edt, maxFilter, relight, figure, subject, crossGrid, segment, cartoon, looksDrawn, lab, lines, flatten };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Photo = API;
})(typeof self !== 'undefined' ? self : this);
