'use strict';
/* 自由打版：畫圖工具、節點編輯、多選、合併與挖空。節點為 [x, y, s]，s=1 是曲線點、0 是尖角 */
const TOOLS = {
  select: ['選取', 'V', 'M4 3l12 7-5 1.5-2 5z', '點選物件，按住 Shift 可多選，在空白處拖曳可框選。拖曳移動，拉四周的方塊縮放，拉上方圓點旋轉。'],
  node: ['節點', 'N', 'M4 15L10 5l6 10M2.5 13.5h3v3h-3zM8.5 3.5h3v3h-3zM14.5 13.5h3v3h-3z', '拖曳點可改形狀，拖曳線段可直接拉彎，Shift 或框選可一次選多點。緞面柱按住 Option（Alt）拖曳點，兩邊一起變寬窄。在線上點兩下加點，在點上點兩下切換尖角與曲線，按 Delete 刪除點。拉控制桿調弧度，按住 Option 可讓兩側分開。按逗號、句號換到前後一點，拖到一半按 Esc 可取消。'],
  brush: ['畫筆', 'B', 'M3 17c3 0 5-1 5-3.5a2 2 0 00-4-.5c-.5 1.5 0 3-1 4M7.5 11.5L15 3.5a1.4 1.4 0 012 2L9.5 13.5', '按住直接畫，放開就變成刺繡。「線條」一筆是一條緞面，用觸控筆時下筆越重線越粗；「塗色」刷過的同色地方會合成一整塊，小縫自動補滿。用筆或手指畫完停住不動，線會拉直，圈會變圓。點一下是一個圓點。'],
  hand: ['平移', 'H', 'M10 2v16M2 10h16M7.5 4.5L10 2l2.5 2.5M7.5 15.5L10 18l2.5-2.5M4.5 7.5L2 10l2.5 2.5M15.5 7.5L18 10l-2.5 2.5', '拖曳移動畫面。使用其他工具時，按住空白鍵拖曳也可以。'],
  fill: ['色塊', 'F', 'M4 6l7-3 6 6-3 8-9-1z', '沿著輪廓點一圈，點回起點或按 Enter 完成。畫完可以到「縫紉」按「找露縫」，檢查色塊之間有沒有漏布。'],
  pen: ['鋼筆', 'P', 'M10 2l5 9-3 5H8l-3-5zM10 2v8M8.8 11a1.2 1.2 0 102.4 0 1.2 1.2 0 00-2.4 0M7 18.5h6', '點一下是尖角，按住拖曳會拉出控制桿變成弧線。按住 Option（Alt）拖曳可做出轉折，按 Shift 對齊角度，再點一次剛畫的點可收回控制桿。拖曳時按住空白鍵可移動整個點，拖曳先前的點可調整位置。點回起點封閉，按 Enter 完成。'],
  line: ['線條', 'L', 'M3 16C6 4 12 18 17 4', '沿著線點，按 Enter 或點兩下完成。點回起點會變成封閉線，點在舊線的頭尾可以接著畫。按 [ 和 ] 調整寬度。「頭尾」可選平頭、圓頭或尖頭。有底圖時勾選「照底圖」，會自動取線的顏色、粗細和頭尾。勾選「貼齊」，徒手大概描過去，放開後線會自動移到底圖的線上。'],
  column: ['緞面柱', 'C', 'M5 17C3 11 6 7 5 3M14 17c-2-6 2-9 1-14M5 5l10 1M4.5 9l9 1M4.5 13l8.5 1', '從左邊按住拖到右邊，一次畫好一對；也可以左右輪流點。一對一對往前，每一對決定該處的寬度和針的方向，按 Enter 完成。「頭尾」可選平頭、圓頭或尖頭。點在舊緞面柱的頭尾可以接著畫。有底圖時，「畫法」選「沿粗線描」，沿著粗線的中間描一筆，放開後會自動照線的寬窄變成緞面柱。'],
  manual: ['逐針', 'M', 'M3 15l4-9 4 8 3-7 3 6', '每點一下就是一針，機器會照這個順序下針。按 Enter 完成。'],
  fix: ['修線', 'G', 'M2 14c4-9 8-9 16-7M6 8c2-5 6-6 9-2M15 6l.3-3.2M15 6l-3-.4', '直接重畫一段輪廓：從輪廓線上起筆，畫出新的樣子，再畫回輪廓線上放開，中間那段就會換掉。線條也可以從線上畫出去，重畫整個線尾。緞面柱一次修一側，另一側不動，從柱邊往外畫可以改柱頭或柱尾。有底圖時勾選「貼齊」，重畫的那一段會自動移到底圖的線或顏色邊緣。'],
  erase: ['橡皮擦', 'E', 'M8 16l-5-5 8-8 6 6-7 7zM6 8l6 6M8 16h9', '按住拖曳就能擦掉不要的部分。擦過頭可以按「復原」。'],
  tap: ['點圖', 'T', 'M4 3l5 12 2-5 5-2zM13 14l3 3M15 2v3M17.5 4H14', '在底圖上點一下，那一塊就自動變成刺繡，前後順序照原圖排好。再點一次會拿掉。按住劃過去可以一次加很多條線；繞一圈，圈起來的整組一起加。加進來的每一塊都可以再改節點、換顏色。'],
  wand: ['魔術棒', 'W', 'M3 17l8-8M13 3v4M11 5h4M16 9v3M14.5 10.5h3M7 4v2M6 5h2', '點一下就選取一整片，再按「去除選取」或 Delete。按住 Shift 可加選，按住 Option（Alt）可減選。'],
  hole: ['挖洞', 'K', 'M3 3h14v14H3zM10 6.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7', '在色塊裡畫一圈，圈內就不車縫。可選自由、圓形或方形；「所有圖層」會挖穿疊在一起的色塊；線條和緞面柱不會被挖。勾選「洞裡補色塊」會順便補上眼睛亮點之類的顏色，而且最後才車縫。'],
  cut: ['切割', 'X', 'M3 17L17 3M4 6h5M11 14h5', '拖曳一條直線，把選取的物件沿線切開。切開後可各自設定針向與顏色。'],
  dir: ['針向', 'D', 'M3 14l14-8M13 5l4 1-1 4M3 9l5-3M12 15l5-3', '在色塊上拖曳一條線，針跡就會順著這個方向。選「彎的」可以畫弧線，讓針跡順著弧度走，適合花瓣、葉子和動物的毛。'],
  measure: ['測量', 'R', 'M2 13L13 2l5 5L7 18zM5 10l2 2M8 7l3 3M11 4l2 2', '拖曳量兩點的距離和角度，按住 Shift 對齊 15 度。量完的線會留到下一次測量或換工具。'],
  start: ['起針點', 'S', 'M10 3a4 4 0 014 4c0 3-4 9-4 9S6 10 6 7a4 4 0 014-4M10 6v2', '點一下，決定選取的物件從哪裡開始車縫。']
};
let ruled = null, fat = 1; /* 可點範圍的倍數：滑鼠 1，觸控筆與手指較大 */ const DRAW = ['fill', 'pen', 'line', 'column', 'manual', 'hole'], hyp = Math.hypot, near = (a, b) => hyp(a[0] - b[0], a[1] - b[1]);
let tool = 'select', more = new Set(), picked = new Set(), drag = null, space = false, clipObjs = [], gridOn = false, snapOn = false, curve = false, outline = false, ink = '#c62828', lineType = 'satinline', lineW = 2.5, snapMark = null;
let penAs = 'fill', holeShape = 'free', holeAll = false, overlap = .5, wsel = null, wtint = null, wparts = new Map(), brush = 4, tol = 12, contig = true, restore = false, workOn = 'img', rulerOn = true;
const selected = () => sel ? objs.filter(o => o.id === sel || more.has(o.id)) : [];
const tell = t => { notes = [t]; drawStats(); };
function select(id, add) {
  if (!add) { more.clear(); sel = id; } else if (id === sel) { const n = [...more].find(i => i !== id && objs.some(o => o.id === i)); more.delete(n); sel = n ?? null; } else if (more.has(id)) more.delete(id); else if (!sel) sel = id; else more.add(id);
  if (tool !== 'node') for (const i of [sel, ...more]) { const o = objs.find(o => o.id === i); if (o && o.gid) for (const q of objs) if (q.gid === o.gid && q.id !== sel) more.add(q.id); }
  picked.clear(); if (tool === 'node') readyNodes(cur());
}
const redraw = () => { drawList(); drawProps(); drawStats(); draw(); };

