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
function outlineOf(M, W, H, r) { let A = Float32Array.from(M, v => v ? 255 : 0); A = boxBlur(boxBlur(A, W, H, r), W, H, r); return S.parts(S.trace(A, W, H, .5).filter(p => p.length > 2).map(p => ({ closed: true, pts: p.map(q => [q[0] + .5, q[1] + .5]) }))); }
/** 標籤圖 → 由下往上疊的完整色塊：下層在上層底下鋪滿（小於 holeMm2 的洞）並多延伸一點，不會露縫也不必繞路 */
function plates(L, W, H, ppm, colors, bg, top, holeMm2, hollow) {
  const N = W * H, area = new Map(); for (const v of L) if (v < INK) area.set(v, (area.get(v) || 0) + 1); const order = [...area.keys()].sort((a, b) => (b === bg) - (a === bg) || area.get(b) - area.get(a)), rank = new Uint8Array(256); order.forEach((k, i) => { rank[k] = i + 1; }); const out = [];
  for (const k of order) {
    const M = Uint8Array.from(L, (v, i) => v === k && !(hollow && hollow[i]) ? 1 : 0), ok = i => !(hollow && hollow[i]) && (top && top[i] || L[i] < INK && rank[L[i]] > rank[k]), t = edt(M, W, H), O = Uint8Array.from(M, (v, i) => v || t[i] <= .35 * ppm && ok(i) ? 1 : 0);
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
function strokesOf(ink, D, W, H, ppm) {
  const { A, nb, L } = skeleton(ink, W, H), deg = i => { let b = 0; for (const n of nb) b += A[i + n]; return b; }, J = new Int32Array(W * H).fill(-1), nodes = [], rad = i => Math.max(.5, D[i] - .5), P = i => [i % W + .5, Math.floor(i / W) + .5, rad(i)];
  const isJ = new Uint8Array(W * H); for (const i of L) if (deg(i) > 2) isJ[i] = 1;
  for (const i of L) if (isJ[i] && J[i] < 0) { const st = [i], px = []; J[i] = nodes.length; while (st.length) { const p = st.pop(); px.push(p); for (const n of nb) if (isJ[p + n] && J[p + n] < 0) { J[p + n] = nodes.length; st.push(p + n); } } const c = px.map(P), m = k => c.reduce((s, q) => s + q[k], 0) / c.length; nodes.push([m(0), m(1), Math.max(...c.map(q => q[2]))]); }
  const seen = new Uint8Array(W * H); let C = []; const free = i => { const o = []; for (const n of nb) if (A[i + n] && !isJ[i + n]) o.push(i + n); return o; }, at = (i, no) => { for (const n of nb) if (J[i + n] >= 0 && J[i + n] !== no) return J[i + n]; return -1; };
  const walk = (s, loop) => { const px = [s]; seen[s] = 1; let p = s; for (;;) { const q = free(p).find(k => !seen[k]); if (q === undefined) break; seen[q] = 1; px.push(q); p = q; } const a = loop ? -1 : at(s), b = loop ? -1 : px.length > 1 ? at(p) : a < 0 ? -1 : at(p, a); C.push({ pts: px.map(P), a, b, closed: loop && px.length > 6 }); };
  for (const i of L) if (!isJ[i] && !seen[i] && free(i).length < 2) walk(i, false); for (const i of L) if (!isJ[i] && !seen[i]) walk(i, true);
  for (let t = 0; t < 2; t++) C = C.filter(c => { const e = c.a >= 0 ? c.b < 0 ? c.a : -1 : c.b; return c.closed || e < 0 || c.pts.length + (c.a < 0 ? c.pts[0] : c.pts[c.pts.length - 1])[2] > nodes[e][2] * 1.5 + .1 * ppm; }); // 毛刺
  nodes.forEach((n, k) => {
    for (;;) {
      const E = []; for (const c of C) { if (c.closed) continue; const v = f => { const q = c.pts[Math.min(c.pts.length - 1, Math.round(.7 * ppm))], z = c.pts[Math.max(0, c.pts.length - 1 - Math.round(.7 * ppm))], p = f ? q : z, l = Math.hypot(p[0] - n[0], p[1] - n[1]) || 1; return [(p[0] - n[0]) / l, (p[1] - n[1]) / l]; }; if (c.a === k) E.push({ c, head: true, v: v(true) }); if (c.b === k) E.push({ c, head: false, v: v(false) }); }
      if (E.length < 2) break; let b = null, m = E.length === 2 ? 1.1 : -.5; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const d = E[i].v[0] * E[j].v[0] + E[i].v[1] * E[j].v[1]; if (d < m) { m = d; b = [E[i], E[j]]; } } if (!b) break;
      const [p, q] = b; if (p.c === q.c) { p.c.pts.push(n.slice()); p.c.closed = true; p.c.a = p.c.b = -1; continue; }
      const X = p.head ? p.c.pts.slice().reverse() : p.c.pts, Y = q.head ? q.c.pts : q.c.pts.slice().reverse(); C = C.filter(c => c !== p.c && c !== q.c); C.push({ pts: [...X, n.slice(), ...Y], a: p.head ? p.c.b : p.c.a, b: q.head ? q.c.b : q.c.a, closed: false });
    }
  });
  return C.map(c => ({ closed: c.closed, free: [c.a < 0, c.b < 0], pts: [...(c.a >= 0 ? [nodes[c.a].slice()] : []), ...c.pts, ...(c.b >= 0 ? [nodes[c.b].slice()] : [])] }));
}
/** 筆畫 → 兩條邊線；座標仍為像素 */
function rails(c, ppm, minR) {
  let P = c.pts; if (c.closed) P = [...P, ...P.slice(0, Math.min(P.length, Math.round(.6 * ppm)))]; const n0 = P.length;
  const sm = (w, ks) => { const O = P.map(p => p.slice()); for (let i = 0; i < P.length; i++) { const k = Math.min(w, i, P.length - 1 - i); if (k < 1 && ks[0] !== 2) continue; const a = ks[0] === 2 ? Math.max(0, i - w) : i - k, b = ks[0] === 2 ? Math.min(P.length - 1, i + w) : i + k; for (const q of ks) { let s = 0; for (let j = a; j <= b; j++) s += P[j][q]; O[i][q] = s / (b - a + 1); } } P = O; };
  const w = Math.max(1, Math.round(.22 * ppm)); sm(w, [0, 1]); sm(w, [0, 1]); sm(w, [2]);
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const T = cum[n0 - 1], m = Math.max(2, Math.round(T / (.25 * ppm))), Q = []; let j = 0;
  for (let i = 0; i <= m; i++) { const t = T * i / m; while (j < P.length - 2 && cum[j + 1] < t) j++; const u = (t - cum[j]) / (cum[j + 1] - cum[j] || 1); Q.push(P[j].map((v, k) => v + ((P[j + 1] || P[j])[k] - v) * u)); }
  const ext = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, e = a[2] * .75; return [a[0] + (a[0] - b[0]) / l * e, a[1] + (a[1] - b[1]) / l * e, a[2] * .6]; }; if (!c.closed) { const h = ext(Q[0], Q[Math.min(2, Q.length - 1)]), t = ext(Q[Q.length - 1], Q[Math.max(0, Q.length - 3)]); if (c.free[0]) Q.unshift(h); if (c.free[1]) Q.push(t); }
  const A = [], B = []; Q.forEach((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = Math.max(minR, p[2] - .2 * ppm), nx = -(b[1] - a[1]) / l * r, ny = (b[0] - a[0]) / l * r; A.push([p[0] + nx, p[1] + ny]); B.push([p[0] - nx, p[1] - ny]); }); return [A, B];
}
/** 有清楚深色輪廓線的圖。opt:{colors, ppm(每 mm 像素), minMm2, minLen(mm), removeBg, mask}
 *  回傳 {fills:[{color,rings,groups}], strokes:[{color,rails:[[A,B]…]}]} */
