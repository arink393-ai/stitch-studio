/* 向量圖：把從圖片描出來的色塊和線條擬合成平滑曲線，再從曲線打版。
   節點格式和畫圖工具相同：[x, y, 平滑, 進x, 進y, 出x, 出y]，控制桿是相對座標。單位 mm */
(function (root) {
'use strict';
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), r3 = v => Math.round(v * 1000) / 1000;
const lens = P => { const c = [0]; for (let i = 1; i < P.length; i++) c.push(c[i - 1] + dist(P[i], P[i - 1])); return c; };
/** 沿線取 m+1 個等距點 */
function even(P, m) { const c = lens(P), T = c[c.length - 1], o = []; let j = 0; for (let i = 0; i <= m; i++) { const t = T * i / m; while (j < P.length - 2 && c[j + 1] < t) j++; const d = c[j + 1] - c[j], u = d ? (t - c[j]) / d : 0, a = P[j], b = P[j + 1] || a; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); } return o; }
const bez = (B, t) => { const s = 1 - t, a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t; return [a * B[0][0] + b * B[1][0] + c * B[2][0] + d * B[3][0], a * B[0][1] + b * B[1][1] + c * B[2][1] + d * B[3][1]]; };
const unit = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
/** 最小平方擬合一段三次曲線；兩端切線固定 */
function one(P, a, b, u, v, T) {
  const p = P[a], q = P[b], C = [0, 0, 0], X = [0, 0]; for (let i = a; i <= b; i++) { const t = T[i - a], s = 1 - t, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b0 = s * s * s + b1, b3 = t * t * t + b2, A = [u[0] * b1, u[1] * b1], B = [v[0] * b2, v[1] * b2], d = [P[i][0] - p[0] * b0 - q[0] * b3, P[i][1] - p[1] * b0 - q[1] * b3]; C[0] += A[0] * A[0] + A[1] * A[1]; C[1] += A[0] * B[0] + A[1] * B[1]; C[2] += B[0] * B[0] + B[1] * B[1]; X[0] += A[0] * d[0] + A[1] * d[1]; X[1] += B[0] * d[0] + B[1] * d[1]; }
  const D = C[0] * C[2] - C[1] * C[1], l = dist(p, q); let x = D ? (X[0] * C[2] - X[1] * C[1]) / D : 0, y = D ? (C[0] * X[1] - C[1] * X[0]) / D : 0; if (!(x > l * .05 && y > l * .05 && x < l * 3 + .5 && y < l * 3 + .5)) x = y = l / 3;
  return [p, [p[0] + u[0] * x, p[1] + u[1] * x], [q[0] + v[0] * y, q[1] + v[1] * y], q];
}
/** 一段平滑的點列 → 幾段曲線（Schneider 擬合，誤差大就從那裡切開） */
function curves(P, a, b, u, v, tol, k, out) {
  if (b - a < 2) { const l = dist(P[a], P[b]) / 3; out.push([P[a], [P[a][0] + u[0] * l, P[a][1] + u[1] * l], [P[b][0] + v[0] * l, P[b][1] + v[1] * l], P[b]]); return; }
  let T = lens(P.slice(a, b + 1)); { const L = T[T.length - 1] || 1; T = T.map(t => t / L); } let B, m, at;
  for (let r = 0; r < 5; r++) {
    B = one(P, a, b, u, v, T); m = 0; at = (a + b) >> 1; for (let i = a + 1; i < b; i++) { const e = dist(bez(B, T[i - a]), P[i]); if (e > m) { m = e; at = i; } } if (m <= tol) { out.push(B); return; } if (m > tol * 5) break;
    T = T.map((t, i) => { // 牛頓法修正參數
      const s = 1 - t, q = bez(B, t), d = [0, 1].map(k => 3 * (s * s * (B[1][k] - B[0][k]) + 2 * s * t * (B[2][k] - B[1][k]) + t * t * (B[3][k] - B[2][k]))), e = [0, 1].map(k => 6 * (s * (B[2][k] - 2 * B[1][k] + B[0][k]) + t * (B[3][k] - 2 * B[2][k] + B[1][k]))), w = [q[0] - P[a + i][0], q[1] - P[a + i][1]], z = d[0] * d[0] + d[1] * d[1] + w[0] * e[0] + w[1] * e[1]; return z ? Math.max(0, Math.min(1, t - (w[0] * d[0] + w[1] * d[1]) / z)) : t; });
  }
  at = Math.max(a + 1, Math.min(b - 1, at)); const g = Math.max(1, Math.min(k, at - a, b - at)), c = unit([P[at - g][0] - P[at + g][0], P[at - g][1] - P[at + g][1]]); curves(P, a, at, u, c, tol, k, out); curves(P, at, b, [-c[0], -c[1]], v, tol, k, out);
}
/** 折線 → 曲線節點。尖角留著，其餘順順接起來 */
function fit(pts, closed, tol = .06) {
  let P = pts.filter((p, i) => !i || dist(p, pts[i - 1]) > 1e-4).map(p => [p[0], p[1]]); if (closed && P.length > 2 && dist(P[0], P[P.length - 1]) < 1e-4) P.pop(); if (P.length < 2 || closed && P.length < 3) return null;
  if (closed) P.push(P[0].slice()); const L = lens(P)[P.length - 1]; if (L < .3) return null; const n = Math.max(8, Math.round(L / .1)), h = L / n; P = even(P, n); const w = i => closed ? (i % n + n) % n : Math.max(0, Math.min(n, i)), ang = (a, b) => Math.atan2(P[w(b)][1] - P[w(a)][1], P[w(b)][0] - P[w(a)][0]), diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // 尖角：方向在一小段裡就轉了 50 度以上；慢慢轉的小圓弧不算
  const g = Math.max(3, Math.round(Math.min(.6, L / 8) / h)), s = Math.max(1, Math.round(.14 / h)), q = Math.max(s + 1, g >> 1), turn = new Float64Array(n + 1); for (let i = 0; i <= n; i++) if (closed || i > q && i < n - q) { const t = diff(ang(i - g, i - s), ang(i + s, i + g)), z = diff(ang(i - q, i - (s >> 1)), ang(i + (s >> 1), i + q)); if (t > .87 && z > t * .7) turn[i] = t; }
  const K = []; for (let i = 0; i < n + (closed ? 0 : 1); i++) if (turn[i]) { let top = true; for (let k = -g; k <= g && top; k++) { const j = closed ? w(i + k) : i + k; if (j >= 0 && j <= n && j !== i && (turn[j] > turn[i] || turn[j] === turn[i] && k < 0)) top = false; } if (top) K.push(i); }
  if (closed) { const k0 = K.length ? K[0] : 0; P = [...P.slice(k0, n), ...P.slice(0, k0 + 1)].map(p => p.slice()); for (let i = 0; i < K.length; i++) K[i] -= k0; }
  const round = closed && !K.length, E = closed ? [0, ...K.filter(i => i > 0), n] : [0, ...K, n], tk = Math.max(2, Math.round(.3 / h)), S = [];
  for (let e = 1; e < E.length; e++) { const a = E[e - 1], b = E[e], k = Math.max(1, Math.min(tk, (b - a) >> 1)); let u = unit([P[a + k][0] - P[a][0], P[a + k][1] - P[a][1]]), v = unit([P[b - k][0] - P[b][0], P[b - k][1] - P[b][1]]); if (round) { u = unit([P[k][0] - P[n - k][0], P[k][1] - P[n - k][1]]); v = [-u[0], -u[1]]; } const o = []; curves(P, a, b, u, v, tol, tk, o); o.forEach((B, i) => S.push({ B, sharp: !i && !round })); }
  const N = S.map((c, i) => { const p = closed ? S[(i - 1 + S.length) % S.length] : S[i - 1], B = c.B; return [r3(B[0][0]), r3(B[0][1]), c.sharp ? 0 : 1, p ? r3(p.B[2][0] - B[0][0]) : 0, p ? r3(p.B[2][1] - B[0][1]) : 0, r3(B[1][0] - B[0][0]), r3(B[1][1] - B[0][1])]; });
  if (!closed) { const B = S[S.length - 1].B; N.push([r3(B[3][0]), r3(B[3][1]), 0, r3(B[2][0] - B[3][0]), r3(B[2][1] - B[3][1]), 0, 0]); } return N;
}
/** 節點展開成折線；和畫圖工具的展開方式一致。k＝0 依長度決定點數，約 0.35 mm 一點 */
function flat(N, closed, k = 24) { const o = [], n = N.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = N[i], b = N[(i + 1) % n], B = [a, [a[0] + a[5], a[1] + a[6]], [b[0] + b[3], b[1] + b[4]], b], m = k || Math.max(3, Math.min(24, Math.ceil((dist(B[0], B[1]) + dist(B[1], B[2]) + dist(B[2], b)) / .35))); for (let j = 0; j < m; j++) o.push(bez(B, j / m)); } if (!closed) o.push([N[n - 1][0], N[n - 1][1]]); return o; }
const area = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return s / 2; };
/** 中心線擬合後，照原本的位置比例取回同樣數量的點，附上法線 */
function spine(M, tol) { const N = fit(M, false, tol); if (!N) return null; const c = lens(M), T = c[c.length - 1], F = flat(N, false), f = lens(F), Z = f[f.length - 1]; let j = 0; const C = c.map(v => { const t = v / T * Z; while (j < F.length - 2 && f[j + 1] < t) j++; const d = f[j + 1] - f[j], u = d ? (t - f[j]) / d : 0; return [F[j][0] + (F[j + 1][0] - F[j][0]) * u, F[j][1] + (F[j + 1][1] - F[j][1]) * u]; }); const V = C.map((_, i) => { const a = C[Math.max(0, i - 2)], b = C[Math.min(C.length - 1, i + 2)], u = unit([b[0] - a[0], b[1] - a[1]]); return [-u[1], u[0]]; }); return { N, C, V }; }
/** 轉換結果的每個物件換成向量：色塊和細線帶曲線節點；緞面線用平滑的中心線加粗細重建兩邊 */
function shape(e) {
  const o = { ...e };
  if (e.kind === 'fill') o.rings = e.rings.map(r => { const N = fit(r.pts, true, .055); if (!N || N.length < 2) return r; const pts = flat(N, true, 0).map(p => [r3(p[0]), r3(p[1])]), a = area(r.pts), b = area(pts); return a * b > 0 && Math.abs(b - a) < Math.abs(a) * .06 + .15 ? { closed: true, nodes: N, pts } : r; });
  else if (e.kind === 'column') { const R = []; for (let i = 0; i < e.rings.length; i += 2) { const A = e.rings[i].pts, B = e.rings[i + 1].pts, M = A.map((p, k) => [(p[0] + B[k][0]) / 2, (p[1] + B[k][1]) / 2]), loop = dist(M[0], M[M.length - 1]) < .05, s = M.length > 5 && spine(M, .05); if (!s) { R.push(e.rings[i], e.rings[i + 1]); continue; } if (loop) { const n = M.length - 1, u = unit([s.C[2][0] - s.C[n - 2][0], s.C[2][1] - s.C[n - 2][1]]); s.V[0] = s.V[n] = [-u[1], u[0]]; }
    const n = M.length, half = A.map((p, k) => dist(p, B[k]) / 2), wide = half.map((v, k) => { if (!loop && (k < 4 || k > n - 5)) return v; let t = 0, c = 0; for (let j = -5; j <= 5; j++) { const i = loop ? ((k + j) % (n - 1) + n - 1) % (n - 1) : k + j; if (loop || i > 2 && i < n - 3) { const w = 6 - Math.abs(j); t += half[i] * w; c += w; } } return t / c; }) /* 粗細慢慢變化，兩端的圓頭不動 */, side = Math.sign(A.reduce((t, p, k) => t + (p[0] - M[k][0]) * s.V[k][0] + (p[1] - M[k][1]) * s.V[k][1], 0)) || 1, put = d => ({ closed: false, pts: s.C.map((p, k) => { const h = wide[k] * side * d; return [r3(p[0] + s.V[k][0] * h), r3(p[1] + s.V[k][1] * h)]; }) }); R.push(put(1), put(-1)); } o.rings = R; }
  else if (e.kind === 'line' && e.type === 'run') o.rings = e.rings.map(r => { const n = r.pts.length / 3; if (n % 1 || n < 4) return r; const M = r.pts.slice(2 * n), s = spine(M, .04); if (!s) return r; const h = r.pts.slice(0, n).map((p, k) => (p[0] - M[k][0]) * s.V[k][0] + (p[1] - M[k][1]) * s.V[k][1]), at = d => s.C.map((p, k) => [r3(p[0] + s.V[k][0] * h[k] * d), r3(p[1] + s.V[k][1] * h[k] * d)]); return { closed: false, pts: [...at(1), ...at(-1).reverse(), ...at(0)], }; });
  else if (e.kind === 'line') o.rings = e.rings.map(r => { const N = fit(r.pts, false, .04); return N ? { closed: false, nodes: N, pts: flat(N, false, 0).map(p => [r3(p[0]), r3(p[1])]) } : r; });
  return o;
}
const cmd = (N, closed) => { const f = v => String(Math.round(v * 100) / 100), n = N.length; let d = `M${f(N[0][0])} ${f(N[0][1])}`; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = N[i], b = N[(i + 1) % n]; d += `C${f(a[0] + a[5])} ${f(a[1] + a[6])} ${f(b[0] + b[3])} ${f(b[1] + b[4])} ${f(b[0])} ${f(b[1])}`; } return d + (closed ? 'Z' : ''); };
const poly = (P, closed) => 'M' + P.map(p => p.map(v => Math.round(v * 100) / 100).join(' ')).join('L') + (closed ? 'Z' : ''), pathOf = (r, closed) => r.nodes && r.nodes[0].length > 3 ? cmd(r.nodes, closed) : poly(r.pts, closed);
/** 畫面和 SVG 用的圖形：[{ on, name, color, d, w }]，w＝0 是填滿，其餘是線寬 */
function draw(list) {
  return list.map(e => {
    const b = { on: e.on, name: e.name, color: e.color, w: 0 }; if (e.kind === 'fill') return { ...b, d: e.rings.map(r => pathOf(r, true)).join('') };
    if (e.kind === 'column') { let d = ''; for (let i = 0; i < e.rings.length; i += 2) { const P = [...e.rings[i].pts, ...e.rings[i + 1].pts.slice().reverse()], N = fit(P, true, .05); d += N && N.length > 1 ? cmd(N, true) : poly(P, true); } return { ...b, d, rule: 'nonzero' }; }
    if (e.type === 'run') return { ...b, w: .6, d: e.rings.map(r => { const n = r.pts.length / 3; return poly(n % 1 ? r.pts : r.pts.slice(2 * n), false); }).join('') };
    return { ...b, w: .4, d: e.rings.map(r => pathOf(r, false)).join('') };
  });
}
function svg(list, box) {
  const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), f = v => Math.round(v * 100) / 100; let out = '', on = null;
  for (const s of draw(list)) { if (s.on !== on) { if (on !== null) out += '</g>\n'; out += `<g id="${x(s.on)}">\n`; on = s.on; } out += s.w ? `<path d="${s.d}" fill="none" stroke="${x(s.color)}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"><title>${x(s.name)}</title></path>\n` : `<path d="${s.d}" fill="${x(s.color)}" fill-rule="${s.rule || 'evenodd'}"><title>${x(s.name)}</title></path>\n`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(box.w)}mm" height="${f(box.h)}mm" viewBox="${[box.x0, box.y0, box.w, box.h].map(f).join(' ')}">\n${out}${on === null ? '' : '</g>\n'}</svg>\n`;
}
const API = { fit, flat, shape, draw, svg };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Vec = API;
})(typeof self !== 'undefined' ? self : this);