/* ---------- 曲線與節點 ---------- */
/** 節點轉成折線。曲線點的切線取通過前後三點的圓，四個點就能畫出接近正圓；even：每段點數固定（緞面柱兩邊要對應） */
function curvePts(N, closed, even) {
  const n = N.length, out = [], seg = []; out.seg = seg; if (n < 2) { N.forEach((p, i) => { out.push([p[0], p[1]]); seg.push(i); }); return out; } const loop = isLoop(N, closed);
  for (let i = 0; i < (loop ? n : n - 1); i++) {
    const a = N[i], b = N[(i + 1) % n], { A, B, bent } = tangents(N, closed, i), k = even ? 16 : bent ? a.length > 3 || b.length > 3 ? 24 : 16 : 1;
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, h = q => (2 * t3 - 3 * t2 + 1) * a[q] + (t3 - 2 * t2 + t) * A[q] + (3 * t2 - 2 * t3) * b[q] + (t3 - t2) * B[q]; out.push([h(0), h(1)]); seg.push(i); }
  }
  if (!loop) { out.push([N[n - 1][0], N[n - 1][1]]); seg.push(n - 2); } return out;
}
/** 節點若有 7 個數字，後四個是相對的控制桿：[x, y, s, 進x, 進y, 出x, 出y] */
const isLoop = (N, closed) => closed && (N.length > 2 || N.length === 2 && N.some(p => p.length > 3));
/** 第 i 段兩端的切線；bent 為是否彎曲 */
function tangents(N, closed, i) {
  const n = N.length, dir = i => {
    if (!N[i][2]) return null; const a = closed ? N[(i - 1 + n) % n] : N[i - 1], c = closed ? N[(i + 1) % n] : N[i + 1], b = N[i]; if (!a || !c) return null; const l = near(a, b), m = near(b, c); if (l < 1e-6 || m < 1e-6) return null;
    const d = [(b[0] - a[0]) / l * m + (c[0] - b[0]) / m * l, (b[1] - a[1]) / l * m + (c[1] - b[1]) / m * l], q = hyp(d[0], d[1]); return q < 1e-6 ? null : [d[0] / q, d[1] / q];
  };
  const a = N[i], b = N[(i + 1) % n], v = [b[0] - a[0], b[1] - a[1]], l = hyp(v[0], v[1]), mag = d => { const q = l * Math.min(1.6, 2 / (1 + Math.max(-.5, (d[0] * v[0] + d[1] * v[1]) / l))); return [d[0] * q, d[1] * q]; };
  const auto = i => { const d = l > .05 && dir(i); return d ? mag(d) : null; }; let A = a.length > 3 ? [a[5] * 3, a[6] * 3] : auto(i), B = b.length > 3 ? [-b[3] * 3, -b[4] * 3] : auto((i + 1) % n); const bent = !!(A && (A[0] || A[1]) || B && (B[0] || B[1]));
  if (!bent) A = B = v; else if (!A) A = [(3 * v[0] - B[0]) / 2, (3 * v[1] - B[1]) / 2]; else if (!B) B = [(3 * v[0] - A[0]) / 2, (3 * v[1] - A[1]) / 2]; return { A, B, bent };
}
/** 節點目前的控制桿 [進x, 進y, 出x, 出y]；沒拉過的曲線點用自動算出的切線 */
function armsOf(N, closed, i) {
  if (N[i].length > 3) return N[i].slice(3, 7); const n = N.length, loop = isLoop(N, closed), r = [0, 0, 0, 0]; if (i || loop) { const t = tangents(N, closed, (i - 1 + n) % n); if (t.bent) { r[0] = -t.B[0] / 3; r[1] = -t.B[1] / 3; } } if (i < n - 1 || loop) { const t = tangents(N, closed, i); if (t.bent) { r[2] = t.A[0] / 3; r[3] = t.A[1] / 3; } } return r;
}
const setArms = (p, a) => { p.length = 3; p.push(...a); };
/** 拉控制桿：side 0 為進、1 為出。平滑點另一側保持同一直線；split 時兩側各自獨立 */
function pullArm(p, side, v, split, same) {
  const k = 3 + side * 2, o = 8 - k; p[k] = v[0]; p[k + 1] = v[1]; if (split) { p[2] = 0; return; } if (!p[2] && !same) return; const l = hyp(v[0], v[1]), m = same ? l : hyp(p[o], p[o + 1]); if (l > 1e-6) { p[o] = -v[0] / l * m; p[o + 1] = -v[1] / l * m; }
}
const renode = (o, r) => { if (r.nodes) { const P = curvePts(r.nodes, r.closed, o.kind === 'column'); r.pts = P.map(p => p); } };
const ND = (o, r) => o.kind === 'manual' ? r.pts : r.nodes;
/** 把密集折線（SVG、內建圖形、文字）整理成少量節點，誤差約 0.1 mm */
function toNodes(r, tol = .1) {
  const P = S.clean(r.pts, r.closed), n = P.length; if (n < 3) return P.map(p => [p[0], p[1], 0]);
  const turn = P.map((_, i) => S.turnAt(P, i, r.closed)); if (n <= 8 && turn.filter(t => t > .5).length >= n - 2) return P.map(p => [p[0], p[1], 0]);
  const at = i => P[i % n], K = new Map(); turn.forEach((t, i) => { if (t > .7) K.set(i, 0); }); if (!r.closed) { K.set(0, 0); K.set(n - 1, 0); }
  if (r.closed && K.size < 2) { const f = K.size ? [...K.keys()][0] : 0; for (let q = 0; q < 4; q++) { const i = (f + Math.round(q * n / 4)) % n; if (!K.has(i)) K.set(i, 1); } }
  for (let round = 0; round < 10; round++) {
    const I = [...K.keys()].sort((a, b) => a - b), N = I.map(i => [P[i][0], P[i][1], K.get(i)]), C = curvePts(N, r.closed), add = [];
    for (let k = 0; k < (r.closed ? I.length : I.length - 1); k++) {
      const a = I[k], b = I[(k + 1) % I.length] + (k + 1 >= I.length ? n : 0); if (b - a < 2) continue; const Q = C.filter((_, j) => C.seg[j] === k); Q.push(at(b)); let m = 0;
      for (let i = a + 1; i < b; i++) { const p = at(i); let d = Infinity; for (let j = 1; j < Q.length; j++) d = Math.min(d, segDist(p, Q[j - 1], Q[j])[0]); m = Math.max(m, d); }
      if (m > tol) add.push(((a + b) >> 1) % n);
    }
    if (!add.length) break; for (const i of add) K.set(i, 1);
  }
  return [...K.keys()].sort((a, b) => a - b).map(i => [P[i][0], P[i][1], K.get(i)]);
}
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = lim(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return [hyp(a[0] + t * dx - p[0], a[1] + t * dy - p[1]), t]; }
function pairNodes(a, b, tol = .1) { // 緞面柱兩邊取相同位置的節點
  const n = a.pts.length, K = new Set([0, n - 1]), mk2 = (r, I) => I.map(i => [r.pts[i][0], r.pts[i][1], i && i < n - 1 ? 1 : 0]);
  for (let t = 0; t < 8; t++) { const I = [...K].sort((x, y) => x - y), add = []; for (const r of [a, b]) { const C = curvePts(mk2(r, I), false, true); for (let k = 0; k < I.length - 1; k++) { const Q = C.slice(k * 16, k * 16 + 17); let m = 0; for (let i = I[k] + 1; i < I[k + 1]; i++) { let d = Infinity; for (let j = 1; j < Q.length; j++) d = Math.min(d, segDist(r.pts[i], Q[j - 1], Q[j])[0]); m = Math.max(m, d); } if (m > tol) add.push((I[k] + I[k + 1]) >> 1); } } if (!add.length) break; add.forEach(i => K.add(i)); }
  const I = [...K].sort((x, y) => x - y); a.nodes = mk2(a, I); b.nodes = mk2(b, I);
}
function readyNodes(o) {
  if (!o || isLocked(o)) return false; if (o.text) { notes = ['文字要先按右側的「轉成圖形」，才能改節點。']; return false; } if (o.kind === 'photo') { notes = ['照片線條要先按右側的「轉成逐針」，才能逐點修改。']; return false; }
  if (o.kind === 'column') { for (let i = 0; i < o.rings.length; i += 2) if (!o.rings[i].nodes) pairNodes(o.rings[i], o.rings[i + 1]); } else if (o.kind !== 'manual') for (const r of o.rings) if (!r.nodes) r.nodes = toNodes(r); return true;
}
const key = (r, i) => r + ':' + i, unkey = k => k.split(':').map(Number);
function nodeHit(o, p) { let b = null, m = 9 * fat / zoom; o.rings.forEach((r, ri) => (ND(o, r) || []).forEach((q, i) => { const d = near(q, p); if (d < m) { m = d; b = [ri, i]; } })); return b; }
/** 在有控制桿的曲線上加點，形狀完全不變 */
function splitSeg(N, closed, b) {
  const n = N.length, C = curvePts(N, closed), f = C.seg.indexOf(b.i), k = C.seg.filter((s, j) => s === b.i && (closed || j < C.length - 1)).length, t = lim((b.j - f + b.t) / k, .01, .99), i2 = (b.i + 1) % n, { A, B, bent } = tangents(N, closed, b.i), p = N[b.i], q = N[i2], mix = (a, c) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
  if (!bent) { N.splice(b.i + 1, 0, [...mix(p, q), 0, 0, 0, 0, 0]); return; } const pa = armsOf(N, closed, b.i), qa = armsOf(N, closed, i2), P1 = [p[0] + A[0] / 3, p[1] + A[1] / 3], P2 = [q[0] - B[0] / 3, q[1] - B[1] / 3], a = mix(p, P1), m = mix(P1, P2), c = mix(P2, q), d = mix(a, m), e = mix(m, c), x = mix(d, e);
  setArms(p, [pa[0], pa[1], a[0] - p[0], a[1] - p[1]]); const Q = n === 1 ? p : q; setArms(Q, [c[0] - q[0], c[1] - q[1], ...(Q === p ? [p[5], p[6]] : [qa[2], qa[3]])]); N.splice(b.i + 1, 0, [...x, 1, d[0] - x[0], d[1] - x[1], e[0] - x[0], e[1] - x[1]]);
}
function addNode(o, p) {
  let b = null, m = 10 / zoom;
  o.rings.forEach((r, ri) => { const N = ND(o, r), C = o.kind === 'manual' ? null : curvePts(N, r.closed, o.kind === 'column'), Q = C || N, L = Q.length; for (let j = 0; j < (r.closed ? L : L - 1); j++) { const [d, t] = segDist(p, Q[j], Q[(j + 1) % L]); if (d < m) { m = d; b = { ri, i: C ? C.seg[j] : j, j, t }; } } });
  if (!b) return false; const put = ri => { const r = o.rings[ri], N = ND(o, r), n = N.length; if (o.kind !== 'manual' && o.kind !== 'column' && (N[b.i].length > 3 || N[(b.i + 1) % n].length > 3)) { splitSeg(N, r.closed, b); return renode(o, r); } const C = o.kind === 'manual' ? null : curvePts(N, r.closed, o.kind === 'column'), Q = C || N, a = Q[b.j], z = Q[(b.j + 1) % Q.length], q = [a[0] + (z[0] - a[0]) * b.t, a[1] + (z[1] - a[1]) * b.t]; N.splice(b.i + 1, 0, o.kind === 'manual' ? q : [...q, N[b.i][2] || N[(b.i + 1) % n][2] ? 1 : 0]); renode(o, r); };
  put(b.ri); if (o.kind === 'column') put(b.ri ^ 1); picked = new Set([key(b.ri, b.i + 1)]); commit(); return true;
}
function delNodes() {
  const o = cur(); if (!o || !picked.size) return false; const by = o.rings.map(() => new Set()); for (const k of picked) { const [r, i] = unkey(k); by[r].add(i); if (o.kind === 'column') by[r ^ 1].add(i); }
  const next = o.rings.map((r, ri) => ND(o, r).filter((_, i) => !by[ri].has(i))), min = r => r.closed ? 3 : 2, bad = next.map((N, i) => N.length < min(o.rings[i]));
  if (bad.every(Boolean)) { tell('點太少就不成形狀了。要刪掉整個物件，請切回選取工具再按 Delete。'); return true; }
  if (bad.some(Boolean)) { delete o.groups; delete o.mixed; } o.rings.forEach((r, i) => { if (o.kind === 'manual') r.pts = next[i]; else { r.nodes = next[i]; renode(o, r); } }); o.rings = o.rings.filter((_, i) => !bad[i]); picked.clear(); commit(); return true;
}
function setCorner(s) { const o = cur(); for (const k of picked) { const [r, i] = unkey(k); if (o.rings[r].nodes) { const n = o.rings[r].nodes[i]; if (n.length > 3) s ? n.length = 3 : setArms(n, [0, 0, 0, 0]); n[2] = s; if (o.kind === 'column') o.rings[r ^ 1].nodes[i][2] = s; } } o.rings.forEach(r => renode(o, r)); commit(); }
function breakAt() { // 線條：在選取的點斷開
  const o = cur(), [ri, i] = unkey([...picked][0]), r = o.rings[ri], N = ND(o, r), man = o.kind === 'manual', mk = L => { const q = { closed: false, pts: L.map(p => [p[0], p[1]]) }; if (!man) { q.nodes = L.map(p => p.slice()); renode(o, q); } return q; };
  if (r.closed) o.rings[ri] = mk([...N.slice(i), ...N.slice(0, i + 1)]); else { if (!i || i === N.length - 1) return tell('請選中間的點，才能把線斷成兩段。'); const a = mk(N.slice(0, i + 1)), b = mk(N.slice(i)); o.rings[ri] = a; const n = structuredClone({ ...o, rings: [b], name: o.name + '-2' }); n.id = uid++; objs.splice(objs.indexOf(o) + 1, 0, n); }
  picked.clear(); commit();
}

