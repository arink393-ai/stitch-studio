'use strict';
/* 讀取 PE-Design 存在 PES 裡的可編輯物件（形狀、文字、手動打版塊），不是針跡。
   格式事實參考公開的逆向筆記：OpenStitch docs/FILE_FORMATS.md（MIT）與 libpes wiki；程式為自行撰寫。
   第 11 版為小數座標，第 3–10 版為整數座標。填色屬性那一段在各版順序相同，只有起點不同，所以用內容辨認起點。 */
(function (root) {
const FILL = { 0: 'satinfill', 1: 'tatami', 2: 'tatami', 3: 'motif', 4: 'crossfill', 5: 'circle', 6: 'radial', 7: 'spiralfill', 8: 'contour', 9: 'stipple', 10: 'tatami', 12: 'tatami', 13: 'tatami', 14: 'spiralfill' };
const LINE = { 0: 'satinline', 1: 'run', 2: 'motifline', 3: 'estitch', 4: 'bean', 5: 'stem', 6: 'candle', 7: 'run', 8: 'motifline' };
const ABOUT = { f2: '自訂花樣填滿改成平針填滿', f3: '花樣填滿的圖案換成內建圖案', f8: '滾邊填滿改成同形內縮', f10: '網狀填滿改成平針填滿', f12: '鋸齒網狀填滿改成平針填滿', f13: '裝飾填滿改成平針填滿', f14: '彈性螺旋改成一般螺旋', l2: '花樣線的圖案換成內建圖案', l7: '貼布剪裁線改成單線', l6: '燭芯結的大小改成內建大小', l8: '鎖鍊線改成菱形花樣線' };
class Stop extends Error {}
function reader(B, at, end) {
  const D = new DataView(B.buffer, B.byteOffset, B.byteLength); const need = n => { if (n < 0 || r.i + n > end) throw new Stop('資料不完整'); const i = r.i; r.i += n; return i; };
  const r = { i: at, u8: () => B[need(1)], u16: () => D.getUint16(need(2), true), i16: () => D.getInt16(need(2), true), u32: () => D.getUint32(need(4), true), f32: () => D.getFloat32(need(4), true), f64: () => D.getFloat64(need(8), true), skip: n => { need(n); },
    count: () => { const n = r.u16(); return n === 0xFFFF ? r.u32() : n; }, many: (n, f) => { if (n > 200000) throw new Stop('數量不合理'); return Array.from({ length: n }, f); },
    /** 長度 + 單位元組字串，或 FF FE FF + 長度 + UTF-16 */
    str: () => { let n = r.u8(); if (n === 0xFF && B[r.i] === 0xFE && B[r.i + 1] === 0xFF) { r.i += 2; n = r.u8(); return String.fromCharCode(...r.many(n, r.u16)); } if (n === 0xFF) throw new Stop('字串格式不明'); const i = need(n); return String.fromCharCode(...B.subarray(i, i + n)); } }; return r;
}
const text = (B, i, n) => String.fromCharCode(...B.subarray(i, i + n));
/** 物件清單的位置：第一個「FF FF 00 00 長度 C…」類別名稱 */
function findList(B, from, end) { for (let i = from; i < end - 8; i++) if (B[i] === 255 && B[i + 1] === 255 && !B[i + 2] && !B[i + 3] && !B[i + 5] && B[i + 4] > 4 && B[i + 4] < 32 && i + 6 + B[i + 4] <= end && /^C[A-Z][A-Za-z]+$/.test(text(B, i + 6, B[i + 4]))) return i - 2; return -1; }
/** 線色表緊接在物件清單之前；欄位長度會變，所以找「剛好讀到清單開頭」的最長一份 */
function threads(B, from, list) {
  let best = []; const D = new DataView(B.buffer, B.byteOffset);
  for (let s = from; s < list - 2; s++) { const n = D.getUint16(s, true); if (!n || n > 400 || n <= best.length || s + 2 + n * 12 > list) continue; try { const r = reader(B, s + 2, list), T = []; for (let k = 0; k < n; k++) { const code = r.str(), c = [r.u8(), r.u8(), r.u8()]; r.u8(); r.u32(); r.str(); r.str(); r.str(); T.push('#' + c.map(v => v.toString(16).padStart(2, '0')).join('')); } if (r.i === list) best = T; } catch (e) { if (!(e instanceof Stop)) throw e; } } return best;
}
const place = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const head = r => ({ box: r.many(4, r.i16), ext: r.many(4, r.i16), m: r.many(6, r.f32) });

/** 線與面的縫法。a 為物件內文起點 */
function look(B, a, end, ver) {
  const D = new DataView(B.buffer, B.byteOffset), u = o => a + o + 2 <= end ? D.getUint16(a + o, true) : 0, L = { closed: u(40) === 0, on: u(42) === 1, type: u(44), color: u(46), width: u(48) / 10, density: u(50) / 10, len: u(52) / 10 };
  if (ver >= 11) { if (L.type === 5) L.width = u(100) / 10; if (L.type === 6) { L.width = u(112) / 10; L.cell = u(114) / 10 + L.width; } if (L.type === 8) { L.width = u(120) / 10; L.cell = L.width; } if (L.type === 3) { L.width = u(90) / 10; L.density = 0; L.len = u(88) / 10; } if (L.type === 2) { L.width = u(72) / 10; L.cell = u(70) / 10; } }
  let R = -1; for (const o of ver >= 11 ? [132] : [84, 92, ...Array.from({ length: 60 }, (_, i) => 76 + 2 * i)]) if (u(o) < 2 && u(o + 2) < 15 && u(o + 4) > 0 && u(o + 4) <= 200 && u(o + 6) < 2 && (ver >= 11 || u(o + 8) === 9) && u(o + 34) < 360) { R = o; break; }
  const q = ver < 11 && !(u(R + 38) === 40 && u(R + 36) < 360 && u(R + 34) === 0 && ver > 7) ? 34 : 36; // 舊版的針向早一格
  const F = R < 0 ? { on: false, lost: true } : { on: u(R) === 1 && u(R + 2) !== 11, type: u(R + 2), density: u(R + 4) / 10, grad: u(R + 6) === 1, angle: u(R + q) % 360, color: u(R + q + 2) };
  if (ver >= 11 && F.type === 4) F.cell = u(282) / 10; F.under = ver >= 11 ? u(180) === 1 : true; L.under = ver >= 11 ? u(60) === 1 : true; return { line: L, fill: F };
}
/** 頂點必須落在物件外框內，才算讀對 */
const fits = (V, box, m, e = 2) => V.length > 0 && V.every(v => { const [x, y] = place(m, v[0], v[1]); return x >= box[0] - e && x <= box[2] + e && y >= box[1] - e && y <= box[3] + e; });
const vert = r => { const v = r.many(6, r.i16); v.push(r.u16()); return v; };

function shape11(r, B, end) {
  const a = r.i, h = head(r), at = look(B, a, end, 11); r.i = a + 388; const n = r.u16(); for (let k = 0; k < n; k++) { r.skip(6); if (r.u16() !== 1) throw new Stop('花樣區塊不明'); r.skip(4 * r.u16()); } r.skip(72);
  const ends = [0, 1].map(() => r.many(r.u32(), () => [r.u32(), r.f64()])); r.skip(50); r.skip(16 * r.u16()); const V = r.many(r.u32(), () => { const v = r.many(6, r.f32); v.push(r.u32()); return v; });
  if (!fits(V, h.box, h.m)) throw new Stop('頂點超出外框'); const [p, q] = ends, punch = p.length > 1 && p.length === q.length && [...p, ...q].every(e => e[1] === 0 && e[0] < V.length) ? p.map((e, i) => [e[0], q[i][0]]) : null, dirs = !punch && p.length > 1 && p.length === q.length && [...p, ...q].every(e => e[0] < V.length) ? p.map((e, i) => [e, q[i]]) : null;
  return { t: 'shape', ...h, ...at, V, punch, dirs };
}
/** 第 3–10 版：從內文後方尋找「數量 + 每點 14 位元組」，用外框驗證 */
function shapeOld(r, B, end, ver, tagAt) {
  const a = r.i, h = head(r), at = look(B, a, end, ver); for (let i = a + 180; i < Math.min(end - 30, a + 12000); i++) { const n = B[i] | B[i + 1] << 8; if (n < 2 || i + 2 + 14 * n > end) continue; const last = i + 2 + 14 * n; r.i = i + 2; const v = vert(r); if (v[6] & ~0x1D || !fits([v], h.box, h.m)) continue; r.i = i + 2; const V = r.many(n, () => vert(r)); if (V.some(v => v[6] & ~0x1D) || !fits(V, h.box, h.m)) continue; const b = span(V, h.m); if (Math.max(Math.abs(b[0] - h.box[0]), Math.abs(b[2] - h.box[2]), Math.abs(b[1] - h.box[1]), Math.abs(b[3] - h.box[3])) > .35 * Math.max(b[2] - b[0], b[3] - b[1], 20)) continue; r.i = last; return { t: 'shape', ...h, ...at, V }; }
  throw new Stop('找不到頂點');
}
const span = (V, m) => { const P = V.map(v => place(m, v[0], v[1])), x = P.map(p => p[0]), y = P.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
/** 第 3–6 版的橢圓與矩形：內文最後是外框四個數字 */
function boxOld(r, B, end, ver, round) {
  const a = r.i, h = head(r), at = look(B, a, end, ver), D = new DataView(B.buffer, B.byteOffset);
  for (let i = a + 180; i < Math.min(end - 8, a + 6000); i++) { let ok = true; for (let k = 0; k < 4 && ok; k++) ok = Math.abs(D.getInt16(i + 2 * k, true) - h.box[k]) <= (Math.abs(h.m[0] - 1) + Math.abs(h.m[3] - 1) + Math.abs(h.m[1]) > .001 || h.m[4] || h.m[5] ? 0 : 1); if (!ok) continue;
    const [x0, y0, x1, y1] = [0, 1, 2, 3].map(k => D.getInt16(i + 2 * k, true)), w = (x1 - x0) / 2, q = (y1 - y0) / 2, cx = x0 + w, cy = y0 + q, k = .5523; let V; r.i = i + 8;
    if (round) V = [[cx, y0, -w * k, 0, w * k, 0], [x1, cy, 0, -q * k, 0, q * k], [cx, y1, w * k, 0, -w * k, 0], [x0, cy, 0, q * k, 0, -q * k]].map(p => [p[0], p[1], p[0] + p[2], p[1] + p[3], p[0] + p[4], p[1] + p[5], 0x11]);
    else { const e = Math.min(Math.max(D.getInt16(i - 4, true), D.getInt16(i - 2, true), 0), w, q), c = e * k, pt = (x, y, ax, ay, bx, by) => [x, y, ax, ay, bx, by, (ax !== x || ay !== y ? 0x10 : 0) | (bx !== x || by !== y ? 1 : 0)]; V = e < 1 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => [...p, ...p, ...p, 0]) : [pt(x0 + e, y0, x0 + e - c, y0, x0 + e, y0), pt(x1 - e, y0, x1 - e, y0, x1 - e + c, y0), pt(x1, y0 + e, x1, y0 + e - c, x1, y0 + e), pt(x1, y1 - e, x1, y1 - e, x1, y1 - e + c), pt(x1 - e, y1, x1 - e + c, y1, x1 - e, y1), pt(x0 + e, y1, x0 + e, y1, x0 + e - c, y1), pt(x0, y1 - e, x0, y1 - e + c, x0, y1 - e), pt(x0, y0 + e, x0, y0 + e, x0, y0 + e - c)]; }
    at.line.closed = true; return { t: 'shape', ...h, ...at, V, box4: true, arc: round && !!D.getUint16(i - 12, true) }; } throw new Stop('找不到外框');
}
/** 手動打版：每段是一條線，或左右兩排導軌（緞面柱） */
function punchOld(r, tag, end) {
  const h = head(r), n = r.count(), S = []; for (let k = 0; k < n; k++) { if (tag() !== 'CSewFigSeg') throw new Stop('打版區塊不明'); const kind = r.u16(), color = r.u16(), A = r.many(r.u16(), () => vert(r)); if (!fits(A, h.box, h.m, 4)) throw new Stop('打版點超出外框'); let Q = r.many(r.u16(), () => vert(r)); if (!Q.length) Q = null; else { if (Q.length !== A.length || !fits(Q, h.box, h.m, 4)) throw new Stop('打版導軌不成對'); }
    const d = r.i; r.skip(4); const dens = r.u16() / 10; r.i = d + 54; S.push({ kind, color, A, B: Q, density: dens }); } return { t: 'punch', ...h, S };
}
function stitches(r, tag) {
  const h = head(r); r.skip(18); const S = r.many(r.u16(), () => { if (tag() !== 'CSewSeg') throw new Stop('針跡區塊不明'); const jump = r.u16(), color = r.u16(); return { jump, color, P: r.many(r.count(), () => [r.i16(), r.i16()]) }; }); r.skip(4 * r.u16()); return { t: 'raw', ...h, S };
}
function text11(r, tag, cls) {
  const h = head(r), n = r.u16(), L = r.many(n, () => { if (tag() !== 'CTTFLetter') throw new Stop('文字格式不明'); const ch = r.u16(), a = r.i; r.skip(148); const e = r.i; r.i = a + 2; const size = r.f32() * r.f32() / 10; r.i = a + 22; const density = r.u16() / 10, color = r.u16(), type = r.u16(); r.i = a + 60; const lineOn = r.u16() === 1, lineType = r.u16(), lineColor = r.u16(); r.i = a + 144; const weight = r.u16(); r.i = e; const font = r.str(); r.skip(2); return { ch, size, density, color, type, lineOn, lineType, lineColor, weight, font }; });
  const br = r.many(r.u16(), r.u16), a = r.i, fit = cls === 'CEmbAText'; r.i = a; const space = r.f32(); r.i = a + 10; const vert = r.u16() === 1; r.i = a + 78; const m = r.many(6, r.f32); r.i = a + (fit ? 122 : 112); let warp = null; if (cls === 'CEmbDText') { warp = { code: r.u16(), level: r.f32(), r: r.f32() }; r.skip(12); }
  return { t: 'text', ...h, m, L, br, space, vert, fit, warp };
}
function textOld(r, tag) { // 內建字型只記編號，外形與字型名稱都不在檔案裡
  const h = head(r), n = r.u16(), L = []; let step = 0; for (let k = 0; k < n; k++) { if (tag() !== 'CLetter') throw new Stop('文字格式不明'); const ch = r.u16(), a = r.i; r.i = a + 2; const size = r.f32() / 10; if (!step) { for (let j = 80; j < 130; j++) { r.i = a + j; if (n > 1 ? r.u16() === (r.cls | 0x8000) : j === 94) { step = j; break; } } if (!step) throw new Stop('文字長度不明'); } r.i = a + step; L.push({ ch, size, density: 0, color: 0, type: 0, weight: 400, font: '' }); }
  return { t: 'text', ...h, L, br: [], old: true };
}

/** 回傳 null（沒有可編輯物件）或 { ver, list, order, holes, total, left } */
function parse(B) {
  if (text(B, 0, 4) !== '#PES') return null; const ver = Math.max(1, Math.floor(+text(B, 4, 4) / 10) || 1), D = new DataView(B.buffer, B.byteOffset), pec = Math.min(D.getUint32(8, true), B.length), at = findList(B, 12, pec); if (at < 0) return null;
  const T = ver >= 5 ? threads(B, 12, at) : [], r = reader(B, at, pec), total = r.u16(), map = [], list = [], num = [];
  /** MFC 封存標記：類別與物件共用一組流水號 */
  const tag = () => { const t = r.u16(); let c; if (t === 0xFFFF) { r.u16(); const n = r.u16(), i = r.i; r.skip(n); c = text(B, i, n); map.push(c); r.cls = map.length; } else { c = t & 0x8000 && map[(t & 0x7FFF) - 1]; if (!c) throw new Stop('標記不明'); r.cls = t & 0x7FFF; } map.push(null); return c; };
  let left = ''; for (let k = 0; k < total; k++) { const was = r.i; try { const c = tag(); num.push(map.length); let o;
    if (c === 'CEmbLine' || c === 'CEmbSpecialShape') o = ver >= 11 ? shape11(r, B, pec) : shapeOld(r, B, pec, ver); else if (c === 'CEmbOne') o = stitches(r, tag); else if (/^CEmb[NDA]Text$/.test(c)) { const s = r.i, m = map.length; try { o = text11(r, tag, c); } catch (e) { if (!(e instanceof Stop) || ver > 10) throw e; r.i = s; map.length = m; o = textOld(r, tag); r.i = after(B, r.i, pec, map); } }
    else if (c === 'CEmbCirc') o = boxOld(r, B, pec, ver, true); else if (c === 'CEmbRect') o = boxOld(r, B, pec, ver, false); else if (c === 'CEmbPunch') o = punchOld(r, tag, pec); else throw new Stop(`不認得的物件 ${c}`);
    o.at = k; list.push(o); if (ver > 6 && ver < 11 && k + 1 < total) r.i = after(B, r.i, pec, map); } catch (e) { if (!(e instanceof Stop)) throw e; left = e.message; r.i = was; break; } }
  const out = { ver, list, total, left, T, holes: [], order: [] }; if (left) return out;
  if (ver >= 11) try { const a = r.many(5, r.u16); if (a[0] === 0 && a[1] === 3 && a[2] === 3) out.holes.push([a[3], a[4]]); } catch (e) { if (!(e instanceof Stop)) throw e; }
  /* 車縫順序在物件區最後：由後往前讀（第 11 版每筆 3 個數字，較早的版本 2 個） */
  const w = ver >= 11 ? 12 : 8, O = []; for (let i = pec - w; i >= r.i; i -= w) { const o = D.getUint32(i, true), p = D.getUint32(i + 4, true); if (o >= total || p > 100000 ) break; O.push([o, p]); } O.reverse(); while (O.length && !O[0][0] && !O[0][1]) O.shift(); if (!O.some(q => !q[0])) O.unshift([0, 0]); if (new Set(O.map(q => q[0])).size === total) out.order = O; return out;
}
/** 往後找下一個有效標記，最多 400 位元組 */
function after(B, i, end, map) { for (let j = i; j < Math.min(end - 40, i + 400); j++) { if (B[j] === 255 && B[j + 1] === 255 && !B[j + 2] && !B[j + 3] && B[j + 4] > 4 && B[j + 4] < 32 && !B[j + 5] && /^CEmb[A-Za-z]+$/.test(text(B, j + 6, B[j + 4]))) return j; const t = B[j] | B[j + 1] << 8; if (t & 0x8000 && t !== 0xFFFF && /^CEmb/.test(map[(t & 0x7FFF) - 1] || '')) { const D = new DataView(B.buffer, B.byteOffset), b = [0, 1, 2, 3].map(k => D.getInt16(j + 2 + 2 * k, true)), a = D.getFloat32(j + 18, true); if (b[0] <= b[2] && b[1] <= b[3] && Math.abs(a) > .001 && Math.abs(a) < 100) return j; } } return i; }

const n3 = v => Math.round(v * 1000) / 1000;
/** 一個輪廓 → 節點與折線（mm）。節點為 [x, y, 平滑, 進x, 進y, 出x, 出y] */
function outline(o) {
  const V = o.V, P = V.map(v => place(o.m, v[0], v[1])), H = V.map((v, i) => [2, 4].map(k => { const h = place(o.m, v[k], v[k + 1]); return [(h[0] - P[i][0]) / 10, (h[1] - P[i][1]) / 10]; })), n = V.length, closed = o.line.closed;
  let N = V.map((v, i) => { const a = v[6] & 0x10 ? H[i][0] : [0, 0], b = v[6] & 1 ? H[i][1] : [0, 0], x = [P[i][0] / 10, P[i][1] / 10]; if (!(v[6] & 0x11)) return [...x, 0]; const s = (v[6] & 0x11) === 0x11 && !(v[6] & 8) && Math.abs(a[0] * b[1] - a[1] * b[0]) <= .06 * Math.hypot(...a) * Math.hypot(...b) + .001 && a[0] * b[0] + a[1] * b[1] < 0 ? 1 : 0; return [...x, s, ...a, ...b]; }).map(p => p.map(n3));
  if (closed && n > 2 && Math.hypot(N[0][0] - N[n - 1][0], N[0][1] - N[n - 1][1]) < .01) { const z = N.pop(); if (z.length > 3) { const f = N[0].length > 3 ? N[0] : [N[0][0], N[0][1], 0, 0, 0, 0, 0]; f[3] = z[3]; f[4] = z[4]; N[0] = f; } }
  return { closed, nodes: N, pts: curve(N, closed) };
}
function curve(N, closed) { const Q = [], n = N.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = N[i], b = N[(i + 1) % n], c = [a[0] + (a[5] || 0), a[1] + (a[6] || 0)], d = [b[0] + (b[3] || 0), b[1] + (b[4] || 0)], k = a[5] || a[6] || b[3] || b[4] ? 24 : 1; for (let j = 0; j < k; j++) { const t = j / k, u = 1 - t, f = q => u * u * u * a[q] + 3 * u * u * t * c[q] + 3 * u * t * t * d[q] + t * t * t * b[q]; Q.push([n3(f(0)), n3(f(1))]); } } if (!closed) Q.push([N[n - 1][0], N[n - 1][1]]); return Q; }
const clockwise = P => P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
/** 反轉方向，讓 E 字針的短腳朝內 */
const flip = r => ({ closed: r.closed, nodes: r.nodes.slice().reverse().map(p => p.length > 3 ? [p[0], p[1], p[2], p[5], p[6], p[3], p[4]] : p.slice()), pts: r.pts.slice().reverse() });
/** 打版塊：外框依序走過一側，再反向走過另一側。每條橫線的兩端配成一對 */
function rails(o) {
  const V = o.V, n = V.length, A = [], B = [], seg = (i, j) => { const f = q => q.map((v, x) => v), a = V[i], b = V[j], fw = (i + 1) % n === j, bw = (j + 1) % n === i, p = place(o.m, a[0], a[1]), z = place(o.m, b[0], b[1]), c = fw && a[6] & 1 ? place(o.m, a[4], a[5]) : bw && a[6] & 0x10 ? place(o.m, a[2], a[3]) : p, d = fw && b[6] & 0x10 ? place(o.m, b[2], b[3]) : bw && b[6] & 1 ? place(o.m, b[4], b[5]) : z, bent = c !== p || d !== z; return t => { const u = 1 - t; return [0, 1].map(q => n3((bent ? u * u * u * p[q] + 3 * u * u * t * c[q] + 3 * u * t * t * d[q] + t * t * t * z[q] : u * p[q] + t * z[q]) / 10)); }; };
  const walk = (i, j) => { const f = [], b = []; for (let k = i; k !== j && f.length <= n; k = (k + 1) % n) f.push([k, (k + 1) % n]); for (let k = i; k !== j && b.length <= n; k = (k + n - 1) % n) b.push([k, (k + n - 1) % n]); const S = (f.length <= b.length ? f : b).map(e => seg(...e)); return t => { const x = Math.min(S.length - 1e-9, t * S.length), k = Math.floor(x); return S.length ? S[k](x - k) : null; }; };
  const bent = V.some(v => v[6] & 0x11), K = bent ? 8 : 1; o.punch.forEach(([p, q], i) => { const nx = o.punch[i + 1]; if (!nx) { A.push(seg(p, p)(0)); B.push(seg(q, q)(0)); return; } const a = walk(p, nx[0]), b = walk(q, nx[1]); for (let k = 0; k < K; k++) { A.push(a(k / K) || seg(p, p)(0)); B.push(b(k / K) || seg(q, q)(0)); } }); return [A, B];
}

/** 轉成本軟體的物件。env.text(文字設定) 需回傳 { rings, groups }；沒有時略過文字 */
function convert(d, env = {}) {
  const out = [], notes = new Set(), color = i => d.T[i] || (d.T.length ? d.T[0] : env.pec ? env.pec(i) : '#333333'), gap = (v, k = 1) => v > 0 ? Math.max(.25, Math.min(5, n3(k / v))) : .4, byAt = new Map();
  const put = (o, part, q) => { const n = { at: o.at, part, underlay: true, ...(q.kind !== 'fill' && { pull: 0 }), ...q }; out.push(n); return n; }, inner = new Map(d.holes.map(([a, b]) => [a, b])); let lost = 0, textLost = 0, bend = 0;
  for (const o of d.list) byAt.set(o.at, o);
  for (const o of d.list) {
    if (o.t === 'shape') {
      const F = o.fill, L = o.line; if (F.lost) lost++; if (o.arc) notes.add('舊版的弧形、扇形讀成完整橢圓，請檢查');
      const ring = o.punch ? null : outline(o), n = o.V.length; if (!o.punch && ring.nodes.length < 2) { lost++; continue; }
      if (F.on && o.punch) { const [A, C] = rails(o); put(o, 2, { name: '手動打版', kind: 'column', type: 'column', color: color(F.color), spacing: gap(F.density, 2), underlay: F.under, rings: [A, C].map(pts => ({ closed: false, pts })) }); if (F.type) notes.add('手動打版塊一律以緞面柱匯入'); }
      else if (F.on && n > 2 && (L.closed || L.on === false)) { const rings = [{ ...ring, closed: true }], q = byAt.get(inner.get(o.at)); if (q && q.t === 'shape') rings.push({ ...outline(q), closed: true }); if (ABOUT['f' + F.type]) notes.add(ABOUT['f' + F.type]); if (F.grad) notes.add('漸層的疏密變化改成均勻'); if (o.dirs) notes.add('多條針向線改成單一角度');
        put(o, 2, { name: '形狀', kind: 'fill', type: FILL[F.type] || 'tatami', rule: rings.length > 1 ? 'evenodd' : 'nonzero', color: color(F.color), angle: -F.angle, angleAuto: false, spacing: gap(F.density, [0, 5, 6, 7, 8, 14].includes(F.type) ? 2 : 1), underlay: F.under, ...(F.cell && { cell: Math.max(1, Math.min(20, F.cell)) }), rings }); }
      if (L.on && L.type !== 9) { if (ABOUT['l' + L.type]) notes.add(ABOUT['l' + L.type]); const r = o.punch ? outline(o) : ring; put(o, 1, { name: '外框線', kind: 'line', type: LINE[L.type] || 'run', color: color(L.color), width: Math.max(.5, L.width || 2), spacing: gap(L.density, 2), underlay: L.under, runLen: Math.max(1, Math.min(7, L.len || 2)), ...(L.cell && { cell: Math.max(1, Math.min(20, L.cell)) }), ...(L.type === 8 && { motif: 'diamond' }), rings: [L.type === 3 && r.closed && !clockwise(r.pts) ? flip(r) : structuredClone(r)] }); }
    } else if (o.t === 'punch') { for (const s of o.S) { const P = V => ({ ...outline({ V, m: o.m, line: { closed: false } }) }); if (!s.B) { put(o, 1, { name: '打版走線', kind: 'line', type: 'run', color: color(s.color), rings: [P(s.A)] }); continue; }
        const K = 8, both = [s.A, s.B].map(V => { const N = P(V).nodes, bent = [...s.A, ...s.B].some(v => v[6] & 0x11); if (!bent) return N.map(p => [p[0], p[1]]); return N.flatMap((a, i) => i === N.length - 1 ? [[a[0], a[1]]] : Array.from({ length: K }, (_, k) => { const b = N[i + 1], t = k / K, u = 1 - t; return [0, 1].map(q => n3(u * u * u * a[q] + 3 * u * u * t * (a[q] + (a[5 + q] || 0)) + 3 * u * t * t * (b[q] + (b[3 + q] || 0)) + t * t * t * b[q])); })); });
        put(o, 2, { name: '手動打版', kind: 'column', type: 'column', color: color(s.color), spacing: gap(s.density, 2), rings: both.map(pts => ({ closed: false, pts })) }); }
    } else if (o.t === 'raw') { let c = -1, q = null; o.S.forEach((s, k) => { if (s.jump || s.P.length < 2) return; if (s.color !== c || !q) { q = put(o, 2, { name: '逐針', kind: 'manual', type: 'raw', seq: true, underlay: false, color: color(s.color), rings: [] }); c = s.color; } q.rings.push({ closed: false, pts: s.P.map(p => place(o.m, p[0], p[1]).map(v => n3(v / 10))) }); });
    } else if (o.t === 'text') {
      const s = o.L.map((l, i) => (o.br.includes(i) && i ? '\n' : '') + String.fromCharCode(l.ch)).join(''), l = o.L.find(l => l.ch !== 32) || o.L[0], sc = Math.hypot(o.m[0], o.m[1]) || 1, b = o.box.map(v => v / 10); if (!l || !env.text || !s.trim()) { textLost++; continue; }
      const t = { s, font: l.font, size: Math.max(3, n3(l.size * sc)), bold: l.weight >= 700, space: n3((o.space || 0) / 10) || 0, arc: 0, vert: !!o.vert, rot: n3(Math.atan2(o.m[1], o.m[0]) * 180 / Math.PI) || 0 }, arch = o.warp && (o.warp.code === 24 || o.warp.code === 25) && o.warp.r > 10 && o.warp.r < 9000 ? (o.warp.code === 24 ? 1 : -1) * o.warp.r / 10 * sc : 0, G = env.text(t, o.old ? [b[2] - b[0], b[3] - b[1]] : null, arch); if (!G) { textLost++; continue; } if (G.note) notes.add(G.note); if (o.warp && !arch || o.fit) bend++;
      const B = G.rings.flatMap(r => r.pts), y = Math.max(...B.map(p => p[1])), cx = (b[0] + b[2]) / 2, dy = o.old || o.vert || o.warp || o.fit ? (b[1] + b[3]) / 2 : b[3] - y, rings = G.rings.map(r => ({ closed: true, pts: r.pts.map(p => [n3(p[0] + cx), n3(p[1] + dy)]) }));
      put(o, 1, { name: s.replace(/\s+/g, ' ').slice(0, 20), kind: 'fill', type: FILL[l.type] === 'satinfill' || l.type === 11 ? 'satinfill' : 'tatami', rule: 'nonzero', color: color(l.color), spacing: gap(l.density, l.type === 0 ? 2 : 1), text: G.t, groups: G.groups, rings }); if (l.lineOn) notes.add('文字的外框線沒有匯入');
    }
  }
  if (lost) notes.add(`${lost} 個形狀的縫法沒有完整讀到，已用預設值`); if (textLost) notes.add(`${textLost} 個文字沒有匯入`); if (bend) notes.add(`${bend} 個文字的彎曲變形沒有還原，改成直排直列的文字`);
  if (d.order.length) { const seen = new Map(); d.order.forEach(([a, p], i) => { for (const k of [a + ',' + p, a + ',*']) if (!seen.has(k)) seen.set(k, i); }); const key = o => o.name === '外框線' || o.name === '形狀' ? seen.get(o.at + ',' + o.part) ?? seen.get(o.at + ',*') : seen.get(o.at + ',*'); out.forEach((o, i) => { o.k = [key(o), i]; }); out.sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1]); }
  for (const o of out) { delete o.k; delete o.at; delete o.part; } return { objs: out, notes: [...notes] };
}
const API = { parse, convert };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PesObjects = API;
})(typeof self !== 'undefined' ? self : this);