function cartoon(data, W, H, opt) {
  const N = W * H, ppm = opt.ppm, d = flatten(data, W, H, Math.max(1, Math.round(ppm * .1))), on = i => d[i * 4 + 3] >= 128 && (!opt.mask || opt.mask[i]), Lb = [0, 1, 2].map(() => new Float32Array(N)), cnt = []; let any = 0;
  for (let i = 0; i < N; i++) if (on(i)) { const q = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); Lb[0][i] = q[0]; Lb[1][i] = q[1]; Lb[2][i] = q[2]; any++; if (i % 7 === 0) cnt.push(q[0]); } if (any < 50) throw new Error('可轉換的範圍太小');
  const col = i => [Lb[0][i], Lb[1][i], Lb[2][i]], d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // 1. 輪廓線：比周圍暗很多的地方，門檻取深淺的中間，線寬才準
  cnt.sort((a, b) => a - b); const dark = cnt[Math.floor(cnt.length * .015)], around = boxBlur(maxFilter(Lb[0], W, H, Math.round(1.2 * ppm)), W, H, Math.round(.5 * ppm)); let ink = new Uint8Array(N);
  if (dark < 45) { for (let i = 0; i < N; i++) if (on(i)) ink[i] = Lb[0][i] < dark + .46 * (Math.max(around[i], dark + 40) - dark) ? 1 : 0; const s = boxBlur(ink, W, H, Math.max(1, Math.round(.05 * ppm))); for (let i = 0; i < N; i++) ink[i] = s[i] > .5 && on(i) ? 1 : 0; }
  for (const c of components(ink, W, H)) if (c.px.length < (c.label ? .25 : .06) * ppm * ppm) for (const p of c.px) if (on(p)) ink[p] = 1 - c.label;
  // 2. 其餘部分分色：只用平坦處取色，邊緣的混色不會變成多餘的線色
  const f = Math.max(1, Math.round(.18 * ppm)), far = edt(ink, W, H), flat = i => { const x = i % W, y = (i - x) / W; if (far[i] <= f + 1) return false; const c = col(i); for (const [a, b] of [[f, 0], [-f, 0], [0, f], [0, -f]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (!on(j) || d2(c, col(j)) > 25) return false; } return true; };
  const F = new Uint8Array(N), idx = []; for (let i = 0; i < N; i++) if (on(i) && !ink[i] && flat(i)) { F[i] = 1; idx.push(i); } const smp = [], step = Math.max(1, Math.floor(idx.length / 16000)); for (let i = 0; i < idx.length; i += step) smp.push(col(idx[i]));
  if (smp.length < 20) for (let i = 0; i < N; i += Math.max(1, N / 8000 | 0)) if (on(i) && !ink[i]) smp.push(col(i)); const C = smp.length ? kmeans(smp, Math.max(1, opt.colors - 1)) : [];
  const near = c => { let b = 0, m = Infinity; C.forEach((q, k) => { const e = d2(c, q); if (e < m) { m = e; b = k; } }); return [b, m]; }, L = new Uint8Array(N).fill(NONE); for (let i = 0; i < N; i++) if (ink[i]) L[i] = INK; else if (F[i]) L[i] = near(col(i))[0];
  const nbr = i => { const x = i % W, o = []; if (x) o.push(i - 1); if (x < W - 1) o.push(i + 1); if (i >= W) o.push(i - W); if (i < N - W) o.push(i + W); return o; };
  const grow = (ok, pick, max) => { let fr = []; const q = new Uint8Array(N); for (let i = 0; i < N; i++) if (ok(i) && nbr(i).some(j => L[j] < INK)) { fr.push(i); q[i] = 1; } for (let t = 0; fr.length && t < max; t++) { const set = fr.map(i => [i, pick(i, [...new Set(nbr(i).map(j => L[j]).filter(v => v < INK))])]); for (const [i, v] of set) L[i] = v; const nx = []; for (const i of fr) for (const j of nbr(i)) if (!q[j] && ok(j)) { q[j] = 1; nx.push(j); } fr = nx; } };
  grow(i => on(i) && L[i] === NONE, (i, V) => { const c = col(i); let b = V[0], m = Infinity; for (const v of V) { const e = d2(c, C[v]); if (e < m) { m = e; b = v; } } const [n, e] = near(c); return m > 400 && e < 100 ? n : b; }, 1e4); for (let i = 0; i < N; i++) if (on(i) && L[i] === NONE && C.length) L[i] = near(col(i))[0];
  for (const c of components(L, W, H)) if (c.label < INK && c.px.length < .18 * ppm * ppm && c.px.every(p => nbr(p).every(j => L[j] === c.label || L[j] === INK))) for (const p of c.px) { L[p] = INK; ink[p] = 1; } 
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
    if (q.some(Boolean)) { const t = edt(q, W, H), O = Uint8Array.from(E, (v, i) => v && t[i] <= R + .3 * ppm ? 1 : 0); for (const c of components(O, W, H)) if (c.label) { let k = 0; for (const p of c.px) k += ink[p]; if (k > c.px.length * .66) for (const p of c.px) if (ink[p]) lay[p] = 1; } } }
  for (let i = 0; i < N; i++) if (lay[i] && !ink[i]) lay[i] = 0;
  { const own = new Int32Array(N), G = components(ink, W, H); for (const c of G) if (c.label) for (const p of c.px) own[p] = c.px.length; for (const c of components(lay, W, H)) if (c.label && c.px.length < Math.PI * (2.4 * usual) ** 2 && own[c.px[0]] > c.px.length * 2.5) for (const p of c.px) lay[p] = 0; } /* 線條交會處的小鼓包仍當線 */ grow(i => L[i] === INK, (i, V) => V[0], Math.round(1.1 * ppm)); for (let i = 0; i < N; i++) if (L[i] === INK) L[i] = NONE;
  smoothLabels(L, W, H, Math.round(.3 * ppm)); for (let i = 0; i < N; i++) if (lay[i] && D[i] > .45 * ppm) L[i] = NONE; if (opt.removeBg) dropBg(L, W, H);
  // 眼睛：接近圓形、裡面有反光的深色塊。底下的顏色鏤空，反光另外成為最後才繡的亮點
  const hollow = new Uint8Array(N), shine = new Uint8Array(N); let eyes = 0;
  if (opt.eyes) { const E = Uint8Array.from(lay), id = new Int32Array(N).fill(-1); for (const c of components(lay, W, H)) if (!c.label && !c.edge) for (const p of c.px) E[p] = 1;
    for (const c of components(E, W, H)) { if (!c.label || c.px.length < 6 * ppm * ppm) continue; let x = 0, y = 0, r = 0; for (const p of c.px) { x += p % W; y += Math.floor(p / W); } x /= c.px.length; y /= c.px.length; for (const p of c.px) r = Math.max(r, (p % W - x) ** 2 + (Math.floor(p / W) - y) ** 2); const lit = c.px.filter(p => !lay[p]).length; if (c.px.length / (Math.PI * r) < .8 || lit < .4 * ppm * ppm || lit > c.px.length * .6) continue; eyes++; for (const p of c.px) id[p] = 1; }
    if (eyes) { const t = edt(id.map(v => v < 0 ? 1 : 0), W, H); for (let i = 0; i < N; i++) if (id[i] > 0) { if (t[i] > .6 * ppm) hollow[i] = 1; if (!lay[i]) shine[i] = 1; } const q = edt(shine.map(v => 1 - v), W, H); for (const c of components(shine, W, H)) if (c.label) { let m = 0; for (const p of c.px) m = Math.max(m, q[p]); if (m < .3 * ppm) for (const p of c.px) { shine[p] = 0; lay[p] = 1; } } } }
  // 3. 線：粗的當色塊，細的走中心線
  const main = [0, 0, 0, 0], comps = components(ink, W, H).filter(c => c.label), tone = c => { const m = Math.max(...c.px.map(p => D[p]).slice(0, 5e4).reduce((a, v) => v > a[0] ? [v] : a, [0])), s = [0, 0, 0, 0, 0, 0, 0]; for (const p of c.px) if (D[p] >= m * .7) { const q = col(p); s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; s[3]++; s[4] += d[p * 4]; s[5] += d[p * 4 + 1]; s[6] += d[p * 4 + 2]; } return s; }, T = comps.map(tone);
  for (const t of T) for (let k = 0; k < 4; k++) main[k] += t[k]; const mid = main.map(v => v / (main[3] || 1)), alt = T.map(t => d2([t[0] / t[3], t[1] / t[3], t[2] / t[3]], mid) > 420 ? 1 : 0), kind = new Uint8Array(N), rgb = [[0, 0, 0, 0], [0, 0, 0, 0]]; comps.forEach((c, i) => { for (const p of c.px) kind[p] = alt[i]; T[i].slice(3).forEach((v, k) => { rgb[alt[i]][k] += v; }); });
  const hex = q => '#' + [1, 2, 3].map(k => Math.round(q[k] / q[0]).toString(16).padStart(2, '0')).join(''), tint = C.map((_, k) => { const s = [0, 0, 0, 0]; for (const i of idx) if (L[i] === k) { s[0]++; for (let q = 0; q < 3; q++) s[q + 1] += d[i * 4 + q]; } if (s[0] < 10) for (let i = 0; i < N; i++) if (L[i] === k && !ink[i]) { s[0]++; for (let q = 0; q < 3; q++) s[q + 1] += d[i * 4 + q]; } return s[0] ? hex(s) : '#888888'; }), bg = opt.removeBg ? -1 : splitBg(L, W, H, C.length); if (bg >= 0) tint.push(tint[bg]);
  const fills = plates(L, W, H, ppm, tint, bg >= 0 ? C.length : -1, ink, 90, hollow);
  const S2 = strokesOf(ink, D, W, H, ppm), strokes = [];
  for (const a of [0, 1]) {
    if (!rgb[a][0]) continue; const color = hex(rgb[a]), K = new Uint8Array(N).fill(NONE); let n = 0; for (let i = 0; i < N; i++) if (lay[i] && kind[i] === a) { K[i] = 0; n++; } if (n) { const M = K.map(v => v ? 0 : 1); if (eyes) { const s = edt(M, W, H); for (let i = 0; i < N; i++) if (shine[i] && s[i] <= .3 * ppm) M[i] = 1; } /* 洞縮小一點，讓亮點壓住邊緣 */ const t = edt(M, W, H); for (const c of components(M, W, H)) if (!c.label && !c.edge) { let m = 0; for (const p of c.px) m = Math.max(m, t[p]); if (m < .42 * ppm) for (const p of c.px) M[p] = 1; } /* 小到繡不出來的反光直接補滿 */ const G = outlineOf(M, W, H, Math.max(1, Math.round(.08 * ppm))); if (G.length) fills.push({ color, ink: true, rings: G.flat(), groups: G.map(g => g.length) }); }
    const R = []; for (const c of S2) {
      const id = p => Math.floor(p[1]) * W + Math.floor(p[0]), q = c.pts[c.pts.length >> 1]; if (kind[id(q)] !== a) continue; const deep = c.pts.map(p => lay[id(p)]), cut = deep.some(Boolean); /* 已經整塊填滿的地方不再疊線 */ let run = [], out = []; if (!cut) out = [c]; else { c.pts.forEach((p, i) => { if (!deep[i]) run.push(p); else if (run.length) { out.push(run); run = []; } }); if (run.length) out.push(run); out = out.map(pts => ({ pts, closed: false, free: [c.free[0] && pts[0] === c.pts[0], c.free[1] && pts[pts.length - 1] === c.pts[c.pts.length - 1]] })); }
      for (const o of out) { const r = o.pts.reduce((s, p) => s + p[2], 0) / o.pts.length; if ((o.pts.length + (o.free[0] ? r : 0) + (o.free[1] ? r : 0)) / ppm < opt.minLen || o.pts.length < 3) continue; R.push(rails(o, ppm, .26 * ppm)); }
    } if (R.length) strokes.push({ color, rails: R });
  }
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
const API = { crossGrid, segment, cartoon, looksDrawn, lab, lines, flatten };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Photo = API;
})(typeof self !== 'undefined' ? self : this);