/* ---------- 畫圖工具 ---------- */
function setTool(t) {
  if (pen && pen.length > 1 && t !== tool) finish(false); setMove(false); combing = false; $('cComb').setAttribute('aria-pressed', false); tool = t; ruled = null; wsel = null; wtint = null; wparts.clear(); if (t === 'tap') fresh(); if (t === 'erase' || t === 'wand') { fresh(); workOn = ref && (ref.show || !objs.length) ? 'img' : 'sew'; if (workOn === 'img') { ref.show = true; drawRef(); } } dropPen(); lost = null; hov = null; if (!DRAW.includes(t)) pen = null; mouse = null; drag = null; picked.clear(); snapMark = null; notes = [];
  if (DRAW.includes(t) || t === 'brush') fresh(); if (upto !== null) { stop(); upto = null; $('sim').value = plan.cmds.length; }
  if (t === 'node') { more.clear(); readyNodes(cur()); } cv.style.cursor = t === 'hand' ? 'grab' : t === 'select' || t === 'node' ? '' : 'crosshair';
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.t === t); if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur(); TAP.hov = null; toolOpts(); redraw(); if (t === 'tap') tapStart();
}
function snapPt(p, e, from) {
  snapMark = null; lineUp = []; let q = [p[0], p[1]];
  if (snapOn && !(e && (e.metaKey || e.ctrlKey))) {
    let m = 9 / zoom, b = null; for (const o of objs) if (!isOff(o)) for (const r of o.rings) for (const n of r.nodes || (r.pts.length < 40 ? r.pts : [])) { if (drag && drag.skip && drag.skip.has(n)) continue; const d = near(n, p); if (d < m) { m = d; b = n; } }
    if (b) { snapMark = [b[0], b[1]]; return snapMark.slice(); } if (gridOn) q = [Math.round(p[0]), Math.round(p[1])]; else q = alignTo(q);
  }
  if (e && e.shiftKey && from) { const a = Math.round(Math.atan2(q[1] - from[1], q[0] - from[0]) / (Math.PI / 12)) * Math.PI / 12, l = near(q, from); q = [from[0] + Math.cos(a) * l, from[1] + Math.sin(a) * l]; } return q;
}
const tidy = P => P.filter((p, i) => !i || near(p, P[i - 1]) * zoom > 3);
const crossX = (a, b, c, d) => { const f = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return f(a, b, c) * f(a, b, d) < 0 && f(c, d, a) * f(c, d, b) < 0; };
function pairs(P) { // 左右左右 → 兩條邊線；使用者若點成ㄇ字順序，自動把該對對調
  const A = [], B = []; for (let i = 0; i + 1 < P.length; i += 2) { let a = P[i], b = P[i + 1]; const n = A.length; if (n && crossX(A[n - 1], a, B[n - 1], b)) [a, b] = [b, a]; A.push(a); B.push(b); } return [A, B];
}
/** 拖曳出的圓形或方形；按住 Shift 為正圓、正方 */
function holeNodes(d) { let w = d.q[0] - d.p[0], h = d.q[1] - d.p[1]; if (d.even) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; } if (Math.abs(w) < .5 || Math.abs(h) < .5) return null; const x = d.p[0] + w / 2, y = d.p[1] + h / 2; return holeShape === 'rect' ? [[d.p[0], d.p[1], 0], [d.p[0] + w, d.p[1], 0], [d.p[0] + w, d.p[1] + h, 0], [d.p[0], d.p[1] + h, 0]] : ovalNodes(x, y, w / 2, h / 2); }
/** 四個點加控制桿的橢圓，再扁邊緣也不會起伏 */
function ovalNodes(x, y, a, b) { const k = .5523; a = Math.abs(a); b = Math.abs(b); return [[x + a, y, 1, 0, -b * k, 0, b * k], [x, y + b, 1, a * k, 0, -a * k, 0], [x - a, y, 1, 0, b * k, 0, -b * k], [x, y - b, 1, -a * k, 0, a * k, 0]]; }
/** 目前的點可以畫成什麼物件；點不夠時回傳 err */
function shapeOf(P, t, closed) {
  const arms = P.some(p => p[3] || p[4] || p[5] || p[6]), ring = c => { const r = { closed: c, nodes: P, pts: [] }; renode({}, r); return r; }, no = err => ({ err }); let o = null, note = '';
  if (t === 'fill') { if (P.length < (arms ? 2 : 3)) return no('色塊至少要 3 個點，或 2 個有控制桿的點。'); o = { name: '色塊', kind: 'fill', type: fillType, ...(fillGap && { spacing: fillGap }), rings: [ring(true)] }; }
  else if (t === 'line') { if (P.length < 2) return no(''); const c = closed && P.length > (arms ? 1 : 2); o = { name: '線條', kind: 'line', type: lineType, width: lineW, ...(lineTaper && !c && lineType === 'satinline' && { taper: lineTaper }), ...(lineType === 'hair' && { fringe: 2.5, lean: -15, spacing: .9 }), rings: [ring(c)] }; }
  else if (t === 'column') { if (P.length < 4) return no('緞面柱至少要兩對、共 4 個點。'); const [A, B] = pairs(P); o = { name: '緞面柱', kind: 'column', type: 'column', ...(colTaper && { taper: colTaper }), rings: [A, B].map(N => ({ closed: false, nodes: N, pts: [] })) }; o.rings.forEach(r => renode(o, r)); if (P.length % 2) note = '最後一個點沒有成對，已略過。'; }
  else if (t === 'manual') { if (P.length < 2) return no(''); o = { name: '逐針', kind: 'manual', type: 'raw', rings: [{ closed: false, pts: P.map(p => [p[0], p[1]]) }] }; }
  else if (t === 'hole') { if (P.length < (arms ? 2 : 3)) return no('洞至少要 3 個點，或 2 個有控制桿的點。'); o = { rings: [ring(true)] }; }
  return { o, note };
}
function finish(closed) {
  const t = tool === 'pen' ? penAs : tool, half = (halfOK || !closed) && ['fill', 'line'].includes(t) && !resume ? joinHalf(tidyPen(), t) : null, P = half ? half.P : tidyPen(), { o, note, err } = shapeOf(P, t, half ? half.closed : closed); halfOK = false; if (err !== undefined) { if (P.length > 1) tell(err); else { dropPen(); draw(); } return; }
  if (resume) return endResume(o); dropPen(); if (t === 'hole') return punch(o.rings[0]); if (note) notes = [note];
  mouse = null; const n = add({ color: ink, ...o }); n.name += ' ' + objs.filter(q => q.name.startsWith(o.name)).length; likeRef(n); if (!half) symCopy(n); placeAll(n); commit();
}
let autoInk = true;
/** 從色塊挖掉 cut（奇偶規則的輪廓），保留分塊、圖層與針法；回傳是否真的有挖到 */
function carve(o, cut) {
  const c = S.bbox(cut), sep = g => { const b = S.bbox(g); return b.x0 > c.x1 || b.x1 < c.x0 || b.y0 > c.y1 || b.y1 < c.y0; }, big = g => { const b = S.bbox(g); return b.w * b.h > .5; }; if (sep(o.rings)) return false; const B = [{ rings: cut, rule: 'evenodd' }];
  if (!cut.some(r => r.pts.some(p => S.inside(o.rings, p[0], p[1], o.rule))) && !o.rings.some(r => r.pts.some(p => S.inside(cut, p[0], p[1], 'evenodd')))) return false;
  if (o.groups) setParts(o, partsOf(o).flatMap(g => sep(g) ? [g] : S.parts(bool([{ rings: g, rule: 'evenodd' }], B, 'destination-out')).filter(big)));
  else { const r = S.parts(bool([o], B, 'destination-out')).filter(big); if (!r.length) setParts(o, []); else { o.rings = r.flat(); o.rule = 'evenodd'; delete o.text; if (o.start) o.start = null; } } return true;
}
/** 物件實際蓋住的範圍；inset 為往內縮的距離（mm） */
function coverOf(o, inset) {
  let A; if (o.kind === 'fill') A = [{ rings: o.rings, rule: o.rule }]; else if (o.kind === 'column') A = partsOf(o).map(([a, b]) => ({ rings: [S.columnRing(a.pts, b.pts, o.taper)], rule: 'nonzero' }));
  else if (o.kind === 'line' && ['satinline', 'zigzag', 'estitch'].includes(S.resolveType(o))) A = o.rings.map(r => { const b = S.bbox([r]), h = o.width / 2 + .2; return { stroke: r.closed ? [...r.pts, r.pts[0]] : r.pts, w: o.width, rings: [{ closed: true, pts: [[b.x0 - h, b.y0 - h], [b.x1 + h, b.y1 + h]] }] }; }); else return [];
  if (o.kind === 'line' && o.taper && S.resolveType(o) === 'satinline') A = A.map((a, i) => o.rings[i].closed ? a : { rings: [S.taperRing(o.rings[i].pts, o.taper, o.width)], rule: 'nonzero' });
  let R = bool(A, [], 'source-over'); if (inset > 0 && R.length) R = bool([{ rings: R, rule: 'evenodd' }], R.map(r => ({ stroke: [...r.pts, r.pts[0]], w: inset * 2 })), 'destination-out'); return R;
}
/** 用選取的圖形挖空下方所有色塊；drop：挖完把圖形本身拿掉，變成純粹的洞 */
function knockout(drop) {
  const L = selected().filter(o => !isOff(o)), top = new Set(L); if (!L.length) return; if (drop && L.some(isLocked)) return tell('選取的物件已鎖定，請先解鎖。'); let n = 0, any = false;
  if (!drop) return thinOut(L, top);
  for (const o of L) { const c = coverOf(o, 0); if (!c.length) continue; any = true; for (const q of objs.slice(0, objs.indexOf(o))) if (!top.has(q) && q.kind === 'fill' && !isLocked(q) && !isOff(q) && carve(q, c)) n++; }
  if (!any) return tell('這個圖形太細，沒有可以鏤空的面積。請選色塊、文字、緞面柱或較寬的線條。'); if (!n) return tell('下方沒有重疊的色塊可以鏤空（鎖定或隱藏的不會處理）。'); objs = objs.filter(o => !top.has(o)); sel = null; more.clear(); notes = [`已鏤空下方 ${n} 個色塊。`]; commit();
}
const areaOf = R => R.reduce((s, r) => s + r.pts.reduce((t, p, i) => { const q = r.pts[(i + 1) % r.pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, 0), wideOf = g => { const l = g.reduce((s, r) => s + runLenOf([...r.pts, r.pts[0]]), 0), a = Math.abs(ringArea(g)); return l ? 2 * a / l : 0; };
/** 一塊（外框加洞）的面積，不受輪廓方向影響 */
const ringArea = g => { const A = g.map(r => Math.abs(areaOf([r]))), m = Math.max(...A, 0); return 2 * m - A.reduce((s, v) => s + v, 0); };
/** 減少厚度：拿掉被上層蓋住的底層。上層的洞如果已被更上面的圖形（例如眼睛亮點）補滿，洞下面也一起拿掉，不留零碎小塊 */
function thinOut(L, top) {
  const eo = rings => ({ rings, rule: 'evenodd' }), covers = new Map(), cov = o => { if (!covers.has(o)) covers.set(o, coverOf(o, 0)); return covers.get(o); }, all = A => { const T = A.map(cov).filter(c => c.length).map(eo); return T.length ? bool(T, [], 'source-over') : []; };
  const live = o => !isOff(o) && ['fill', 'line', 'column'].includes(o.kind) && !o.fx, was = snap(), D0 = density(), cuts = [], traps = new Set(); let n = 0, any = false, thin = false;
  for (const q of objs.slice()) {
    if (top.has(q) || q.kind !== 'fill' || isLocked(q) || isOff(q)) continue; const at = objs.indexOf(q), mine = L.filter(o => objs.indexOf(o) > at && live(o)); if (!mine.length) continue;
    const b = S.bbox(q.rings), C = all(mine.filter(o => { const c = S.bbox(o.rings), w = o.width || 0; return c.x0 - w < b.x1 && c.x1 + w > b.x0 && c.y0 - w < b.y1 && c.y1 + w > b.y0; })); if (!C.length) continue; any = true;
    const over = all(objs.slice(at + 1).filter(o => live(o) && o.spacing <= .6)), shown = g => { const r = S.parts(bool([eo(g)], [eo(over)], 'destination-out')); return r.some(p => wideOf(p) > .25); }; // 上層全部加起來還蓋不到的地方
    let keep = []; for (const g of S.parts(C)) { const big = g.reduce((a, r) => Math.abs(areaOf([r])) > Math.abs(areaOf([a])) ? r : a); keep.push(big); for (const h of g) if (h !== big) { if (shown([h])) keep.push(h); else for (const o of mine) traps.add(o); } }
    let cut = bool([eo(keep)], keep.map(r => ({ stroke: [...r.pts, r.pts[0]], w: overlap * 2 })), 'destination-out'); const G = S.parts(cut).filter(g => wideOf(g) >= 1.2 && S.parts(bool([eo(g)], [{ rings: q.rings, rule: q.groups ? 'evenodd' : q.rule }], 'destination-in')).some(p => wideOf(p) >= 1.2)); /* 真的還有一塊底層可挖才動手，重複按不會越挖越多 */ if (!G.length) { thin = true; continue; } cut = G.flat();
    const old = { rings: q.rings, rule: q.groups ? 'evenodd' : q.rule }; if (!carve(q, cut)) continue; n++; cuts.push({ cut, old }); const P = partsOf(q); if (P.length > 1) { const main = Math.max(...P.map(ringArea)), left = P.filter(g => ringArea(g) === main || ringArea(g) > 60 || shown(g)); if (left.length < P.length) setParts(q, left); }
  }
  if (!any) return tell('下方沒有重疊的色塊可以鏤空，或這個圖形沒有可以鏤空的面積。'); if (!n) return tell(thin ? '下方沒有夠大的底層可以再挖（已經鏤空過，或圖形太細），所以沒有變更。' : '下方沒有重疊的色塊可以鏤空（鎖定或隱藏的不會處理）。');
  for (const o of traps) trapHoles(o); regen(); const D1 = density(), before = layersIn(cuts, D0), after = layersIn(cuts, D1), thick = D => [...D.values()].reduce((s, v) => s + Math.max(0, v - 4), 0); // thick：超過 4 層的部分加總，看整體有沒有變厚
  if (after > before - .15 || thick(D1) > thick(D0) * 1.03 + 1) { const k = [sel, [...more]]; load(was); sel = k[0]; more = new Set(k[1]); refresh(); return tell('這裡鏤空後不會變薄，所以沒有變更。'); }
  notes = [`已鏤空下方 ${n} 個色塊，重疊處平均由 ${before.toFixed(1)} 層減為 ${after.toFixed(1)} 層。`]; commit();
}
/** 真正挖掉底層的範圍內（挖的形狀與原本底層的交集），平均疊了幾層線；D 為 density() 的結果 */
function layersIn(cuts, D) { const K = new Set(); for (const { cut: c, old } of cuts) { const b = S.bbox(c); for (let x = Math.floor(b.x0); x <= b.x1; x++) for (let y = Math.floor(b.y0); y <= b.y1; y++) if (S.inside(c, x + .5, y + .5, 'evenodd') && S.inside(old.rings, x + .5, y + .5, old.rule)) K.add(x + ',' + y); } let s = 0; for (const k of K) s += D.get(k) || 0; return K.size ? s / K.size : 0; }
/** 洞下面沒有底層了，把洞縮小一點，讓深色往亮點底下多伸進去，接縫才不會露布 */
function trapHoles(o, by = .3) {
  if (o.kind !== 'fill' || isLocked(o) || o.groups || o.trapped || o.rings.length < 2) return; const top = objs.slice(objs.indexOf(o) + 1).filter(q => q.kind === 'fill' && !isOff(q)), main = o.rings.reduce((a, r) => Math.abs(areaOf([r])) > Math.abs(areaOf([a])) ? r : a);
  for (const r of o.rings) { if (r === main) continue; const c = S.bbox([r]), x = (c.x0 + c.x1) / 2, y = (c.y0 + c.y1) / 2; if (!top.some(q => S.inside(q.rings, x, y, q.rule)) || Math.min(c.w, c.h) < by * 3) continue; const kx = 1 - 2 * by / c.w, ky = 1 - 2 * by / c.h; mapPts([{ rings: [r] }], p => [x + (p[0] - x) * kx, y + (p[1] - y) * ky]); } o.trapped = true;
}
function carveProps(P) {
  if (!selected().some(o => ['fill', 'column', 'line'].includes(o.kind))) return; const e = mk('input', { type: 'number', min: 0, max: 2, step: .1, value: overlap }); e.setAttribute('aria-label', '鏤空時保留的重疊'); e.onchange = () => { overlap = lim(+e.value || 0, 0, 2); e.value = overlap; };
  P.append(mk('h2', { textContent: '鏤空', style: 'margin-top:12px' }), mk('div', { className: 'f' }, mk('label', {}, '邊緣重疊（mm）'), e), mk('div', { className: 'row' }, button('鏤空下層', '挖掉被這個圖形蓋住的部分，減少厚度；邊緣留一點重疊才不會露縫', () => knockout(false)), button('當成洞挖掉', '照這個形狀挖穿下方色塊，並移除這個圖形', () => knockout(true)), button('藏線', '後面圖形的線穿過這個圖形時，把裡面那段剪掉；完全在裡面的線（眼睛、嘴巴）會留著', tuckLines)));
}
function punch(h) {
  if (holeAll) { let k = 0; for (const o of objs.slice()) if (o.kind === 'fill' && !isLocked(o) && !isOff(o) && carve(o, [h])) k++; if (!k) return tell('洞沒有碰到任何色塊（鎖定或隱藏的不會處理）。'); patchHole(h); notes = [`已挖穿 ${k} 個色塊。`]; return commit(); }
  const T = selected().filter(o => o.kind === 'fill' && !isLocked(o) && h.pts.some(p => S.inside(o.rings, p[0], p[1], o.rule))); if (!T.length) { const o = objs.slice().reverse().find(o => o.kind === 'fill' && !isLocked(o) && !isOff(o) && h.pts.some(p => S.inside(o.rings, p[0], p[1], o.rule))); if (o) T.push(o); }
  if (!T.length) return tell('這裡沒有色塊可以挖洞。請畫在色塊裡面。'); let n = 0;
  for (const o of T) {
    const inn = h.pts.map(p => S.inside(o.rings, p[0], p[1], o.rule)); if (!inn.some(Boolean)) continue; n++;
    if (inn.every(Boolean) && !o.groups) { const c = S.bbox([h]), q = o.rings.length === 1 ? 'evenodd' : o.rule, r = structuredClone(h); if (q === 'nonzero') { const area = P => P.reduce((s, p, i) => { const z = P[(i + 1) % P.length]; return s + p[0] * z[1] - z[0] * p[1]; }, 0), out = o.rings.reduce((s, r) => Math.abs(area(r.pts)) > Math.abs(s) ? area(r.pts) : s, 0); if (area(r.pts) * out > 0) { r.nodes.reverse(); for (const p of r.nodes) if (p.length > 3) setArms(p, [p[5], p[6], p[3], p[4]]); renode(o, r); } } o.rule = q; o.rings.push(r); }
    else carve(o, [h]);
  }
  if (n) patchHole(h); if (!n) return tell('洞沒有碰到選取的色塊。請畫在色塊裡面，或先取消選取。'); commit();
}

/* ---------- 合併、挖空、切割 ---------- */
/** 以每公釐最多 20 點的精度計算兩組圖形的合併、相減、相交 */
function bool(A, B, op, res = 20) {
  const b = S.bbox([...A, ...(op === 'source-over' ? B : [])].flatMap(o => o.rings)), k = Math.min(res, 3000 / Math.max(b.w, b.h, 1)), w = Math.ceil(b.w * k) + 8, h = Math.ceil(b.h * k) + 8, layer = L => { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true }); for (const o of L) { if (o.stroke) { q.lineCap = q.lineJoin = 'round'; q.lineWidth = o.w * k; q.beginPath(); o.stroke.forEach((p, i) => q[i ? 'lineTo' : 'moveTo']((p[0] - b.x0) * k + 4, (p[1] - b.y0) * k + 4)); if (o.stroke.length === 1) q.lineTo((o.stroke[0][0] - b.x0) * k + 4.01, (o.stroke[0][1] - b.y0) * k + 4); q.stroke(); continue; } q.beginPath(); for (const r of o.rings) { r.pts.forEach((p, i) => q[i ? 'lineTo' : 'moveTo']((p[0] - b.x0) * k + 4, (p[1] - b.y0) * k + 4)); q.closePath(); } q.fill(o.rule || 'nonzero'); } return [c, q]; };
  const [, q] = layer(A), [c2] = layer(B); q.globalCompositeOperation = op; q.drawImage(c2, 0, 0); const D = q.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = D[i * 4 + 3];
  return S.trace(a, w, h, .5).map(P => ({ closed: true, pts: P.map(p => [(p[0] + .5 - 4) / k + b.x0, (p[1] + .5 - 4) / k + b.y0]) })).filter(r => { const e = S.bbox([r]); return Math.max(e.w, e.h) > .4; });
}
function setShape(o, rings) { if (!rings.length) return false; o.rings = rings; o.rule = 'evenodd'; for (const k of ['groups', 'mixed', 'auto', 'text']) delete o[k]; return true; }
function combine(op) {
  const L = selected().filter(o => o.kind === 'fill' && !isLocked(o)); if (L.length < 2) return tell('請先選取兩個以上重疊的色塊。'); const [low, ...up] = L; let ok;
  if (op === 'union') { ok = setShape(low, bool([low], up, 'source-over')); objs = objs.filter(o => !up.includes(o)); }
  else if (op === 'minus') { ok = setShape(low, bool([low], up, 'destination-out')); if (ok) objs = objs.filter(o => !up.includes(o)); }
  else if (op === 'under') { const cutBy = L.map((o, i) => L.slice(i + 1).map(q => ({ rings: q.rings, rule: q.rule }))); L.forEach((o, i) => { if (cutBy[i].length && !setShape(o, bool([o], cutBy[i], 'destination-out'))) objs = objs.filter(q => q !== o); }); ok = true; }
  else { let R = { rings: low.rings, rule: low.rule }; for (const q of up) { R = { rings: bool([R], [q], 'destination-in'), rule: 'evenodd' }; if (!R.rings.length) break; } ok = R.rings.length && setShape(low, R.rings); if (ok) objs = objs.filter(o => !up.includes(o)); }
  if (!ok) return tell('這樣處理後不會剩下任何形狀，所以沒有變更。'); select(objs.includes(low) ? low.id : L[L.length - 1].id); commit();
}
function splitObj(o) { // 不相連的部分拆成個別物件
  const G = o.kind === 'fill' ? S.parts(o.rings.map(r => ({ ...r, closed: true }))) : o.kind === 'column' ? o.rings.filter((_, i) => i % 2 === 0).map((r, i) => [r, o.rings[i * 2 + 1]]) : o.rings.map(r => [r]); if (G.length < 2) return tell('這個物件只有一塊，沒有可以拆開的部分。');
  const L = G.map((rings, i) => { const n = structuredClone({ ...o, rings }); for (const k of ['groups', 'mixed', 'auto', 'text']) delete n[k]; n.start = null; n.id = uid++; n.name = `${o.name}-${i + 1}`; return n; }); objs.splice(objs.indexOf(o), 1, ...L); select(L[0].id); for (const n of L.slice(1)) more.add(n.id); commit();
}
function knife(p, q) {
  let T = selected().filter(o => !isLocked(o)); if (!T.length) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], o = hit(m); if (o) T = [o]; } if (!T.length) return tell('請先選取要切開的物件，或把切線畫過色塊中央。');
  const l = near(p, q), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], side = a => u[0] * (a[1] - p[1]) - u[1] * (a[0] - p[0]); let done = 0, skip = 0; const keep = [];
  for (const o of T) {
    let L = []; if (o.kind === 'fill') {
      const R = 2000, at = (a, b) => [p[0] + u[0] * a - u[1] * b, p[1] + u[1] * a + u[0] * b], b = S.bbox(o.rings), big = [at(-R, 0), at(R, 0), at(R, R), at(-R, R)]; let H = big; for (const [ax, lo, s] of [[0, b.x0 - 1, 1], [0, b.x1 + 1, -1], [1, b.y0 - 1, 1], [1, b.y1 + 1, -1]]) { const N = []; H.forEach((a, i) => { const z = H[(i + 1) % H.length], da = (a[ax] - lo) * s, dz = (z[ax] - lo) * s; if (da >= 0) N.push(a); if (da * dz < 0) { const t = da / (da - dz); N.push([a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t]); } }); H = N; }
      if (H.length > 2) { const h = [{ rings: [{ closed: true, pts: H }], rule: 'nonzero' }]; L = [bool([o], h, 'destination-in'), bool([o], h, 'destination-out')].filter(r => r.length).map(rings => { const n = structuredClone(o); setShape(n, rings); return n; }); }
    } else if (o.kind === 'line' || o.kind === 'manual') {
      const out = []; for (const r of o.rings) { const Q = r.closed ? [...r.pts, r.pts[0]] : r.pts; let c = [Q[0]], first = null, cuts = 0; for (let i = 1; i < Q.length; i++) { const a = side(Q[i - 1]), b = side(Q[i]); if (a * b < 0 || (a === 0 && b !== 0 && i > 1 && c.length > 1)) { const t = a / (a - b), m = [Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * t, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t]; c.push(m); out.push(c); cuts++; c = [m]; } c.push(Q[i]); } if (r.closed && cuts) { const k = out.length - cuts; out[k] = [...c, ...out[k].slice(1)]; } else out.push(c); }
      if (out.length > o.rings.length) L = out.map(P => ({ ...structuredClone(o), rings: [{ closed: false, pts: P }] }));
    } else skip++;
    if (L.length > 1) { L.forEach((n, i) => { n.id = uid++; n.start = null; n.name = `${o.name}-${i + 1}`; }); objs.splice(objs.indexOf(o), 1, ...L); done++; keep.push(...L); }
  }
  if (!done) return tell(skip ? '緞面柱和照片線條不能切割。緞面柱可以用節點工具加點或刪點。' : '切線沒有通過選取的物件。'); select(keep[0].id); for (const n of keep.slice(1)) more.add(n.id); commit();
}
function toManual(o) { // 依目前算出的針跡，拆成可逐針移動的物件
  const L = []; let c = o.start || [0, 0]; for (const e of S.expand(o)) { const rings = []; for (const run of S.objectRuns(e, c)) { const P = run.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]), z = rings[rings.length - 1]; if (z && near(z.pts[z.pts.length - 1], P[0]) < 1) z.pts.push(...P); else rings.push({ closed: false, pts: P }); c = run[run.length - 1]; } for (const r of rings) r.pts = r.pts.filter((p, i, A) => !i || near(p, A[i - 1]) >= .05); if (rings.length) L.push({ ...DEF, id: uid++, name: o.name + ' 逐針', kind: 'manual', type: 'raw', color: e.color, rings, trim: o.trim }); }
  if (!L.length) return; objs.splice(objs.indexOf(o), 1, ...L); select(L[0].id); notes = ['已轉成逐針。之後不能再改密度、針向等設定，需要時請按「復原」。']; commit();
}

/* ---------- 橡皮擦與魔術棒 ---------- */
const pack = m => { const o = []; let v = 0, n = 0; for (let i = 0; i < m.length; i++) { if (m[i] === v) n++; else { o.push(n.toString(36)); v = m[i]; n = 1; } } o.push(n.toString(36)); return v || o.length > 1 ? o.join(',') : ''; };
/** 底圖被去除的範圍；rle 為 0/1 交替的長度，會跟著復原與專案檔保存 */
function setMask(rle) {
  const N = ref.W * ref.H, m = new Uint8Array(N); if (rle) { let i = 0, v = 0; for (const t of rle.split(',')) { const n = parseInt(t, 36) || 0; if (v) m.fill(1, i, Math.min(N, i + n)); i += n; v = 1 - v; } } ref.m = m; ref.rle = rle; const px = new Uint8ClampedArray(ref.orig); if (rle) for (let i = 0; i < N; i++) if (m[i]) px[i * 4 + 3] = 0; ref.px = px;
  const c = document.createElement('canvas'); c.width = ref.W; c.height = ref.H; c.getContext('2d').putImageData(new ImageData(px, ref.W, ref.H), 0, 0); ref.cvs = c;
}
function changeMask(f) { const m = ref.m ? ref.m.slice() : new Uint8Array(ref.W * ref.H); f(m); setMask(pack(m)); saveRef(); wsel = null; commit(); }
const onImg = () => !!ref && workOn === 'img', toPx = p => [(p[0] - ref.x) * ref.W / ref.w + ref.W / 2, (p[1] - ref.y) * ref.W / ref.w + ref.H / 2];
function eraseImg(P) {
  const c = document.createElement('canvas'), k = ref.W / ref.w; c.width = ref.W; c.height = ref.H; const q = c.getContext('2d', { willReadFrequently: true }), Q = P.map(toPx); q.lineCap = q.lineJoin = 'round'; q.lineWidth = brush * k; q.beginPath(); Q.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (Q.length === 1) q.lineTo(Q[0][0] + .01, Q[0][1]); q.stroke();
  const a = q.getImageData(0, 0, ref.W, ref.H).data; changeMask(m => { for (let i = 0; i < m.length; i++) if (a[i * 4 + 3] > 127) m[i] = restore ? 0 : 1; });
}
/** 物件的最小可刪單位：色塊的每一塊、輪廓線的每一筆 */
function partsOf(o) { if (o.kind === 'column') return o.rings.filter((_, i) => i % 2 === 0).map((r, i) => [r, o.rings[i * 2 + 1]]); if (o.kind !== 'fill') return o.rings.map(r => [r]); if (o.groups) { let i = 0; return o.groups.map(n => o.rings.slice(i, i += n)); } return S.parts(o.rings.map(r => (r.closed = true, r))); }
function setParts(o, G) { // 沒有剩下任何部分時刪除物件
  if (!G.length) { objs = objs.filter(q => q !== o); return; } const had = !!o.groups; o.rings = G.flat(); delete o.text; if (had) o.groups = G.map(g => g.length); if (o.start) o.start = null;
}
function eraseSew(P) {
  const R = brush / 2, b = S.bbox([{ pts: P }]), out = r => { const e = S.bbox([r]); return e.x0 > b.x1 + R || e.x1 < b.x0 - R || e.y0 > b.y1 + R || e.y1 < b.y0 - R; }, dst = p => { let d = P.length > 1 ? Infinity : near(p, P[0]); for (let i = 1; i < P.length; i++) d = Math.min(d, segDist(p, P[i - 1], P[i])[0]); return d; }; let n = 0;
  for (const o of (selected().length ? selected() : objs).slice()) {
    if (isLocked(o) || isOff(o)) continue; let hit = false; const G = [];
    for (const g of partsOf(o)) {
      if (g.every(out)) { G.push(g); continue; }
      if (o.kind === 'fill') { const q = [{ rings: g, rule: 'evenodd' }], C = document.createElement('canvas').getContext('2d'); C.beginPath(); for (const r of g) { r.pts.forEach((p, i) => C[i ? 'lineTo' : 'moveTo'](p[0], p[1])); C.closePath(); } const path = P.some(p => C.isPointInPath(p[0], p[1], 'evenodd')) || g.some(r => r.pts.some((p, i) => dst(p) < R || segHit(p, r.pts[(i + 1) % r.pts.length], P, R))); if (!path) { G.push(g); continue; } hit = true; G.push(...S.parts(bool(q, [{ stroke: P, w: brush }], 'destination-out'))); }
      else { // 線、輪廓線、逐針：去掉筆刷碰到的點，斷成幾段
        const col = o.kind === 'column', [A, B] = g, D = A.closed ? [...A.pts, A.pts[0]] : A.pts, dense = col || o.kind === 'line' ? null : D, src = dense || D, T = col ? B.pts : null, Z = []; let run = [], cut = false;
        const step = (p, q) => { const c = q ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : p; if (dst(c) < R) { cut = true; if (run.length > 1) Z.push(run); run = []; } else run.push([p, q]); };
        for (let i = 0; i < src.length; i++) { if (i && !dense) { const m = Math.min(200, Math.floor(near(src[i - 1], src[i]) / .3)); for (let j = 1; j <= m; j++) { const t = j / (m + 1), L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; step(L(src[i - 1], src[i]), T && L(T[i - 1], T[i])); } } step(src[i], T && T[i]); } if (run.length > 1) Z.push(run);
        if (!cut) { G.push(g); continue; } hit = true; if (A.closed && Z.length > 1 && near(Z[0][0][0], Z[Z.length - 1][Z[Z.length - 1].length - 1][0]) < .01) { const z = Z.pop(); Z[0] = [...z, ...Z[0].slice(1)]; } for (const z of Z) G.push([{ closed: false, pts: z.map(q => q[0]) }, ...(col ? [{ closed: false, pts: z.map(q => q[1]) }] : [])]);
      }
    }
    if (hit) { n++; setParts(o, G); }
  }
  if (!n) return draw(); wparts.clear(); commit();
}
const segHit = (a, b, P, R) => P.some((p, i) => segDist(p, a, b)[0] < R || i && crossX(a, b, P[i - 1], p));
/** 底圖上顏色相近的範圍；多選 1 像素，避免留下淺色毛邊 */
function wandImg(p, add, sub) {
  const [fx, fy] = toPx(p), x0 = Math.floor(fx), y0 = Math.floor(fy), W = ref.W, H = ref.H, N = W * H, d = ref.px; if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H || d[(y0 * W + x0) * 4 + 3] < 128) return tell('請點在底圖還看得到的地方。');
  const at = i => Photo.lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), s = y0 * W + x0, a = [0, 0, 0]; let n = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const x = x0 + k, y = y0 + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = at(y * W + x); a[0] += q[0]; a[1] += q[1]; a[2] += q[2]; n++; } const c = a.map(v => v / n), ok = i => { if (d[i * 4 + 3] < 128) return false; const q = at(i); return (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2 < tol * tol; }, M = new Uint8Array(N);
  if (contig) { const st = [s], seen = new Uint8Array(N); seen[s] = 1; while (st.length) { const i = st.pop(); if (i !== s && !ok(i)) continue; M[i] = 1; const x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !seen[j]) { seen[j] = 1; st.push(j); } } } else for (let i = 0; i < N; i++) M[i] = ok(i) ? 1 : 0;
  const G = M.slice(); for (let i = 0; i < N; i++) if (M[i]) { const x = i % W; if (x) G[i - 1] = 1; if (x < W - 1) G[i + 1] = 1; if (i >= W) G[i - W] = 1; if (i < N - W) G[i + W] = 1; }
  const old = wsel; wsel = (add || sub) && old ? old.map((v, i) => sub ? v && !G[i] ? 1 : 0 : v || G[i] ? 1 : 0) : sub ? null : G; tint(); toolOpts(); draw();
}
function tint() { if (!wsel || !wsel.some(Boolean)) { wsel = null; wtint = null; return; } const c = document.createElement('canvas'), W = c.width = ref.W, H = c.height = ref.H, I = new ImageData(W, H); for (let i = 0; i < wsel.length; i++) if (wsel[i]) { const x = i % W, e = !x || x === W - 1 || i < W || i >= W * (H - 1) || !wsel[i - 1] || !wsel[i + 1] || !wsel[i - W] || !wsel[i + W]; I.data.set(e ? [211, 18, 143, 255] : [211, 18, 143, 95], i * 4); } c.getContext('2d').putImageData(I, 0, 0); wtint = c; }
function wandSew(p, add, sub) {
  let f = null; for (const o of objs.slice().reverse()) { if (isLocked(o) || isOff(o)) continue; const G = partsOf(o), i = G.findIndex(g => o.kind === 'fill' ? S.inside(g, p[0], p[1], 'evenodd') : o.kind === 'column' && S.inside([{ pts: [...g[0].pts, ...g[1].pts.slice().reverse()] }], p[0], p[1], 'nonzero') || g.some(r => { const P = r.closed ? [...r.pts, r.pts[0]] : r.pts; return P.some((q, j) => j && segDist(p, P[j - 1], q)[0] < Math.max(o.kind === 'line' ? o.width / 2 : 0, 3 / zoom)); })); if (i >= 0) { f = [o, i, G.length]; break; } }
  if (!add && !sub) wparts.clear(); if (f) { const [o, i, n] = f, T = wparts.get(o.id) || new Set(); for (const k of contig ? [i] : Array.from({ length: n }, (_, k) => k)) sub ? T.delete(k) : T.add(k); T.size ? wparts.set(o.id, T) : wparts.delete(o.id); } toolOpts(); draw();
}
const wandHas = () => onImg() ? !!wsel : wparts.size > 0;
function wandCut(keep) {
  if (!wandHas()) return tell('請先用魔術棒點選要處理的部分。'); if (onImg()) { const w = wsel; changeMask(m => { for (let i = 0; i < m.length; i++) if (keep ? !w[i] : w[i]) m[i] = 1; }); }
  else { const W = new Map(wparts); wparts.clear(); for (const o of objs.slice()) { const T = W.get(o.id); if (isLocked(o) || isOff(o) || !T && !keep) continue; setParts(o, partsOf(o).filter((_, i) => !!(T && T.has(i)) === keep)); } commit(); } toolOpts();
}
/** 魔術棒選到的部分獨立成新物件，方便單獨換色或改針法 */
function wandSplit() { const N = []; for (const [id, T] of wparts) { const o = objs.find(q => q.id === id), G = partsOf(o); if (T.size === G.length) { N.push(o); continue; } const n = structuredClone({ ...o, name: o.name + ' 選取' }); n.id = uid++; objs.splice(objs.indexOf(o) + 1, 0, n); setParts(n, G.filter((_, i) => T.has(i)).map(g => structuredClone(g))); setParts(o, G.filter((_, i) => !T.has(i))); N.push(n); } wparts.clear(); if (!N.length) return; setTool('select'); select(N[0].id); for (const n of N.slice(1)) more.add(n.id); commit(); }

/* ---------- 變形與排列 ---------- */
const boxOf = L => S.bbox(L.flatMap(o => o.rings));
const norm = a => { a = ((a + 90) % 180 + 180) % 180 - 90; return +a.toFixed(2); };
function rotateObjs(L, v, x, y) { const a = v * Math.PI / 180, C = Math.cos(a), Z = Math.sin(a); mapPts(L, p => [x + (p[0] - x) * C - (p[1] - y) * Z, y + (p[0] - x) * Z + (p[1] - y) * C]); for (const o of L) { if (o.text) o.text.rot = (o.text.rot + v) % 360; o.fxAngle = (o.fxAngle + v) % 360; o.angle = norm(o.angle + v); } }
function mirror(h) { const L = selected().filter(o => !isLocked(o)), b = boxOf(L), s = h ? b.x0 + b.x1 : b.y0 + b.y1; if (!L.length) return; mapPts(L, p => h ? [s - p[0], p[1]] : [p[0], s - p[1]]); for (const o of L) { delete o.text; o.angle = norm(-o.angle); o.fxAngle = h ? 180 - o.fxAngle : -o.fxAngle; } commit(); }
function align(k) {
  const L = selected().filter(o => !isLocked(o)), b = boxOf(L), I = L.map(o => ({ o, b: S.bbox(o.rings) })), mv = (e, x, y) => mapPts([e.o], p => [p[0] + x, p[1] + y]); if (L.length < 2) return;
  if (k === 'dx' || k === 'dy') { const [a, w] = k === 'dx' ? ['x0', 'w'] : ['y0', 'h']; I.sort((p, q) => p.b[a] + p.b[w] / 2 - q.b[a] - q.b[w] / 2); const c = e => e.b[a] + e.b[w] / 2, f = c(I[0]), l = c(I[I.length - 1]); I.forEach((e, i) => { const d = f + (l - f) * i / (I.length - 1) - c(e); k === 'dx' ? mv(e, d, 0) : mv(e, 0, d); }); }
  else for (const e of I) { const c = e.b; mv(e, k === 'l' ? b.x0 - c.x0 : k === 'c' ? (b.x0 + b.x1 - c.x0 - c.x1) / 2 : k === 'r' ? b.x1 - c.x1 : 0, k === 't' ? b.y0 - c.y0 : k === 'm' ? (b.y0 + b.y1 - c.y0 - c.y1) / 2 : k === 'b' ? b.y1 - c.y1 : 0); } commit();
}
function order(d) { const L = new Set(selected()); if (!L.size) return; const A = d > 0 ? objs.slice().reverse() : objs.slice(); for (let i = 1; i < A.length; i++) if (L.has(A[i]) && !L.has(A[i - 1])) { if (A[i].layer !== A[i - 1].layer) A[i].layer = A[i - 1].layer; else [A[i], A[i - 1]] = [A[i - 1], A[i]]; } /* 到了圖層邊緣就換到隔壁圖層 */ objs = d > 0 ? A.reverse() : A; commit(); }
function paste(L, d, tag = '') { if (!L.length) return; const N = L.map(o => { const n = structuredClone(o); n.id = uid++; n.lock = false; n.name += tag; if (!layerOf(n) || isLocked(n) || isOff(n)) n.layer = drawLayer().id; return n; }); regroup(N); mapPts(N, p => [p[0] + d, p[1] + d]); objs.push(...N); select(N[0].id); for (const n of N.slice(1)) more.add(n.id); commit(); return N; }
function dup() { paste(selected(), 6, ' 複本'); }
function del() { const L = new Set(selected().filter(o => !isLocked(o))); if (!L.size) return tell('這個物件已鎖定。請先在右側取消鎖定。'); objs = objs.filter(o => !L.has(o)); sel = null; more.clear(); commit(); }

/* ---------- 控制點 ---------- */
function handles() {
  const L = selected().filter(o => !isLocked(o)); if (tool !== 'select' || !L.length) return []; const b = boxOf(L), x0 = X(b.x0) - 7, x1 = X(b.x1) + 7, y0 = Y(b.y0) - 7, y1 = Y(b.y1) + 7, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const H = [['nw', x0, y0], ['ne', x1, y0], ['sw', x0, y1], ['se', x1, y1], ['rot', cx, y0 - 24]]; if (!L.some(o => o.text)) { if (x1 - x0 > 44) H.push(['n', cx, y0], ['s', cx, y1]); if (y1 - y0 > 44) H.push(['w', x0, cy], ['e', x1, cy]); } return H;
}
function transform(d, p, e) {
  d.L.forEach((o, i) => Object.assign(o, structuredClone(d.base[i]))); const b = d.b, k = d.h;
  if (k === 'rot') { const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; let v = (Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(d.p[1] - cy, d.p[0] - cx)) * 180 / Math.PI; v = e.shiftKey ? Math.round(v / 15) * 15 : Math.round(v); rotateObjs(d.L, v, cx, cy); d.label = ((v + 540) % 360 - 180) + '°'; return; }
  const fx = /w/.test(k) ? b.x1 : /e/.test(k) ? b.x0 : (b.x0 + b.x1) / 2, fy = /n/.test(k) ? b.y1 : /s/.test(k) ? b.y0 : (b.y0 + b.y1) / 2, sx = b.w > .01 && /[we]/.test(k) ? (b.w + (p[0] - d.p[0]) * (/w/.test(k) ? -1 : 1)) / b.w : 1, sy = b.h > .01 && /[ns]/.test(k) ? (b.h + (p[1] - d.p[1]) * (/n/.test(k) ? -1 : 1)) / b.h : 1;
  if (k.length === 2) scale(d.L, lim(b.w > b.h ? sx : sy, .03, 30), fx, fy); else { const a = lim(sx, .03, 30), c = lim(sy, .03, 30); mapPts(d.L, q => [fx + (q[0] - fx) * a, fy + (q[1] - fy) * c]); for (const o of d.L) for (const r of o.rings) renode(o, r); } const n = boxOf(d.L); d.label = `${n.w.toFixed(1)} × ${n.h.toFixed(1)} mm`;
}
function hit(p) {
  for (const o of objs.slice().reverse()) {
    if (isLocked(o)) continue; if (o.kind === 'fill' && S.inside(o.rings, p[0], p[1], o.rule)) return o; if (o.kind === 'column' && o.rings.some((r, i) => i % 2 === 0 && S.inside([{ pts: [...r.pts, ...o.rings[i + 1].pts.slice().reverse()] }], p[0], p[1], 'nonzero'))) return o;
    const tol = Math.max(o.kind === 'line' ? o.width / 2 : 0, 6 * fat / zoom); for (const r of o.rings) { const P = r.closed ? [...r.pts, r.pts[0]] : r.pts; for (let i = 1; i < P.length; i++) if (segDist(p, P[i - 1], P[i])[0] < tol) return o; }
  } return null;
}

/* ---------- 滑鼠、觸控與鍵盤 ---------- */
function thin(P, tol) { // 徒手線簡化成少量節點
  if (P.length < 3) return P; let k = 0, m = tol; const a = P[0], b = P[P.length - 1]; for (let i = 1; i < P.length - 1; i++) { const d = segDist(P[i], a, b)[0]; if (d > m) { m = d; k = i; } } return k ? [...thin(P.slice(0, k + 1), tol).slice(0, -1), ...thin(P.slice(k), tol)] : [a, b];
}
function pointerDown(e) {
  if (e.button === 2 && !(pen && !e.ctrlKey)) return; cv.setPointerCapture(e.pointerId); $('help').hidden = true; const raw = inv(e);
  if (e.button === 1 || space || tool === 'hand') { drag = { m: 'pan', x: e.clientX, y: e.clientY }; cv.style.cursor = 'grabbing'; return; }
  if (moveRef && ref) { drag = { m: 'ref', p: raw }; return; }
  if (upto !== null) { stop(); upto = null; $('sim').value = plan.cmds.length; }
  if (tool === 'hole' && holeShape !== 'free') { const p = snapPt(raw, e); drag = { m: 'hole', p, q: p }; return; }
  if (pen && pen.length) { const a = grabPen(raw, e); if (a) { drag = a; mouse = null; return draw(); } } else lost = null;
  if (pen && !pen.length && !e.metaKey && !e.ctrlKey) { const h = tailAt(raw); if (h) { startResume(h); if (resume) resume.p = raw; return; } }
  popped = []; if (tool === 'pen') {
    const n = pen.length; mouse = null; notes = []; drawStats(); if (n > 1 && near(raw, pen[0]) * zoom < 12 * fat) { drag = { m: 'pen', i: 0, close: true }; return draw(); } if (n && near(raw, pen[n - 1]) * zoom < 8) { const q = pen[n - 1]; q[5] = q[6] = 0; q[2] = 0; drag = { m: 'pen', i: n - 1, out: true }; return draw(); }
    const p = snapPt(raw, e, pen[n - 1]); pen.push([p[0], p[1], 0, 0, 0, 0, 0]); drag = { m: 'pen', i: n }; return draw();
  }
  if (pen) {
    if (['fill', 'line', 'hole'].includes(tool) && pen.length > 2 && near(raw, pen[0]) * zoom < 12 * fat) return finish(true); const p = snapPt(raw, e, pen[pen.length - 1]), s = tool === 'manual' ? 0 : (e.button === 2 || e.altKey) !== curve ? 1 : 0; pen.push([p[0], p[1], s]); mouse = null; notes = []; drawStats(); drag = ['fill', 'line', 'hole'].includes(tool) ? { m: 'free', n: pen.length } : tool === 'column' && pen.length % 2 ? pen.length === 1 && tracing() ? { m: 'free', n: 1 } : { m: 'pair', p } : null; return draw();
  }
  if (tool === 'brush') return brushDown(raw, e);
  if (tool === 'fix') { drag = { m: 'fix', P: [raw] }; return; }
  if (tool === 'tap') return tapDown(raw);
  if (tool === 'erase') { drag = { m: 'erase', P: [raw] }; mouse = raw; return draw(); }
  if (tool === 'wand') { const add = e.shiftKey, sub = e.altKey; return onImg() ? wandImg(raw, add, sub) : wandSew(raw, add, sub); }
  if (tool === 'dir' && dirCurve) { drag = { m: 'dirc', P: [raw] }; return; }
  if (tool === 'cut' || tool === 'dir' || tool === 'measure') { ruled = null; const p = snapPt(raw, e); drag = { m: tool, p, q: p }; return; }
  if (tool === 'start') { let T = selected(); if (!T.length) { const h = hit(raw); if (h) { select(h.id); T = [h]; } } if (!T.length) return tell('請先選取要設定起針點的物件。'); const p = snapPt(raw, e); for (const o of T) o.start = p.slice(); return commit(); }
  if (tool === 'node') {
    const a = armHit(cur(), raw); if (a) { drag = { m: 'arm', o: cur(), ...a }; return; }
    const o = cur(); if (o && readyNodes(o)) { const h = nodeHit(o, raw); if (h && e.altKey && !['manual', 'column'].includes(o.kind)) { picked = new Set([key(...h)]); drag = { m: 'arm', o, r: h[0], i: h[1], side: 1, fresh: true }; return redraw(); } if (h) { const k = key(...h); if (e.shiftKey) { picked.has(k) ? picked.delete(k) : picked.add(k); return redraw(); } if (!picked.has(k)) picked = new Set([k]); const base = [...picked].map(k => { const [r, i] = unkey(k), n = ND(o, o.rings[r])[i]; const q = o.kind === 'column' ? o.rings[r ^ 1].nodes[i] : null; return { r, i, n, x: n[0], y: n[1], q, q0: q && [q[0], q[1]] }; }), g0 = ND(o, o.rings[h[0]])[h[1]]; drag = { m: 'node', o, k, base, g: [g0[0], g0[1]], p: raw, skip: new Set(base.map(b => b.n)) }; return redraw(); }
      const s = !e.shiftKey && !['manual', 'column'].includes(o.kind) && segAt(o, raw, 6 * fat); if (s) { drag = startBend(o, s, raw); return; } }
    const h = e.shiftKey ? null : hit(raw); if (h && h !== o) { select(h.id); return redraw(); } drag = { m: 'box', p: raw, q: raw, add: e.shiftKey, node: true }; return;
  }
  const H = handles().find(h => hyp(X(raw[0]) - h[1], Y(raw[1]) - h[2]) < 10 * fat); if (H) { const L = selected().filter(o => !isLocked(o)); drag = { m: 'xf', h: H[0], L, base: L.map(o => structuredClone(o)), b: boxOf(L), p: raw }; return; }
  const h = hit(raw); if (h) { const was = h.id === sel || more.has(h.id); if (e.shiftKey) { select(h.id, true); return redraw(); } if (!was) select(h.id); drag = { m: 'move', L: selected().filter(o => !isLocked(o)), p: raw, from: raw, id: was ? h.id : null }; redraw(); }
  else drag = { m: 'box', p: raw, q: raw, add: e.shiftKey };
}
/** 從節點到游標的向量；按 Shift 對齊 15 度 */
function turnTo(q, p, e) { const v = [p[0] - q[0], p[1] - q[1]]; if (!e.shiftKey) return v; const l = hyp(v[0], v[1]), a = Math.round(Math.atan2(v[1], v[0]) / (Math.PI / 12)) * Math.PI / 12; return [Math.cos(a) * l, Math.sin(a) * l]; }
/** 目前選取的點要顯示的控制桿 */
function armList(o) { if (!o || ['manual', 'column', 'photo'].includes(o.kind) || picked.size > 40) return []; const L = []; for (const k of picked) { const [r, i] = unkey(k), R = o.rings[r]; if (!R || !R.nodes || !R.nodes[i]) continue; const a = armsOf(R.nodes, R.closed, i), q = R.nodes[i], end = !isLoop(R.nodes, R.closed); for (const side of [0, 1]) if (hyp(a[side * 2], a[side * 2 + 1]) > .01 && !(end && i === (side ? R.nodes.length - 1 : 0))) L.push({ r, i, side, q, p: [q[0] + a[side * 2], q[1] + a[side * 2 + 1]] }); } return L; }
function armHit(o, p) { let b = null, m = 8 * fat / zoom; if (o && !isLocked(o)) for (const a of armList(o)) { const d = near(a.p, p); if (d < m && d < near(a.q, p)) { m = d; b = a; } } return b && { r: b.r, i: b.i, side: b.side, p }; }
const drawArm = (q, p) => { g.lineWidth = 1; trail([q, p]); g.fillStyle = '#fff'; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 3.5, 0, 7); g.fill(); g.lineWidth = 1.5; g.stroke(); };
function pointerMove(e) {
  const p = inv(e), d = drag; if (d && d.m === 'pan') { ox += e.clientX - d.x; oy += e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; return draw(); }
  if (d && (d.m === 'pmove' || d.m === 'parm')) return dragPen(d, p, e);
  if (d && d.m === 'brush') return brushMove(d, e); if (tool === 'brush' && !d) { mouse = p; return draw(); }
  if (d && d.m === 'tap') return tapMove(d, allMoves(e).map(inv)); if (!d && tool === 'tap' && e.pointerType === 'mouse' && ref && TAP.key === tapKey()) { const h = tapHit(inv(e)); if (h !== TAP.hov) { TAP.hov = h; draw(); } }
  if (d && d.m === 'fix') { for (const c of allMoves(e)) { const q = inv(c); if (near(q, d.P[d.P.length - 1]) * zoom > 1.5) d.P.push(q); } return draw(); }
  if (d && d.m === 'pen') { const q = pen[d.i], lp = d.lp || p; d.lp = p; if (space && !d.close && !d.out) { q[0] += p[0] - lp[0]; q[1] += p[1] - lp[1]; return draw(); } let v = turnTo(q, p, e); if (!d.on && hyp(v[0], v[1]) * zoom < 4) return; d.on = true; if (d.close) { q[3] = -v[0]; q[4] = -v[1]; if (q[2] && !e.altKey && (q[5] || q[6])) pullArm(q, 0, [-v[0], -v[1]], false); else q[2] = 0; } else if (d.out || e.altKey) pullArm(q, 1, v, true); else { q[2] = 1; pullArm(q, 1, v, false, true); } return draw(); }
  if (d && d.m === 'arm') { const r = d.o.rings[d.r], q = r.nodes[d.i], v = turnTo(q, p, e); if (!d.moved && (d.fresh ? hyp(v[0], v[1]) : near(p, d.p)) * zoom < 3) return; if (!d.moved) setArms(q, armsOf(r.nodes, r.closed, d.i)); d.moved = true; if (d.fresh) q[2] = 1; pullArm(q, d.side, v, e.altKey && !d.fresh, d.fresh); renode(d.o, r); mouse = p; return draw(); }
  if (d && d.m === 'bend') { if (!d.moved && near(p, d.p) * zoom < 3) return; d.moved = true; bendTo(d, p); mouse = p; return draw(); }
  if (d && d.m === 'dirc') { if (near(p, d.P[d.P.length - 1]) * zoom > 4) d.P.push(p); return draw(); }
  if (d && d.m === 'hole') { d.q = snapPt(p, e); d.even = e.shiftKey; return draw(); }
  if (pen) {
    if (!pen.length) { const h = e.metaKey || e.ctrlKey ? null : tailAt(p); tail = h; } else tail = null; const l = pen[pen.length - 1]; if (d && d.m === 'free') { freeMove(d, e); if (d.on) { mouse = p; return draw(); } } mouse = snapPt(p, e, l); if (!d) cv.style.cursor = pen.length && penHit(p, e) >= 0 ? 'move' : 'crosshair'; return draw();
  }
  if (tool === 'erase') { mouse = p; if (d && d.m === 'erase') for (const c of allMoves(e)) { const q = inv(c); if (near(q, d.P[d.P.length - 1]) * zoom > 2) d.P.push(q); } return draw(); }
  if (!d && tool === 'node') { const o = cur(); hover(o, p); cv.style.cursor = o && !isLocked(o) && o.rings.every(r => ND(o, r)) ? nodeHit(o, p) || armHit(o, p) ? 'move' : !['manual', 'column'].includes(o.kind) && segAt(o, p, 6) ? 'grab' : '' : ''; return; }
  if (!d) { const c = tool === 'select' && handles().find(h => hyp(X(p[0]) - h[1], Y(p[1]) - h[2]) < 10); if (tool === 'select' && !moveRef) cv.style.cursor = c ? { rot: 'grab', n: 'ns-resize', s: 'ns-resize', w: 'ew-resize', e: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' }[c[0]] : hit(p) ? 'move' : ''; return; }
  if (d.m === 'ref') { ref.x += p[0] - d.p[0]; ref.y += p[1] - d.p[1]; d.p = p; return draw(); }
  if (d.m === 'cut' || d.m === 'dir' || d.m === 'measure') { d.q = snapPt(p, e, d.p); return draw(); }
  if (d.m === 'box') { d.q = p; return draw(); }
  if (d.m === 'node') { if (!d.moved && near(p, d.p) * zoom < 3) return; const t = snapPt([d.g[0] + p[0] - d.p[0], d.g[1] + p[1] - d.p[1]], e, d.g), dx = t[0] - d.g[0], dy = t[1] - d.g[1]; for (const b of d.base) { b.n[0] = b.x + dx; b.n[1] = b.y + dy; if (b.q && d.base.length === 1) { b.q[0] = b.q0[0] - (e.altKey ? dx : 0); b.q[1] = b.q0[1] - (e.altKey ? dy : 0); } } for (const r of d.o.rings) renode(d.o, r); d.moved = true; d.label = `${dx.toFixed(1)}, ${dy.toFixed(1)} mm`; mouse = p; return draw(); }
  if (d.m === 'move') { if (!d.moved && near(p, d.from) * zoom < 3) return; d.moved = true; const dx = p[0] - d.p[0], dy = p[1] - d.p[1], I = new Set(d.L.map(o => o.id)); mapPts(d.L, q => [q[0] + dx, q[1] + dy]); d.p = p; for (const c of plan.cmds) if (I.has(c.o)) { c.x += dx; c.y += dy; } return draw(); }
  if (d.m === 'xf') { transform(d, p, e); d.moved = true; mouse = p; draw(); }
}
function pointerUp(e) {
  const d = drag; drag = null; snapMark = null; lineUp = []; if (!d) return;
  if (d.m === 'pan') { cv.style.cursor = tool === 'hand' ? 'grab' : pen ? 'crosshair' : ''; return; }
  if (d.m === 'pen') return d.close ? finish(true) : draw(); if (d.m === 'dirc') return endGuide(d.P); if (d.m === 'arm' || d.m === 'bend') { mouse = null; if (d.m === 'bend' && !d.moved) { picked.clear(); return redraw(); } return d.moved ? commit() : draw(); }
  if (d.m === 'hole') { const N = holeNodes(d); if (!N) return draw(); const r = { closed: true, nodes: N, pts: [] }; renode({}, r); return punch(r); }
  if (d.m === 'brush') return brushUp(d);
  if (d.m === 'erase') return onImg() ? eraseImg(d.P) : eraseSew(d.P);
  if (d.m === 'free') return pen ? freeEnd(d) : undefined; if (d.m === 'pmove' || d.m === 'parm') return draw(); if (d.m === 'fix') return reshape(d.P); if (d.m === 'tap') return tapEnd(d);
  if (d.m === 'pair') { const p = inv(e); if (pen && pen.length % 2 && near(p, d.p) * zoom > 8) { const q = snapPt(p, e), s = pen[pen.length - 1][2]; pen.push([q[0], q[1], s]); snapMark = null; lineUp = []; mouse = null; } return draw(); }
  if (d.m === 'node' && !d.moved && !e.shiftKey && picked.size > 1) { picked = new Set([d.k]); return redraw(); }
  if (d.m === 'ref') return saveRef(); const l = d.q && near(d.p, d.q) * zoom;
  if (d.m === 'measure') { ruled = l > 3 ? d : null; return draw(); } if (d.m === 'cut') return l > 8 ? knife(d.p, d.q) : draw();
  if (d.m === 'dir') { let T = selected().filter(o => o.kind === 'fill'); if (!T.length) { const o = hit([(d.p[0] + d.q[0]) / 2, (d.p[1] + d.q[1]) / 2]); if (o && o.kind === 'fill') { select(o.id); T = [o]; } } if (l < 8) return draw(); if (!T.length) return tell('請在色塊上拖曳。線條和緞面柱的針向由形狀決定。'); const a = Math.atan2(d.q[1] - d.p[1], d.q[0] - d.p[0]) * 180 / Math.PI; for (const o of T) if (o.fx) o.fxAngle = Math.round(a); else { o.angle = norm(Math.round(a)); o.angleAuto = false; delete o.guide; } return commit(); }
  if (d.m === 'box') {
    const b = S.bbox([{ pts: [d.p, d.q] }]), inn = p => p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1, o = cur(); if (d.node) { if (l < 4) { if (picked.size) picked.clear(); else sel = null; } else if (o && readyNodes(o)) { if (!d.add) picked.clear(); o.rings.forEach((r, ri) => ND(o, r).forEach((p, i) => { if (inn(p)) picked.add(key(ri, i)); })); } return redraw(); }
    if (l < 4) { if (!d.add) { sel = null; more.clear(); } return redraw(); } const L = objs.filter(o => !isLocked(o) && !isOff(o) && (q => q.x0 >= b.x0 && q.x1 <= b.x1 && q.y0 >= b.y0 && q.y1 <= b.y1)(S.bbox(o.rings))); if (!d.add) { sel = null; more.clear(); } for (const o of L) if (!sel) sel = o.id; else if (o.id !== sel) more.add(o.id); return redraw();
  }
  if (d.m === 'move' && !d.moved && d.id && more.size) { select(d.id); return redraw(); } if (d.moved) { if (d.m === 'xf') mouse = null; commit(); }
}
function doubleClick(e) { if (pen) return finish(false); const o = cur(), p = inv(e); if (tool === 'select') { const h = hit(p); if (h && !h.text) { select(h.id); setTool('node'); } return; } if (tool !== 'node' || !o || !readyNodes(o)) return; const h = nodeHit(o, p); if (h) { if (o.kind === 'manual') return; picked = new Set([key(...h)]); setCorner(o.rings[h[0]].nodes[h[1]][2] ? 0 : 1); } else addNode(o, p); }
function keyDown(e) {
  if (dlg) return;
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.isComposing) return; const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), stop = () => e.preventDefault();
  if (k === ' ') { if (e.target.tagName !== 'BUTTON') { stop(); space = true; if (!drag) cv.style.cursor = 'grab'; } return; }
  if (k === 'escape' && drag && stopDrag()) return stop();
  if (drag && k !== 'escape') { if (m || k === 'backspace' || k.startsWith('arrow')) stop(); return; } // 滑鼠還按著時，不讓其他按鍵改到正在拖的東西
  if (pen && pen.length) { if (k === 'backspace' || k === 'delete' || m && k === 'z') { stop(); if (m && e.shiftKey) { if (popped.length) pen.push(popped.pop()); } else backPoint(); return draw(); } if (k === 'enter') { stop(); return finish(false); } if (k === 'escape') { lost = { pen, resume }; dropPen(); mouse = null; notes = ['已取消這一筆。按「復原」可以救回來。']; drawStats(); return draw(); } }
  if (m) {
    if (k === 'z') { stop(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { stop(); redo(); } else if (k === 'd') { stop(); dup(); } else if (k === 'a') { stop(); if (tool === 'node' && cur()) { const o = cur(); if (readyNodes(o)) o.rings.forEach((r, ri) => ND(o, r).forEach((_, i) => picked.add(key(ri, i)))); } else { sel = null; more.clear(); for (const o of objs) if (!isLocked(o) && !isOff(o)) sel ? more.add(o.id) : sel = o.id; } redraw(); }
    else if (k === 'c' && sel && !String(getSelection())) clipObjs = structuredClone(selected()); else if (k === 'x' && sel) { clipObjs = structuredClone(selected()); del(); } else if (k === 'v' && clipObjs.length) { stop(); paste(clipObjs, 6); mapPts(clipObjs, p => [p[0] + 6, p[1] + 6]); } return;
  }
  if (e.altKey) return; if (tool === 'wand' && wandHas()) { if (k === 'delete' || k === 'backspace') { stop(); return wandCut(false); } if (k === 'escape') { wsel = null; wparts.clear(); toolOpts(); return draw(); } } if (tool === 'brush' && (k === '[' || k === ']')) { const [a, z] = PAINT[paintAs]; paintW[paintAs] = +lim(brushW() + (k === ']' ? .5 : -.5), a, z).toFixed(1); keepPaint(); toolOpts(); return draw(); } if (tool === 'erase' && k === '[' || tool === 'erase' && k === ']') { brush = lim(brush + (k === ']' ? .5 : -.5), .5, 40); toolOpts(); return draw(); } if (k === 'escape') { if (tool !== 'select') return setTool('select'); sel = null; more.clear(); return redraw(); }
  if (k === 'delete' || k === 'backspace') { if (!sel) return; stop(); if (tool === 'node' && delNodes()) return; if (tool === 'node') return tell('請先選取要刪除的點。要刪除整個物件，請切回選取工具。'); return del(); }
  if (k.startsWith('arrow') && sel) { stop(); const s = e.shiftKey ? 1 : .1, x = { arrowleft: -s, arrowright: s }[k] || 0, y = { arrowup: -s, arrowdown: s }[k] || 0, o = cur(); if (tool === 'node' && picked.size) { for (const q of picked) { const [r, i] = unkey(q), n = ND(o, o.rings[r])[i]; n[0] += x; n[1] += y; } o.rings.forEach(r => renode(o, r)); } else mapPts(selected().filter(o => !isLocked(o)), p => [p[0] + x, p[1] + y]); return nudged(); }
  if (k === '+' || k === '=' || k === '-') return zoomAt(k === '-' ? .8 : 1.25, cv.clientWidth / 2, cv.clientHeight / 2); if (k === '0') return fit(true); if (tool === 'node' && (k === ',' || k === '.')) return nextNode(k === '.' ? 1 : -1);
  if ((k === '[' || k === ']') && wideLine()) { const d = lineW + (k === ']' ? .01 : -.01) < 3 ? .2 : .5; lineW = +lim(lineW + (k === ']' ? d : -d), .8, 30).toFixed(1); autoW = false; keepFree(); toolOpts(); return draw(); }
  if (k === '[' || k === ']') return order(k === ']' ? 1 : -1); if (k === 'q' && (pen || tool === 'node')) { curve = !curve; return toolOpts(); }
  const t = Object.keys(TOOLS).find(t => TOOLS[t][1].toLowerCase() === k); if (t) setTool(t);
}

/* ---------- 畫布上的輔助線 ---------- */
function drawGrid(w, h) {
  if (!gridOn) return; const s = zoom >= 5 ? 1 : zoom >= 1.2 ? 5 : 10, a = -ox / zoom, b = -oy / zoom; g.lineWidth = 1; for (let i = Math.ceil(a / s); i * s < a + w / zoom; i++) { g.strokeStyle = i * s % 10 ? '#1c2b3314' : '#1c2b3338'; g.beginPath(); g.moveTo(X(i * s), 0); g.lineTo(X(i * s), h); g.stroke(); } for (let i = Math.ceil(b / s); i * s < b + h / zoom; i++) { g.strokeStyle = i * s % 10 ? '#1c2b3314' : '#1c2b3338'; g.beginPath(); g.moveTo(0, Y(i * s)); g.lineTo(w, Y(i * s)); g.stroke(); }
}
const trail = (P, closed) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); if (closed) g.closePath(); g.stroke(); };
function dotAt(p, s, on) { g.fillStyle = on ? '#0b6b72' : '#fff'; g.beginPath(); if (s) g.arc(X(p[0]), Y(p[1]), 4.5, 0, 7); else g.rect(X(p[0]) - 4, Y(p[1]) - 4, 8, 8); g.fill(); g.stroke(); }
function tagAt(t, x, y) { g.font = '12px system-ui,sans-serif'; const w = g.measureText(t).width; g.fillStyle = '#1c2b33'; g.beginPath(); g.roundRect(x + 14, y + 12, w + 12, 20, 4); g.fill(); g.fillStyle = '#fff'; g.fillText(t, x + 20, y + 26); }
const span = (a, b) => `${near(a, b).toFixed(1)} mm，${Math.round((Math.atan2(a[1] - b[1], b[0] - a[0]) * 180 / Math.PI + 360) % 360)}°`;
function drawOutline(o) { for (const r of o.rings) trail(r.pts, r.closed); if (o.kind === 'column') for (let k = 0; k < o.rings.length; k += 2) { const A = o.rings[k].pts, B = o.rings[k + 1].pts; for (const i of [0, A.length - 1]) trail([A[i], B[i]]); } }
function drawOverlay() {
  const T = upto === null ? selected() : [], act = '#0b6b72'; g.lineWidth = 1.5; g.strokeStyle = act;
  for (const o of T) { if (isOff(o) || tool === 'node' || tool === 'fix' || drag && ['xf', 'node'].includes(drag.m)) drawOutline(o); if (o.start) { g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(X(o.start[0]), Y(o.start[1]), 6, 0, 7); g.fill(); g.stroke(); } }
  if (T.length && !['node', 'erase', 'wand', 'fix', 'brush', 'tap'].includes(tool) && !pen) {
    if (T.length > 1) { g.setLineDash([2, 3]); for (const o of T) { const q = S.bbox(o.rings); g.strokeRect(X(q.x0) - 3, Y(q.y0) - 3, q.w * zoom + 6, q.h * zoom + 6); } } const q = boxOf(T); g.setLineDash([5, 4]); g.strokeRect(X(q.x0) - 7, Y(q.y0) - 7, q.w * zoom + 14, q.h * zoom + 14); g.setLineDash([]);
    for (const [k, x, y] of handles()) { g.fillStyle = '#fff'; g.beginPath(); if (k === 'rot') { g.moveTo(x, y + 5); g.lineTo(x, y + 24); g.stroke(); g.beginPath(); g.arc(x, y, 5.5, 0, 7); } else g.rect(x - 4.5, y - 4.5, 9, 9); g.fill(); g.stroke(); }
    if (!drag && T.length === 1) { const I = plan.cmds.filter(c => c.o === T[0].id && c.c === S.STITCH); if (I.length) for (const [c, t, f] of [[I[0], '起', '#2e7d32'], [I[I.length - 1], '止', '#b3261e']]) { g.fillStyle = f; g.beginPath(); g.arc(X(c.x), Y(c.y), 8, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '10px "PingFang TC",system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(t, X(c.x), Y(c.y) + 3.5); g.textAlign = 'left'; } }
  }
  if (tool === 'node' && T[0] && !isLocked(T[0])) { const o = T[0], W = cv.clientWidth, H = cv.clientHeight; if (o.kind === 'column' && o.rings.every(r => r.nodes)) o.rings.forEach((r, k) => { if (k % 2 === 0) r.nodes.forEach((p, i) => trail([p, o.rings[k + 1].nodes[i]])); }); o.rings.forEach((r, ri) => { const N = ND(o, r); if (!N) return; if (N.length > 300 && zoom < 8) { g.fillStyle = act; for (const p of N) g.fillRect(X(p[0]) - 1, Y(p[1]) - 1, 2, 2); return; } N.forEach((p, i) => { const x = X(p[0]), y = Y(p[1]); if (x > -9 && y > -9 && x < W + 9 && y < H + 9) dotAt(p, p[2], picked.has(key(ri, i))); }); }); for (const a of armList(o)) drawArm(a.q, a.p); drawHover(o); }
  drawAids(act);
  if (pen) {
    g.lineWidth = 2; g.strokeStyle = act; const m = mouse && !(drag && drag.on) ? [mouse[0], mouse[1], curve ? 1 : 0] : null, P = m ? [...pen, m] : pen;
    if (tool === 'column' && !(drag && drag.m === 'free')) { const [A, B] = pairs(P); trail(curvePts(A, false)); trail(curvePts(B, false)); g.lineWidth = 1; A.forEach((a, i) => trail([a, B[i]])); if (P.length % 2) dotAt(P[P.length - 1], 0); } else { trail(curvePts(P, false)); if (tool !== 'line' && tool !== 'column' && tool !== 'manual' && !(tool === 'pen' && penAs === 'line') && P.length > 2) { g.setLineDash([4, 4]); g.lineWidth = 1; trail([P[P.length - 1], P[0]]); g.setLineDash([]); } }
    if (tool === 'pen') pen.slice(-2).concat(drag && drag.close ? [pen[0]] : []).forEach(p => { for (const k of [3, 5]) if (p[k] || p[k + 1]) drawArm(p, [p[0] + p[k], p[1] + p[k + 1]]); });
    g.lineWidth = 1.5; pen.forEach((p, i) => { if (!(drag && drag.m === 'free' && drag.on && i >= drag.n)) dotAt(p, p[2], !i); }); if (closeHint()) { /* 已提示封閉 */ } else if (m && pen.length) { const a = tool === 'column' && pen.length % 2 === 0 ? pen[pen.length - 2] : pen[pen.length - 1]; tagAt(span(a, m), X(m[0]), Y(m[1])); }
  }
  if (tool === 'wand' && onImg() && wsel && wtint) g.drawImage(wtint, X(ref.x - ref.w / 2), Y(ref.y - refH() / 2), ref.w * zoom, refH() * zoom);
  if (tool === 'wand' && !onImg()) for (const [id, W] of wparts) { const o = objs.find(q => q.id === id); if (!o) continue; g.strokeStyle = '#d3128f'; g.fillStyle = '#d3128f5e'; g.lineWidth = 2; partsOf(o).forEach((G, i) => { if (!W.has(i)) return; g.beginPath(); const R = o.kind === 'column' ? [{ closed: true, pts: [...G[0].pts, ...G[1].pts.slice().reverse()] }] : G; for (const r of R) { r.pts.forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); if (r.closed) g.closePath(); } if (R[0].closed) g.fill('evenodd'); g.stroke(); }); }
  if (tool === 'tap') drawTap();
  if (tool === 'brush') drawBrush();
  if (tool === 'erase') { if (drag && drag.m === 'erase') { g.lineCap = g.lineJoin = 'round'; g.lineWidth = brush * zoom; g.strokeStyle = restore && onImg() ? '#0b6b7266' : tab.on && !onImg() ? $('bg').value + 'e0' : '#d3128f66'; /* 平板上擦過的地方直接變回布色 */ trail(drag.P.length > 1 ? drag.P : [drag.P[0], [drag.P[0][0] + .01, drag.P[0][1]]]); } if (mouse) { g.lineWidth = 1.5; g.strokeStyle = '#1c2b33'; g.beginPath(); g.arc(X(mouse[0]), Y(mouse[1]), brush / 2 * zoom, 0, 7); g.stroke(); } }
  if (drag && drag.m === 'hole') { const N = holeNodes(drag); if (N) { g.strokeStyle = '#d3128f'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); curvePts(N, true).forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.closePath(); g.stroke(); g.setLineDash([]); } }
  if (tool === 'measure') { const d = drag && drag.m === 'measure' ? drag : ruled; if (d) { g.lineWidth = 2; g.strokeStyle = '#7b1fa2'; trail([d.p, d.q]); g.lineWidth = 1.5; dotAt(d.p, 1); dotAt(d.q, 1); tagAt(`${span(d.p, d.q)}　橫 ${Math.abs(d.q[0] - d.p[0]).toFixed(1)}、直 ${Math.abs(d.q[1] - d.p[1]).toFixed(1)}`, X(d.q[0]), Y(d.q[1])); } }
  if (drag && drag.m === 'fix') { g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 5; trail(drag.P); g.strokeStyle = '#d3128f'; g.lineWidth = 2.5; trail(drag.P); g.lineJoin = 'miter'; }
  if (drag && (drag.m === 'cut' || drag.m === 'dir')) { g.lineWidth = 2; g.strokeStyle = drag.m === 'cut' ? '#b3261e' : act; trail([drag.p, drag.q]); tagAt(span(drag.p, drag.q), X(drag.q[0]), Y(drag.q[1])); }
  if (drag && drag.m === 'box') { const b = S.bbox([{ pts: [drag.p, drag.q] }]); g.fillStyle = '#0b6b7218'; g.strokeStyle = act; g.lineWidth = 1; g.fillRect(X(b.x0), Y(b.y0), b.w * zoom, b.h * zoom); g.strokeRect(X(b.x0), Y(b.y0), b.w * zoom, b.h * zoom); }
  if (drag && drag.label && mouse) tagAt(drag.label, X(mouse[0]), Y(mouse[1])); if (snapMark) { g.strokeStyle = '#d3128f'; g.lineWidth = 2; g.beginPath(); g.arc(X(snapMark[0]), Y(snapMark[1]), 8, 0, 7); g.stroke(); }
}

/** 上方與左側直尺（mm，由繡框左上角起算）和左下角比例尺 */
function drawRuler(w, h, hx, hy) {
  if (!rulerOn) return; const s = [1, 2, 5, 10, 20, 50, 100].find(v => v * zoom >= 34) || 200, m = s >= 10 ? s / 10 : s / 5; g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = '#f3f6f7'; g.fillRect(0, 0, w, 20); g.fillRect(0, 0, 26, h); g.strokeStyle = '#8fa0a8'; g.lineWidth = 1; g.beginPath(); g.moveTo(26, 20.5); g.lineTo(w, 20.5); g.moveTo(26.5, 20); g.lineTo(26.5, h); g.stroke(); g.fillStyle = '#1c2b33'; g.font = '10px system-ui,sans-serif'; g.strokeStyle = '#1c2b33';
  for (const [o, len, from] of [[hx, w, 26], [hy, h, 20]]) { g.beginPath(); for (let i = Math.ceil((from - o) / zoom / m - 1e-6); i * m * zoom + o < len; i++) { const v = +(i * m).toFixed(3), p = Math.round(o + v * zoom) + .5, big = Math.abs(v / s - Math.round(v / s)) < 1e-6, l = big ? 8 : 4; if (from === 26) { g.moveTo(p, 20); g.lineTo(p, 20 - l); if (big && p > 32) { g.textAlign = 'center'; g.fillText(v, p, 10); } } else { g.moveTo(26, p); g.lineTo(26 - l, p); if (big && p > 26) { g.textAlign = 'right'; g.fillText(v, 17, p + 3.5); } } } g.stroke(); }
  g.textAlign = 'center'; g.fillStyle = '#5b6b74'; g.fillText('mm', 13, 13); const L = [1, 2, 5, 10, 20, 50, 100, 200].filter(v => v * zoom <= 170).pop() || 1, x = 38, y = h - 16, q = L * zoom, t = L >= 10 ? `${L} mm（${L / 10} cm）` : `${L} mm`; g.font = '12px "PingFang TC",system-ui,sans-serif'; const bw = Math.max(q, g.measureText(t).width) + 20; g.fillStyle = '#ffffffe6'; g.beginPath(); g.roundRect(x - 8, y - 26, bw, 36, 5); g.fill(); g.strokeStyle = '#1c2b33'; g.lineWidth = 2; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y + 3); g.lineTo(x + q, y + 3); g.lineTo(x + q, y - 5); g.stroke(); g.fillStyle = '#1c2b33'; g.textAlign = 'left'; g.fillText(t, x, y - 10);
}

/* ---------- 工具列與設定 ---------- */
const mk = (tag, p = {}, ...kids) => { const e = Object.assign(document.createElement(tag), p); e.append(...kids); return e; };
function toolOpts() {
  const O = $('opts'); O.replaceChildren(); const lab = (t, e) => { const l = mk('label', {}, t + ' ', e); O.append(l); return e; }, hugOpt = tip => { const h = lab('', mk('input', { type: 'checkbox', checked: hug })); h.after('貼齊'); h.parentNode.title = tip; h.onchange = () => { hug = h.checked; keepFree(); }; };
  if (tool === 'hole') {
    const s = mk('select'); for (const [v, t] of [['free', '自由'], ['round', '圓形'], ['rect', '方形']]) s.add(new Option(t, v)); s.value = holeShape; s.onchange = () => { holeShape = s.value; dropPen(); toolOpts(); draw(); }; lab('形狀', s);
    const a = mk('select'); a.add(new Option('一個色塊', '')); a.add(new Option('所有圖層（挖穿）', 'all')); a.value = holeAll ? 'all' : ''; a.onchange = () => { holeAll = !!a.value; }; lab('挖', a); const f = lab('', mk('input', { type: 'checkbox', checked: holeFill })); f.after('洞裡補色塊'); f.parentNode.title = '挖完洞，用同樣的形狀補一塊色塊，最後才車縫；適合眼睛亮點。有底圖時自動取色，沒有底圖時用白色'; f.onchange = () => { holeFill = f.checked; keepFree(); };
  }
  if (pen && !(tool === 'hole' && holeShape !== 'free')) {
    if (tool !== 'hole') { const c = lab('線色', mk('input', { type: 'color', value: ink })); c.onchange = () => { ink = c.value; autoInk = false; toolOpts(); }; if (ref) { const w = (tool === 'line' || tool === 'pen' && penAs === 'line') && lineType === 'satinline', a = lab('', mk('input', { type: 'checkbox', checked: autoInk && (!w || autoW), indeterminate: w && autoInk !== autoW })); a.after(w ? '照底圖' : '照底圖取色'); a.parentNode.title = (w ? '描在底圖的線上，自動取顏色、粗細，以及頭尾是不是尖的' : '自動取底圖的顏色') + '；和用過的線色很接近時，會沿用同一色，少換幾次線'; a.onchange = () => { autoInk = a.checked; if (w) { autoW = a.checked; keepFree(); } }; } }
    if (ref && ['line', 'fill', 'hole'].includes(tool)) hugOpt(tool === 'line' ? '徒手描完放開，線會自動移到底圖那條線的正中央，頭尾也會對準；附近沒有線時照你畫的' : '徒手圈完放開，輪廓會自動移到底圖的顏色邊緣；旁邊有輪廓線時會移到線的中央，壓在線底下才不會露縫');
    if (tool === 'pen') { const s = mk('select'); for (const [v, t] of [['fill', '色塊'], ['line', '線條'], ['hole', '挖洞']]) s.add(new Option(t, v)); s.value = penAs; s.onchange = () => { penAs = s.value; toolOpts(); draw(); }; lab('畫成', s); }
    if (tool === 'fill' || tool === 'pen' && penAs === 'fill') { const s = mk('select'); for (const [k, v] of Object.entries(TYPES.fill)) s.add(new Option(v.replace(/（.*/, ''), k)); s.value = fillType; s.onchange = () => { fillType = s.value; draw(); }; lab('針法', s); const w = lab('線距', mk('input', { type: 'number', min: .25, max: 5, step: .05, placeholder: '自動', value: fillGap || '' })); w.onchange = () => { fillGap = w.value === '' ? 0 : lim(+w.value || .4, .25, 5); w.value = fillGap || ''; draw(); }; }
    if (tool === 'line' || tool === 'pen' && penAs === 'line') { const s = mk('select'); for (const [k, v] of Object.entries(TYPES.line)) if (k !== 'auto') s.add(new Option(v, k)); s.value = lineType; s.onchange = () => { lineType = s.value; toolOpts(); }; lab('針法', s); if (['satinline', 'zigzag', 'estitch'].includes(lineType)) { const w = lab('寬', mk('input', { type: 'number', min: .8, max: 30, step: .1, value: lineW })); w.onchange = () => { lineW = lim(+w.value || lineW, .8, 30); autoW = false; keepFree(); toolOpts(); }; } if (lineType === 'satinline') { const s = taperPick(lineTaper); s.onchange = () => { lineTaper = s.value; autoW = false; keepFree(); toolOpts(); }; lab('頭尾', s); } }
    if (tool === 'column') { if (ref) { const m = mk('select'); m.add(new Option('一對一對', '')); m.add(new Option('沿粗線描', '1')); m.value = colTrace ? '1' : ''; m.title = '沿粗線描：沿著底圖的粗線畫一筆，放開後自動照那條線的寬窄變成緞面柱'; m.onchange = () => { colTrace = !!m.value; dropPen(); keepFree(); toolOpts(); draw(); }; lab('畫法', m); } const s = taperPick(colTaper); if (colTrace && ref) s.options[0].text = '自動'; s.onchange = () => { colTaper = s.value; keepFree(); draw(); }; lab('頭尾', s); }
    if (tool !== 'manual' && tool !== 'pen') { const b = button(curve ? '點曲線' : '點尖角', '下一個點是尖角還是曲線，按一下切換（Q）', () => { curve = !curve; toolOpts(); draw(); }); b.setAttribute('aria-pressed', curve); O.append(b); }
    if (['fill', 'line', 'hole'].includes(tool)) { smoothOpt(lab, O); const c = lab('', mk('input', { type: 'checkbox', checked: oneGo })); c.after('放開完成'); c.parentNode.title = '徒手畫一筆，放開滑鼠就完成；取消勾選則可以接著再畫'; c.onchange = () => { oneGo = c.checked; keepFree(); }; }
    O.append(button('完成', '完成這個圖形（Enter）', () => finish(false)), button('退一點', '刪除上一個點（退格鍵）', () => { backPoint(); draw(); }));
    if (!(tool === 'hole' || tool === 'pen' && penAs === 'hole')) { const v = lab('', mk('input', { type: 'checkbox', checked: live })); v.after('針跡'); v.parentNode.title = '畫的時候就顯示針跡'; v.onchange = () => { live = v.checked; draw(); }; }
  }
  if (tool === 'brush') brushOpts(lab, O);
  if (tool === 'tap') tapOpts(O);
  if (tool === 'fix') { if (ref) hugOpt('重畫的那一段會自動移到底圖的線或顏色邊緣，接點和沒重畫的地方不動'); smoothOpt(lab, O); }
  if (tool === 'dir') { const s = mk('select'); s.add(new Option('直的', '')); s.add(new Option('彎的', '1')); s.value = dirCurve ? '1' : ''; s.onchange = () => { dirCurve = !!s.value; toolOpts(); draw(); }; lab('針向', s); }
  if (tool === 'erase' || tool === 'wand') {
    const s = mk('select'); if (ref) s.add(new Option('底圖', 'img')); s.add(new Option('刺繡', 'sew')); s.value = onImg() ? 'img' : 'sew'; s.onchange = () => { workOn = s.value; wsel = null; wtint = null; wparts.clear(); if (ref) { ref.show = workOn === 'img'; saveRef(); drawRef(); } toolOpts(); draw(); }; lab('處理', s);
    if (tool === 'erase') { const b = mk('input', { type: 'range', min: .5, max: 20, step: .5, value: brush }), t = mk('span', { textContent: brush + ' mm', style: 'flex:none;width:52px' }); lab('筆刷', b); O.append(t); b.oninput = () => { brush = +b.value; t.textContent = brush + ' mm'; draw(); }; if (onImg()) { const c = lab('', mk('input', { type: 'checkbox', checked: restore })); c.after('補回擦掉的部分'); c.onchange = () => { restore = c.checked; }; } }
    else { if (onImg()) { const b = mk('input', { type: 'range', min: 2, max: 50, value: tol }), t = mk('span', { textContent: tol, style: 'flex:none;width:22px' }); lab('容許色差', b); O.append(t); b.oninput = () => { tol = +b.value; t.textContent = tol; }; } const c = lab('', mk('input', { type: 'checkbox', checked: contig })); c.after(onImg() ? '只選相連範圍' : '只選一塊（取消則選整個顏色）'); c.onchange = () => { contig = c.checked; };
      const B = [button('去除選取', '（Delete）', () => wandCut(false)), button('只保留選取', '', () => wandCut(true))]; if (onImg()) B.unshift(button('描成色塊', '把選到的範圍直接變成刺繡色塊', wandFill)); else B.push(button('分成新物件', '方便單獨換色或改針法', wandSplit)); for (const b of B) { b.disabled = !wandHas(); O.append(b); } }
    if (onImg()) { if (ref.rle) O.append(button('還原底圖', '把去除的部分全部補回', () => { changeMask(m => m.fill(0)); toolOpts(); })); O.append(button('轉成刺繡', '用目前的底圖重新轉換', () => $('cGo').click())); }
  }
  const tip = mk('span', { className: 'tip', textContent: tool === 'column' && colTrace && ref ? '沿著底圖粗線的中間描一筆，放開後會自動照線的寬窄變成緞面柱，並對準頭尾。畫圈時回到起點附近放開，就會接起來。「頭尾」選「自動」會照底圖判斷。要自己決定每一處的寬度，請把「畫法」改成「一對一對」。' : TOOLS[tool][3] + (tool === 'hole' && holeShape !== 'free' ? '按住拖曳出大小，加按 Shift 是正圓或正方。' : pen && tool !== 'manual' && tool !== 'pen' ? (tool === 'column' ? '' : '按住拖曳可徒手畫。') + `按右鍵可直接點出${curve ? '尖角' : '曲線'}。` : '') }), q = button('說明', '這個工具的完整說明', () => { $('help').hidden = !$('help').hidden; q.setAttribute('aria-expanded', !$('help').hidden); }, 'q'); q.setAttribute('aria-expanded', !$('help').hidden); $('help').textContent = tip.textContent; O.append(tip, q); if (O.scrollHeight > O.clientHeight + 1) tip.style.display = 'none'; else if (tip.clientWidth < 60) tip.style.visibility = 'hidden'; // 太窄時看「說明」就好
}
function nodeProps(P, o) {
  if (tool !== 'node' || !readyNodes(o)) { if (!o.text && o.kind !== 'photo' && !isLocked(o)) P.append(mk('div', { className: 'row' }, button('編輯節點', '', () => setTool('node')))); return; }
  const row = mk('div', { className: 'row' }), man = o.kind === 'manual', one = picked.size === 1 ? unkey([...picked][0]) : null; P.append(mk('h2', { textContent: `節點（已選 ${picked.size} 點）` }));
  if (picked.size) { if (!man) row.append(button('變尖角', '', () => setCorner(0)), button('變曲線', '', () => setCorner(1))); row.append(button('刪除點', '', delNodes)); if (one && (o.kind === 'line' || man)) row.append(button('從此點斷開', '', breakAt)); if (one) row.append(button('從此點起針', '', () => { const n = ND(o, o.rings[one[0]])[one[1]]; o.start = [n[0], n[1]]; commit(); })); }
  if (!man && o.kind !== 'column') row.append(button('減少節點', '刪掉多餘的點，形狀幾乎不變', () => tidyNodes(o, false)), button('磨平', '去掉手繪的抖動', () => tidyNodes(o, true))); if (o.kind === 'fill' && picked.size === 2 && o.rings.length === 1) row.append(button('以這兩點為頭尾變緞面柱', '針向會跟著形狀轉彎', () => toColumn(o)));
  if (o.kind === 'line' && o.rings.length === 1) { const r = o.rings[0]; if (r.closed || r.nodes.length > 2) row.append(button(r.closed ? '打開線段' : '頭尾相連', '', () => { r.closed = !r.closed; picked.clear(); renode(o, r); commit(); })); } if (row.children.length) P.append(row);
  if (one) { const n = ND(o, o.rings[one[0]])[one[1]]; for (const [t, i] of [['點 X（mm）', 0], ['點 Y（mm）', 1]]) { const e = mk('input', { type: 'number', step: .1, value: n[i].toFixed(1) }); e.onchange = () => { if (e.value !== '' && isFinite(+e.value)) { n[i] = +e.value; o.rings.forEach(r => renode(o, r)); commit(); } }; P.append(mk('div', { className: 'f' }, mk('label', {}, t), e)); e.setAttribute('aria-label', t); } }
}
/** 排列、組合按鈕；多選時取代單一物件的設定 */
function multiProps(P, L) {
  const row = (t, ...B) => { if (t) P.append(mk('h2', { textContent: t })); P.append(mk('div', { className: 'row', style: 'margin:0 0 12px' }, ...B)); }, b = (t, f) => button(t, '', f), fills = L.filter(o => o.kind === 'fill').length;
  P.append(mk('h2', { textContent: `已選 ${L.length} 個物件` })); const set = (t, type, v, f, x = {}) => { const e = mk('input', { type, value: v, ...x }); e.setAttribute('aria-label', t); e.onchange = () => { if (e.value === '') return; for (const o of L) f(o, e.value); commit(); }; P.append(mk('div', { className: 'f' }, mk('label', {}, t), e)); };
  set('全部線色', 'color', L[0].color, (o, v) => { o.color = v; }); set('全部線距（mm）', 'number', L[0].spacing, (o, v) => { o.spacing = lim(+v, .25, 5); }, { min: .25, max: 5, step: .02 });
  row('對齊', b('靠左', () => align('l')), b('水平置中', () => align('c')), b('靠右', () => align('r')), b('靠上', () => align('t')), b('垂直置中', () => align('m')), b('靠下', () => align('b')), ...(L.length > 2 ? [b('水平均分', () => align('dx')), b('垂直均分', () => align('dy'))] : []));
  P.append(mk('div', { className: 'f w' }, mk('label', {}, '圖層'), layerSelect(L))); carveProps(P); if (fills > 1) row('色塊組合', b('合併成一塊', () => combine('union')), b('用上層挖空下層', () => combine('minus')), b('只留重疊處', () => combine('and')), b('去除重疊的底層', () => combine('under')));
  if (L.every(o => o.kind === L[0].kind) && ['line', 'manual'].includes(L[0].kind)) row('線條', b('接成一條', joinLines)); if (look) row('', b('貼上針法', pasteLook));
  row('', b('左右翻轉', () => mirror(true)), b('上下翻轉', () => mirror(false)), b('複製', dup), b('刪除', del));
}
/** 單一物件的車縫控制：順序、剪線、方向、起針點 */
function sewProps(P, o, field) {
  P.append(mk('h2', { textContent: '車縫控制', style: 'margin-top:12px' })); const pick = (t, k, L) => { const s = mk('select'); for (const [v, n] of L) s.add(new Option(n, v)); s.value = o[k]; s.onchange = () => { o[k] = s.value; commit(); }; field(t, s, true); };
  pick('接到這裡', 'trim', [['auto', '照「自動剪線」設定'], ['cut', '一定剪線'], ['keep', '跳過去不剪線'], ['run', '用平針走過去']]); if (o.kind === 'line' || o.kind === 'column') pick('方向', 'dir', [['', '自動（就近）'], ['f', '照畫的方向'], ['r', '反方向']]);
  const R = mk('div', { className: 'row' }, button('提前車縫', '（[）', () => order(-1)), button('延後車縫', '（]）', () => order(1))); if (o.start) R.append(button('取消起針點', '', () => { o.start = null; commit(); })); P.append(R);
  const E = mk('div', { className: 'row' }, button('左右翻轉', '', () => mirror(true)), button('上下翻轉', '', () => mirror(false))); if (o.text) E.append(button('轉成圖形', '', () => { delete o.text; o.name = o.name.replace('文字：', ''); commit(); })); if (o.kind !== 'photo' && o.rings.length > (o.kind === 'column' ? 2 : 1) && o.rings.length < 400) E.append(button('拆開', '不相連的部分拆成個別物件', () => splitObj(o))); if (o.kind !== 'manual') E.append(button('轉成逐針', '', () => toManual(o))); if (!o.text && (o.kind === 'fill' && o.rings.length === 1 || o.kind === 'line' && ['satinline', 'zigzag'].includes(S.resolveType(o)))) E.append(button('變成緞面柱', '兩邊可以各自調整寬窄，針向跟著形狀轉彎', () => toColumn(o))); E.append(button('複製針法', '記住這個物件的針法設定，不含線色', () => { copyLook(o); redraw(); })); if (look) E.append(button('貼上針法', '套用剛才複製的針法設定', pasteLook)); P.append(E);
  const l = mk('input', { type: 'checkbox', checked: !!o.lock }); l.onchange = () => { o.lock = l.checked; commit(); }; field('鎖定（畫布上點不到）', l);
}
function initTools() {
  for (const [k, [n, s, d]] of Object.entries(TOOLS)) { const b = button('', `${n}（${s}）`, () => setTool(k)), v = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); b.dataset.t = k; v.setAttribute('viewBox', '0 0 20 20'); v.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); v.append(p); b.append(v, mk('span', { textContent: n })); b.setAttribute('aria-pressed', k === tool); $('tools').append(b); }
  cv.onpointerleave = () => { if (['erase', 'brush'].includes(tool) && !drag) { mouse = null; draw(); } }; cv.onpointerdown = pointerDown; cv.onpointermove = pointerMove; cv.onpointerup = cv.onpointercancel = pointerUp; cv.ondblclick = doubleClick; cv.oncontextmenu = e => e.preventDefault(); addEventListener('keydown', keyDown); addEventListener('keyup', e => { if (e.key === ' ') { space = false; if (!(drag && drag.m === 'pan')) cv.style.cursor = tool === 'hand' ? 'grab' : pen ? 'crosshair' : ''; } });
  let pad = false, padT = 0; /* 滑鼠滾輪每格是 120 的倍數；觸控板兩指滑動改成平移，兩指開合仍是縮放 */
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); if (e.timeStamp - padT > 250) pad = e.deltaMode === 0 && !e.ctrlKey && !e.metaKey && (e.deltaX !== 0 || !e.wheelDeltaY || e.wheelDeltaY % 120 !== 0); padT = e.timeStamp; if (pad && !e.ctrlKey && !e.metaKey) { ox -= e.deltaX; oy -= e.deltaY; return draw(); } zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const tog = (id, f) => { $(id).onclick = () => { const v = f(); $(id).setAttribute('aria-pressed', v); draw(); }; }; tog('vGrid', () => gridOn = !gridOn); tog('vSnap', () => snapOn = !snapOn); tog('vOut', () => outline = !outline); tog('vRule', () => rulerOn = !rulerOn); toolOpts();
}
