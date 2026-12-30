'use strict';
/* 自由打版加強：即時針跡、接著畫、拉彎線段、彎曲針向、緞面柱轉換、描成色塊、接線、整理節點、針法複製 */
let live = true, fillType = 'auto', fillGap = 0, dirCurve = false, resume = null, tail = null, popped = [], lineUp = [], look = null;
const wideLine = () => (tool === 'line' || tool === 'pen' && penAs === 'line') && ['satinline', 'zigzag', 'estitch'].includes(lineType);
const usable = o => !isLocked(o) && !isOff(o);
function dropPen() { pen = []; slid = null; popped = []; resume = null; tail = null; }
let slid = null; // 最近一次拖動的點，復原時先還原它
function backPoint() { if (slid && slid.n === pen.length && pen[slid.i]) { pen[slid.i] = slid.q; slid = null; return; } slid = null; if (pen.length) popped.push(pen.pop()); if (!pen.length) resume = null; }
/** 接著畫時，原有的點不因為畫面縮小、距離太近而被刪掉 */
function tidyPen() { const n = resume ? Math.min(resume.n, pen.length) : 0; return pen.filter((p, i) => i < n || !i || near(p, pen[i - 1]) * zoom > 3); }
const revNodes = N => N.slice().reverse().map(p => p.length > 3 ? [p[0], p[1], p[2], p[5], p[6], p[3], p[4]] : p.slice());
/** 每個點都寫明控制桿，之後在頭尾加點也不會改變原本的形狀 */
const fixArms = (N, closed) => N.map((p, i) => [p[0], p[1], p[2] ? 1 : 0, ...armsOf(N, closed, i)]);

/* ---------- 接著畫 ---------- */
function tailAt(p) {
  const k = tool === 'line' || tool === 'pen' && penAs === 'line' ? 'line' : tool === 'column' && !tracing() ? 'column' : tool === 'manual' ? 'manual' : ''; if (!k) return null; let b = null, m = 11 / zoom;
  for (const o of objs) if (o.kind === k && usable(o)) o.rings.forEach((r, ri) => {
    if (r.closed || k === 'column' && ri % 2) return; const q = k === 'column' ? o.rings[ri + 1].pts : null, n = r.pts.length - 1;
    for (const end of [0, 1]) { const i = end ? n : 0, a = r.pts[i], C = q ? [a, q[i], [(a[0] + q[i][0]) / 2, (a[1] + q[i][1]) / 2]] : [a]; for (const c of C) { const d = near(c, p); if (d < m) { m = d; b = { o, ri, end, p: C[C.length - 1] }; } } }
  }); return b;
}
function startResume(h) {
  const { o, ri, end } = h; if (!readyNodes(o)) return; const r = o.rings[ri]; mouse = null; tail = null;
  if (o.kind === 'column') { let A = r.nodes, B = o.rings[ri + 1].nodes; if (!end) { A = revNodes(A); B = revNodes(B); } pen = A.flatMap((a, i) => [a.slice(), B[i].slice()]); }
  else if (o.kind === 'manual') pen = (end ? r.pts : r.pts.slice().reverse()).map(p => [p[0], p[1], 0]);
  else { const N = fixArms(r.nodes, false); pen = end ? N : revNodes(N); }
  resume = { id: o.id, ri, n: pen.length, end }; select(o.id); notes = ['接著原來的線繼續畫，按 Enter 完成，按 Esc 取消。']; drawStats(); drawList();
  drag = tool === 'pen' ? { m: 'pen', i: pen.length - 1, out: true } : tool === 'line' ? { m: 'free', n: pen.length } : null; draw();
}
const resumed = (o, n) => o.rings.map((r, i) => i === resume.ri ? n.rings[0] : o.kind === 'column' && i === resume.ri + 1 ? n.rings[1] : r);
function endResume(n) { const o = objs.find(q => q.id === resume.id); if (o) { o.rings = resumed(o, n); if (!resume.end && o.taper) o.taper = S.turned(o.taper); select(o.id); } dropPen(); mouse = null; commit(); }

/* ---------- 即時針跡 ---------- */
const ghost = { key: '', plan: null, ms: 0, at: 0, heavy: new Set(), from: null };
/** 正在編輯、要改用即時針跡顯示的物件 */
function editing() {
  if (!live || upto !== null) return null; const d = drag;
  if (pen && pen.length > 1) { if (tool === 'column' && d && d.m === 'free') return null; // 沿粗線描：放開才量寬窄
    const t = tool === 'pen' ? penAs : tool; if (t === 'hole') return null; const slow = ghost.ms > 120, m = mouse && !slow && !(d && (d.on || d.m === 'pen')) && (tool !== 'column' || pen.length % 2) ? [mouse[0], mouse[1], curve && tool !== 'manual' && tool !== 'pen' ? 1 : 0] : null, P = tidyPen(); if (m && near(m, P[P.length - 1]) * zoom > 3) P.push(m);
    const { o } = shapeOf(P.map(p => p.slice()), t, false); if (!o) return null; const old = resume && objs.find(q => q.id === resume.id); if (old) return { L: [{ ...old, rings: resumed(old, o) }], hide: [old.id] };
    const n = { ...DEF, ...fabric(), id: -1, color: ink, ...o }; if (ref && ref.show && autoInk) n.color = refColor(n) || ink; return { L: [n], hide: [] };
  }
  if (d && d.moved && ['node', 'arm', 'bend', 'xf'].includes(d.m)) { const L = d.o ? [d.o] : d.L; if (L.length > 4 || L.some(o => ghost.heavy.has(o.id))) return null; return { L, hide: L.map(o => o.id) }; } return null;
}
let nowEdit = null;
function hiddenIds() { nowEdit = editing(); return nowEdit && nowEdit.hide.length ? new Set(nowEdit.hide) : null; }
function drawGhost() {
  if (!nowEdit) { ghost.plan = null; ghost.key = ''; if (!pen) ghost.ms = 0; return; } const key = JSON.stringify(nowEdit.L.map(o => [o.id, o.color, o.type, o.width, o.taper, o.spacing, o.rings.map(r => r.pts)])), t = performance.now();
  if (key !== ghost.key) { if (ghost.plan && t - ghost.at < ghost.ms * 2) setTimeout(draw, ghost.ms); /* 大圖形重算較久，先沿用上一次的結果 */ else { ghost.plan = S.build(nowEdit.L, { autoTrim: cut.on, trimAt: cut.at, bare: cut.bare }); ghost.key = key; ghost.at = performance.now(); ghost.ms = ghost.at - t; if (ghost.ms > 200 && drag) for (const o of nowEdit.L) ghost.heavy.add(o.id); } }
  const Q = ghost.plan; let ci = 0, p = null, T = mixTones(Q.colors[0] || ink); g.lineCap = 'round'; const w = Math.max(.6, .42 * zoom); g.globalAlpha = .9;
  for (const s of Q.cmds) { if (s.c === S.COLOR) T = mixTones(Q.colors[++ci]); if (s.c === S.STITCH && p && p.c === S.STITCH) { g.beginPath(); g.moveTo(X(p.x), Y(p.y)); g.lineTo(X(s.x), Y(s.y)); g.strokeStyle = T[0]; g.lineWidth = w; g.stroke(); g.strokeStyle = T[2]; g.lineWidth = w * .7; g.stroke(); } p = s; } g.globalAlpha = 1;
}
/** 輔助標示：可接續的線頭、對齊線、引導線、即時針數 */
function drawAids(act) {
  if (tail && pen && !pen.length) { g.strokeStyle = '#d3128f'; g.lineWidth = 2; g.beginPath(); g.arc(X(tail.p[0]), Y(tail.p[1]), 9, 0, 7); g.stroke(); tagAt('從這裡接著畫', X(tail.p[0]), Y(tail.p[1])); }
  if (lineUp.length) { g.strokeStyle = '#d3128f'; g.lineWidth = 1; g.setLineDash([3, 3]); for (const [a, b] of lineUp) trail([a, b]); g.setLineDash([]); }
  if (tool === 'wand' && onImg()) for (const o of objs) if (!o.auto && !isOff(o) && ['fill', 'line', 'column'].includes(o.kind)) { g.globalAlpha = .55; g.fillStyle = o.color; g.beginPath(); if (o.kind === 'fill') for (const r of o.rings) { r.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.closePath(); } g.fill(o.rule); g.globalAlpha = 1; g.strokeStyle = act; g.lineWidth = 2; drawOutline(o); } // 描圖時看得到已經描好的部分
  const G = drag && drag.m === 'dirc' ? [drag.P] : tool === 'dir' ? selected().filter(o => o.guide && !isOff(o)).map(o => o.guide) : []; if (tool === 'dir') drawComb(combing ? refComb() : selected().filter(o => o.type === 'fur' && o.comb && !isOff(o)).flatMap(o => o.comb)); for (const P of G) { g.strokeStyle = '#fff'; g.lineWidth = 5; trail(P); g.strokeStyle = act; g.lineWidth = 2.5; trail(P); }
}

/* ---------- 對齊輔助線 ---------- */
function alignTo(q) {
  const C = [], moving = drag && drag.o; if (pen) C.push(...pen); for (const o of objs) if (!isOff(o) && o !== moving) { const b = S.bbox(o.rings); C.push([b.x0, b.y0], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], [b.x1, b.y1]); } if (moving) for (const r of moving.rings) for (const n of r.nodes || []) if (!drag.skip || !drag.skip.has(n)) C.push(n);
  const r = q.slice(), hit = [null, null]; for (const a of [0, 1]) { let m = 6 / zoom; for (const c of C) { const d = Math.abs(c[a] - q[a]); if (d < m) { m = d; hit[a] = c; r[a] = c[a]; } } } for (const c of hit) if (c) lineUp.push([[c[0], c[1]], r]); return r;
}

/* ---------- 拉彎線段 ---------- */
/** 游標附近的線段：第幾圈、第幾段、段內位置 t */
function segAt(o, p, px) {
  let b = null, m = px / zoom; o.rings.forEach((r, ri) => { if (!r.nodes || r.nodes.length < 2) return; const C = curvePts(r.nodes, r.closed), L = C.length; for (let j = 0; j < (r.closed ? L : L - 1); j++) { const [d, u] = segDist(p, C[j], C[(j + 1) % L]); if (d < m) { m = d; b = { ri, i: C.seg[j], j, u, C }; } } }); if (!b) return null;
  const f = b.C.seg.indexOf(b.i), k = b.C.seg.filter((s, j) => s === b.i && (o.rings[b.ri].closed || j < b.C.length - 1)).length; return { ri: b.ri, i: b.i, t: lim((b.j - f + b.u) / k, .15, .85) };
}
function startBend(o, s, p) { const r = o.rings[s.ri], N = r.nodes, j = (s.i + 1) % N.length, { A, B } = tangents(N, r.closed, s.i), a = armsOf(N, r.closed, s.i), b = armsOf(N, r.closed, j); return { m: 'bend', o, r, i: s.i, j, t: s.t, p, A, B, a, b, na: N[s.i].slice(), nb: N[j].slice() }; }
/** 移動兩端控制桿，讓抓住的那一點剛好跟著游標 */
function bendTo(d, p) {
  const t = d.t, k = 1 / (3 * t * (1 - t) * ((1 - t) ** 2 + t * t)), v = [(p[0] - d.p[0]) * k, (p[1] - d.p[1]) * k], N = d.r.nodes, a = d.na.slice(0, 3), b = d.nb.slice(0, 3); setArms(a, d.a); setArms(b, d.b);
  pullArm(a, 1, [d.A[0] / 3 + v[0] * (1 - t), d.A[1] / 3 + v[1] * (1 - t)], false); pullArm(b, 0, [-d.B[0] / 3 + v[0] * t, -d.B[1] / 3 + v[1] * t], false); N[d.i] = a; N[d.j] = b; renode(d.o, d.r);
}

/* ---------- 彎曲針向 ---------- */
let combing = false; // 正在照片上畫毛流方向
const softGuide = P => { const N = thin(P, .4).map((p, i, A) => [p[0], p[1], i && i < A.length - 1 ? 1 : 0]), C = curvePts(N, false), L = runLenOf(C); return S.resample(C, Math.max(1, L / 24)).map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]); };
const drawComb = L => { for (const P of L) { if (P.length < 2) continue; g.lineCap = 'round'; for (const [w, c] of [[5, '#fff'], [2.5, '#d6336c']]) { g.strokeStyle = c; g.lineWidth = w; trail(P); } } g.lineCap = 'butt'; }, refComb = () => ref ? ref.comb.map(L => L.map(p => [ref.x + p[0] * ref.w, ref.y + p[1] * ref.w])) : [];
/** 梳毛：一個色塊可以畫很多條，針跡會在中間慢慢轉彎 */
function endGuide(P) {
  if (combing && ref) { if (P.length < 3 || near(P[0], P[P.length - 1]) < 2) return tell('線太短，請順著毛的方向畫長一點。'); ref.comb.push(softGuide(P).map(p => [+((p[0] - ref.x) / ref.w).toFixed(5), +((p[1] - ref.y) / ref.w).toFixed(5)])); saveRef(); return tell(`已畫 ${ref.comb.length} 條毛流線。可以繼續畫，或按「自動轉成刺繡」。`); }
  { let T = selected().filter(o => o.kind === 'fill' && usable(o) && o.type === 'fur'); if (!T.length && !selected().length) { const o = hit(P[P.length >> 1]); if (o && o.type === 'fur' && usable(o)) { select(o.id); T = [o]; } } if (T.length) { if (P.length < 3 || near(P[0], P[P.length - 1]) < 2) return tell('線太短，請順著毛的方向畫長一點。'); for (const o of T) o.comb = [...(o.comb || []), softGuide(P)].slice(-60); return commit(); } }
  let T = selected().filter(o => o.kind === 'fill' && usable(o)); if (!T.length) { const o = hit(P[P.length >> 1]); if (o && o.kind === 'fill') { select(o.id); T = [o]; } } if (P.length < 3 || near(P[0], P[P.length - 1]) < 3) return tell('弧線太短，請在色塊上畫長一點。頭尾也不要靠在一起。'); if (!T.length) return tell('請在色塊上畫弧線。線條和緞面柱的針向由形狀決定。');
  const N = thin(P, .4).map((p, i, A) => [p[0], p[1], i && i < A.length - 1 ? 1 : 0]), C = curvePts(N, false), L = C.reduce((s, p, i) => i ? s + near(C[i - 1], p) : 0, 0), soft = Q => Q.map((p, i) => i && i < Q.length - 1 ? [0, 1].map(k => (Q[i - 1][k] + 2 * p[k] + Q[i + 1][k]) / 4) : p), G = soft(soft(soft(soft(S.resample(C, Math.max(1, L / 24)))))).map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]); let n = 0, fx = 0;
  const a = G[0], z = G[G.length - 1], u = [(z[0] - a[0]) / near(a, z), (z[1] - a[1]) / near(a, z)], steep = G.some((p, i) => { if (!i) return false; const x = p[0] - G[i - 1][0], y = p[1] - G[i - 1][1], f = x * u[0] + y * u[1], s = Math.abs(x * u[1] - y * u[0]); return s > 1.25 * Math.max(f, 0) + .02; });
  for (const o of T) { if (o.fx) { fx++; continue; } if (!['tatami', 'satinfill'].includes(S.resolveType(o))) o.type = 'tatami'; o.guide = G.map(p => p.slice()); n++; } if (!n) return tell('有花樣效果的色塊不能用彎的針向，請先取消花樣。'); notes = [...(steep ? ['弧線彎得太急的地方已自動放緩，避免針跡擠在一起。'] : []), ...(fx ? ['有花樣效果的色塊已略過。'] : [])]; commit();
}

/* ---------- 變成緞面柱 ---------- */
function toColumn(o) {
  const keepEnds = o.kind === 'line' && S.resolveType(o) === 'satinline' && !o.rings.some(r => r.closed), R = [], pair = (A, B) => { const a = { closed: false, pts: A }, b = { closed: false, pts: B }; pairNodes(a, b, .25); for (const r of [a, b]) { r.nodes.forEach(n => { n[0] = +n[0].toFixed(3); n[1] = +n[1].toFixed(3); }); renode({ kind: 'column' }, r); } R.push(a, b); }, len = P => P.reduce((s, p, i) => i ? s + near(P[i - 1], p) : 0, 0);
  if (o.kind === 'line') { readyNodes(o); for (const r of o.rings) { // 每個節點對應一對邊點，彎的線段中間再補幾對
    const N = r.nodes, n = N.length, loop = isLoop(N, r.closed), Q = [], h = o.width / 2, at = (i, t) => { const a = N[i], b = N[(i + 1) % n], { A, B } = tangents(N, r.closed, i), f = q => (2 * t ** 3 - 3 * t * t + 1) * a[q] + (t ** 3 - 2 * t * t + t) * A[q] + (3 * t * t - 2 * t ** 3) * b[q] + (t ** 3 - t * t) * B[q]; return [f(0), f(1)]; }, way = (p, q) => { const l = near(p, q) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const segs = loop ? n : n - 1, turn = (u, v) => Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])); let was = loop ? way(at(segs - 1, .98), at(segs - 1, 1)) : null; if (len(r.pts) < .5) continue;
    for (let i = 0; i < segs; i++) { const u = way(at(i, 0), at(i, .02)); Q.push([at(i, 0), was, u]); let sum = 0, p = u; for (let k = 1; k < 20; k++) { const d = way(at(i, k / 20), at(i, k / 20 + .02)); sum += turn(p, d); p = d; } const m = Math.ceil(sum / .55); for (let k = 1; k < m; k++) { const d = way(at(i, k / m - .01), at(i, k / m + .01)); Q.push([at(i, k / m), d, d]); } was = way(at(i, .98), at(i, 1)); } Q.push([at(segs - 1, 1), was, loop ? Q[0][2] : null]); if (loop) Q[0][1] = was;
    const A = [], B = []; Q.forEach(([p, a, b], i) => { const u = a || b, v = b || a, t = [u[0] + v[0], u[1] + v[1]], l = hyp(...t) || 1, k = h * Math.min(1.6, 2 / l), s = i && i < Q.length - 1 && turn(u, v) < .35 ? 1 : 0; A.push([p[0] - t[1] / l * k, p[1] + t[0] / l * k, s]); B.push([p[0] + t[1] / l * k, p[1] - t[0] / l * k, s]); }); for (const P of [A, B]) { const q = { closed: false, nodes: P, pts: [] }; renode({ kind: 'column' }, q); R.push(q); } }
  } else {
    readyNodes(o); const r = o.rings[0], N = r.nodes, C = curvePts(N, true), n = C.length; let s = [...picked].map(k => unkey(k)[1]).filter(i => i < N.length).map(i => C.seg.indexOf(i)).sort((a, b) => a - b);
    if (s.length !== 2) { let m = -1; s = [0, n >> 1]; const st = Math.max(1, Math.floor(n / 240)); for (let i = 0; i < n; i += st) for (let j = i + 1; j < n; j += st) { const d = near(C[i], C[j]); if (d > m) { m = d; s = [i, j]; } } } // 沒有指定頭尾時，用相距最遠的兩點
    const A = C.slice(s[0], s[1] + 1), B = [...C.slice(s[1]), ...C.slice(0, s[0] + 1)].reverse(), k = Math.max(6, Math.ceil(Math.max(len(A), len(B)) / .5)), even = P => S.resample(P, len(P) / k); if (len(A) < 1 || len(B) < 1) return tell('頭尾兩點太近，請選形狀兩端的點。'); pair(even(A).map(p => p.slice(0, 2)), even(B).map(p => p.slice(0, 2)));
  }
  if (!R.length) return tell('這個物件太小，不能變成緞面柱。'); if (R.some((r, i) => r.pts.length !== R[i ^ 1].pts.length)) return tell('這個形狀太複雜，不能變成緞面柱。'); let wide = 0; for (let i = 0; i < R.length; i += 2) R[i].pts.forEach((p, j) => { wide = Math.max(wide, near(p, R[i + 1].pts[j])); });
  Object.assign(o, { kind: 'column', type: 'column', rings: R, fx: '' }); for (const k of ['guide', 'groups', 'mixed', 'edge', 'auto', ...(keepEnds ? [] : ['taper'])]) delete o[k]; picked.clear(); notes = ['已變成緞面柱。拖曳兩側的點可調整寬窄，按住 Option（Alt）拖曳會兩邊一起變。', ...(wide > 9 ? [`最寬處有 ${wide.toFixed(1)} mm，長針會自動分段。想要平整一點，可以改回色塊用平針填滿。`] : [])]; if (tool !== 'node') setTool('node'); const say = notes; commit(); notes = say; drawStats();
}

/* ---------- 魔術棒描成色塊 ---------- */
function wandFill() {
  if (!wsel) return tell('請先用魔術棒點選底圖上的一塊顏色。'); const W = ref.W, H = ref.H; let A = Float32Array.from(wsel, v => v ? 255 : 0);
  for (let t = 0; t < 2; t++) for (const [d, lo, hi] of [[1, x => x % W > 0, x => x % W < W - 1], [W, x => x >= W, x => x < W * (H - 1)]]) { const Z = new Float32Array(A.length); for (let i = 0; i < A.length; i++) Z[i] = ((lo(i) ? A[i - d] : 0) + 2 * A[i] + (hi(i) ? A[i + d] : 0)) / 4; A = Z; }
  const k = ref.w / W, area = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2), PW = W + 2, B = new Float32Array(PW * (H + 2)); for (let y = 0; y < H; y++) B.set(A.subarray(y * W, y * W + W), (y + 1) * PW + 1); // 外圍留一圈空白，碰到圖邊也能封閉
  const rings = S.trace(B, PW, H + 2, .4).map(P => P.map(p => [(p[0] - .5 - W / 2) * k + ref.x, (p[1] - .5 - H / 2) * k + ref.y])).filter(P => area(P) > .4).map(pts => { const r = { closed: true, pts }; if (pts.length < 1500) { r.nodes = toNodes(r, .12); renode({}, r); } return r; }); if (!rings.length) return tell('選到的範圍太小，繡不出來。請調高容許色差再點一次。');
  const n = add({ name: '描圖色塊', kind: 'fill', type: fillType, rule: 'evenodd', color: ink, rings }); n.name += ' ' + objs.filter(q => q.name.startsWith('描圖色塊')).length; const c = refColor(n); if (c) n.color = c; wsel = null; wtint = null; notes = ['已描成色塊，可以繼續點下一塊。要修形狀請用節點工具。']; symCopy(n); placeAll(n); const say = notes; commit(); notes = say; drawStats(); toolOpts();
}

/* ---------- 接線、整理節點 ---------- */
function joinLines() {
  const L = selected().filter(o => !isLocked(o)), k = L[0] && L[0].kind; if (L.length < 2 || L.some(o => o.kind !== k || o.rings.length !== 1 || o.rings[0].closed)) return tell('請選取兩條以上沒有封閉的線。有多段的線請先「拆開」。');
  const man = k === 'manual', get = o => { if (man) return o.rings[0].pts.map(p => p.slice()); readyNodes(o); return fixArms(o.rings[0].nodes, false); }, rev = N => man ? N.slice().reverse() : revNodes(N), rest = L.slice(1).map(get); let P = get(L[0]);
  while (rest.length) { let b = null; rest.forEach((N, i) => { for (const [head, r] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const a = head ? P[0] : P[P.length - 1], z = r ? N[N.length - 1] : N[0], d = near(a, z); if (!b || d < b.d) b = { d, i, head, r }; } }); let N = rest.splice(b.i, 1)[0]; if (b.head) P = rev(P); if (b.r) N = rev(N); const a = P[P.length - 1], z = N[0]; if (b.d < .4) { if (!man) { a[2] = 0; a[5] = z[5]; a[6] = z[6]; } N.shift(); } else if (!man) { a[2] = z[2] = 0; a[5] = a[6] = z[3] = z[4] = 0; } P.push(...N); }
  const o = L[0], r = { closed: false, pts: P }; if (!man) { r.nodes = P; renode(o, r); } o.rings = [r]; const G = new Set(L.slice(1)); objs = objs.filter(q => !G.has(q)); select(o.id); more.clear(); notes = ['已接成一條，機器會一次車完。']; commit();
}
function tidyNodes(o, soft) {
  let a = 0, b = 0; for (const r of o.rings) {
    a += r.nodes.length; let P = curvePts(r.nodes, r.closed).map(p => [p[0], p[1]]); if (soft && P.length > 4) { const L = P.reduce((s, p, i) => i || r.closed ? s + near(p, P[(i - 1 + P.length) % P.length]) : s, 0), Q = S.resample(r.closed ? [...P, P[0]] : P, Math.max(.3, L / 1500)); if (r.closed) Q.pop(); P = Q; const n = P.length, w = Math.max(2, Math.round(1.8 / (L / n))), at = i => r.closed ? Q[(i + n) % n] : Q[lim(i, 0, n - 1)], sharp = Q.map((p, i) => { const a = at(i - w), b = at(i + w), u = Math.atan2(p[1] - a[1], p[0] - a[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0]), d = Math.abs(u - v); return Math.min(d, 2 * Math.PI - d); }); // 用前後約 2 mm 的走向判斷是不是真的轉角
      const fixed = sharp.map((v, i) => !r.closed && (!i || i === n - 1) || v > .8 && Array.from({ length: 2 * w + 1 }, (_, k) => sharp[r.closed ? (i + k - w + n) % n : lim(i + k - w, 0, n - 1)]).every(q => q <= v)); for (let t = lim(Math.round(L * .5), 4, 24); t > 0; t--) P = P.map((p, i) => { if (fixed[i]) return p; const u = P[(i - 1 + n) % n], v = P[(i + 1) % n]; return [(u[0] + 2 * p[0] + v[0]) / 4, (u[1] + 2 * p[1] + v[1]) / 4]; }); }
    const N = toNodes({ pts: P, closed: r.closed }, soft ? .15 : .2); if (N.length <= r.nodes.length || soft) r.nodes = N; renode(o, r); b += r.nodes.length;
  } delete o.text; picked.clear(); notes = [`節點 ${a} 個變成 ${b} 個。`]; commit();
}

/* ---------- 複製與貼上針法 ---------- */
const LOOK = ['taper', 'spacing', 'len', 'runLen', 'pull', 'underlay', 'width', 'cell', 'motif', 'trim'], LOOKF = ['angle', 'angleAuto', 'fx', 'fxTwo', 'fxColor', 'fxSize', 'fxGap', 'fxAngle'];
function copyLook(o) { look = { kind: o.kind, type: o.type, edge: !!o.edge }; for (const k of [...LOOK, ...LOOKF]) look[k] = o[k]; notes = ['已記住針法。選取其他物件，再按「貼上針法」。']; }
function pasteLook() { let n = 0; for (const o of selected()) { if (isLocked(o) || !look) continue; for (const k of LOOK) if (look[k] === undefined) delete o[k]; else o[k] = look[k]; if (o.kind === look.kind) { o.type = look.type; if (o.kind === 'fill') { for (const k of LOOKF) o[k] = look[k]; look.edge ? o.edge = true : delete o.edge; } } n++; } notes = n ? [`已套用到 ${n} 個物件。`] : ['這個物件已鎖定，請先解鎖。']; commit(); }

/* ---------- 徒手線：平滑、放開就完成 ---------- */
let smooth = 3, oneGo = true, lost = null, hov = null, nudge = {};
const keepFree = () => putLS('free', { smooth, oneGo, autoW, holeFill, hug, colTaper, colTrace, autoLay });
function initFree() { const s = LS('free') || {}; if (Number.isFinite(s.smooth)) smooth = lim(s.smooth, 0, 10); if (typeof s.oneGo === 'boolean') oneGo = s.oneGo; if (typeof s.colTaper === 'string' && Object.hasOwn(S.ENDS, s.colTaper)) colTaper = s.colTaper; if (typeof s.autoW === 'boolean') autoW = s.autoW; if (typeof s.hug === 'boolean') hug = s.hug; if (typeof s.autoLay === 'boolean') autoLay = s.autoLay; if (typeof s.colTrace === 'boolean') colTrace = s.colTrace; if (typeof s.holeFill === 'boolean') holeFill = s.holeFill; }
/** 快速揮動時，瀏覽器會把中間的位置併在一起；全部取出來線才不會變成折線 */
const allMoves = e => { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; return L.length ? L : [e]; };
const runLenOf = P => P.reduce((s, p, i) => i ? s + near(P[i - 1], p) : 0, 0);
function smoothOpt(lab, O) { const b = lab('平滑', mk('input', { type: 'range', min: 0, max: 10, step: 1, value: smooth, title: '去掉手抖；轉角會保留' })), t = mk('span', { textContent: smooth, style: 'flex:none;width:18px' }); O.append(t); b.oninput = () => { smooth = +b.value; t.textContent = smooth; keepFree(); }; }
/** 徒手線整理成少量節點：先找出真正的轉角，轉角之間再磨平；px 為每公釐的畫面像素 */
function fitStroke(F, px, level, closed) {
  let P = F.map(p => [p[0], p[1]]); const L = runLenOf(P), n = Math.max(2, Math.min(900, Math.round(L * px / 2))), a0 = P[0]; if (L < 1e-6) return [[...a0, 0]];
  if (closed) { // 先裁掉畫過頭重疊的部分，再把側向的落差分攤到最後一段，接起來才沒有折角
    let k = P.length - 1; for (let i = Math.floor(P.length * .8); i < P.length; i++) if (near(P[i], a0) < near(P[k], a0)) k = i; P.length = Math.max(3, k + 1); const z = P[P.length - 1], dir = (a, b) => { const l = near(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, far = px => { let i = P.length - 1; while (i > 0 && near(P[i], z) < px) i--; return P[i]; }, ahead = d => P.find(p => near(p, a0) >= d) || z, e = Math.min(L / 12, 12 / px), d1 = dir(far(e), z), d2 = dir(a0, ahead(e)), w0 = [d1[0] + d2[0], d1[1] + d2[1]], u = hyp(...w0) > .3 ? dir([0, 0], w0) : d1, g0 = [a0[0] - z[0], a0[1] - z[1]], f = g0[0] * u[0] + g0[1] * u[1], v = [g0[0] - f * u[0], g0[1] - f * u[1]], all = runLenOf(P); let s = 0, was = P[0];
    P = P.map(p => { s += near(was, p); was = p; const t = Math.max(0, (s / all - .8) / .2); return [p[0] + v[0] * t, p[1] + v[1] * t]; }); if (near(P[P.length - 1], a0) > 1e-6) P.push(a0.slice()); else P[P.length - 1] = a0.slice();
  }
  P = S.resample(P, runLenOf(P) / n); const m = P.length, last = m - 1, at = i => closed ? P0[((i % last) + last) % last] : P0[lim(i, 0, last)], P0 = P.slice(), w = Math.max(2, Math.min(6, Math.floor(m / 6))), way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const sharp = P.map((p, i) => { if (!closed && (i < 2 || i > last - 2)) return 0; const d = Math.abs(way(at(i - w), p) - way(p, at(i + w))); return Math.min(d, 2 * Math.PI - d); }), top = (i, r) => { for (let k = -r; k <= r; k++) { const j = closed ? (i + k + last) % last : lim(i + k, 0, last); if (sharp[j] > sharp[i] || sharp[j] === sharp[i] && j < i) return false; } return true; };
  const K = []; for (let i = 0; i < (closed ? last : m); i++) if (!closed && (!i || i === last) || sharp[i] > 1 && top(i, w)) K.push(i); let ring = P;
  const fixed = new Set(K); if (closed) ring = P.slice(0, last); const N = ring.length, near2 = i => closed ? (i + N) % N : lim(i, 0, N - 1);
  for (let t = Math.round(level * level * .8); t > 0; t--) ring = ring.map((p, i) => { if (fixed.has(i)) return p; const u = ring[near2(i - 1)], v = ring[near2(i + 1)]; return [(u[0] + 2 * p[0] + v[0]) / 4, (u[1] + 2 * p[1] + v[1]) / 4]; });
  const tol = lim((.7 + level * .25) / px, .04, .5); if (closed && !K.length) return toNodes({ pts: ring, closed: true }, tol);
  const out = [], C = closed ? K.map((k, i) => [k, i + 1 < K.length ? K[i + 1] : K[0] + N]) : K.slice(1).map((k, i) => [K[i], k]);
  for (const [a, b] of C) { const Q = []; for (let i = a; i <= b; i++) Q.push(ring[closed ? i % N : i]); const q = toNodes({ pts: Q, closed: false }, tol).map(p => p.slice()); if (out.length) out.pop(); out.push(...q); } if (closed) out.pop(); return out;
}
/** 照底圖描線、還沒畫別的點：畫面縮小時短撇只有幾個像素長，也要認得出來 */
const tickable = d => d.n === 1 && oneGo && tool === 'line' && hug && !resume && !!ref && ref.show;
function freeMove(d, e) {
  if (d.tidy) { if (d.tidy.line) { const q = inv(e); pen[pen.length - 1] = [q[0], q[1], 0]; } return; }
  d.raw = d.raw || []; for (const c of allMoves(e)) { const q = inv(c); if (!d.on) { d.raw.push(q); if (near(q, pen[d.n - 1]) * zoom < (tickable(d) ? 5 : 8)) continue; d.on = true; } else d.raw = [q]; for (const p of d.raw) if (near(p, pen[pen.length - 1]) * zoom > 1.5) pen.push([p[0], p[1], 0]); d.raw = []; }
  if (d.on && resume && !d.sure && runLenOf(pen.slice(d.n - 1)) * zoom > 18) { d.sure = true; newLine(d); }
}
/** 從舊線的線頭起筆，但往別的方向畫：當成新的一條線，不接在舊線上 */
function newLine(d) {
  if (tool !== 'line' || d.n !== resume.n || !resume.p) return; const a = pen[d.n - 1], b = pen[d.n - 2], z = pen[pen.length - 1]; if (!b) return; const u = hyp(a[3] || 0, a[4] || 0) > 1e-6 ? [a[3], a[4]] : [b[0] - a[0], b[1] - a[1]]; // 往回指的方向
  const v = [z[0] - a[0], z[1] - a[1]];
  if (-(u[0] * v[0] + u[1] * v[1]) > .3 * hyp(u[0], u[1]) * hyp(v[0], v[1])) return; const p = resume.p; pen = [[p[0], p[1], 0], ...pen.slice(d.n)]; d.n = 1; resume = null; notes = []; drawStats();
}
function freeEnd(d) {
  if (d.tidy) return oneGo ? finish(!d.tidy.line) : draw();
  if (!d.on) return draw(); if (tool === 'column') return traceColumn(d); const F = pen.slice(d.n - 1), head = pen.slice(0, d.n - 1), long = runLenOf(F) * zoom, whole = d.n === 1; if (long < 14 && !(tickable(d) && runLenOf(F) > .5 && near(F[0], F[F.length - 1]) > runLenOf(F) * .75 && (blobLine(F, 1, labAt) || long > 6 && fitShort(F, .9, labAt, onLine())))) { pen.length = d.n; return draw(); } // 點的時候手晃了一下，不算徒手畫
  const shut = !resume && (whole ? pen.length > 8 && near(pen[0], pen[pen.length - 1]) * zoom < 14 && long > 40 : pen.length > 3 && near(pen[0], pen[pen.length - 1]) * zoom < 14), was = F[0], fillish = tool !== 'line';
  if (whole && shut) { pen = fitStroke(F, zoom, smooth, true); pen = hugNodes(pen, true, false, tool !== 'line'); return oneGo ? finish(true) : draw(); }
  let T = fitStroke(F, zoom, smooth, false); if (tool === 'line') T = hugNodes(T, false, !whole); if (!whole || tool !== 'line') T[0] = was.slice(); if (was.length > 3) { const a = fixArms([[was[0], was[1], 0], ...T.slice(1)], false)[0]; T[0][5] = a[5]; T[0][6] = a[6]; joinArm(T[0], 5); }
  pen = [...head, ...T]; if (shut) { pen.pop(); return finish(true); } if (oneGo && whole && joinHalf(pen, tool === 'line' ? 'line' : 'fill') && tool !== 'hole') { halfOK = true; return finish(fillish); } if (oneGo && (whole || resume && d.n === resume.n)) { if (fillish && whole && pen.length > 2) pen = hugNodes(pen.map((p, i) => i && i < pen.length - 1 ? p : [p[0], p[1], 0]), true, false, true); return finish(fillish); } draw();
}
/** 接點兩側方向相近時改成平順；k 為剛改的一側（3 進、5 出） */
function joinArm(p, k) { const o = 8 - k, a = hyp(p[k], p[k + 1]), b = hyp(p[o], p[o + 1]); p[2] = 0; if (a < 1e-6 || b < 1e-6) return; const c = -(p[k] * p[o] + p[k + 1] * p[o + 1]) / a / b; if (c > .82) { p[2] = 1; p[k] = -p[o] / b * a; p[k + 1] = -p[o + 1] / b * a; } }

/* ---------- 畫到一半：調整先前的點、取消、救回 ---------- */
/** 可以直接拖的點；第一點留給封閉、最後一點留給鋼筆收回控制桿，按住 ⌘／Ctrl 則都可以拖 */
function penHit(p, e) { const m = e.metaKey || e.ctrlKey; if (!pen || tool === 'manual' && !m) return -1; let b = -1, d = (m ? 11 : 7) * fat / zoom; pen.forEach((q, i) => { if (!m && (!i && tool !== 'column' || i === pen.length - 1 && tool === 'pen')) return; const l = near(p, q); if (l < d) { d = l; b = i; } }); return b; }
function grabPen(p, e) {
  if (e.button || space) return null; if (tool === 'pen' && (e.metaKey || e.ctrlKey)) for (let i = Math.max(0, pen.length - 2); i < pen.length; i++) for (const side of [0, 1]) { const q = pen[i], k = 3 + side * 2; if ((q[k] || q[k + 1]) && near([q[0] + q[k], q[1] + q[k + 1]], p) * zoom < 9) return { m: 'parm', i, side }; }
  const i = penHit(p, e); return i < 0 ? null : { m: 'pmove', i, p, q: pen[i].slice() };
}
function dragPen(d, p, e) { const q = pen[d.i]; if (d.m === 'parm') pullArm(q, d.side, turnTo(q, p, e), e.altKey); else { if (!d.on && near(p, d.p) * zoom < 3) return; d.on = true; slid = { n: pen.length, i: d.i, q: d.q }; const t = snapPt([d.q[0] + p[0] - d.p[0], d.q[1] + p[1] - d.p[1]], e, d.q); q[0] = t[0]; q[1] = t[1]; } draw(); }
/** 拖到一半按 Esc：放棄這次拖曳，回到拖曳前 */
function stopDrag() {
  const d = drag; if (['pan', 'ref'].includes(d.m)) return false; drag = null; snapMark = null; lineUp = []; mouse = null;
  if (d.m === 'free') { pen.length = d.n; draw(); return true; } if (d.m === 'pmove') { slid = null; pen[d.i] = d.q; draw(); return true; } if (d.m === 'pair' || d.m === 'pen' && !d.out && !d.close) { pen.pop(); if (!pen.length) resume = null; draw(); return true; }
  if (d.moved && ['move', 'xf', 'node', 'arm', 'bend'].includes(d.m)) keepPick(() => { const k = [sel, [...more]]; load(last); sel = k[0]; more = new Set(k[1]); refresh(); notes = ['已取消這次拖曳。']; drawStats(); }); else draw(); return true;
}
/** 復原、重做後，仍在的節點保持選取 */
function keepPick(f) { const P = [...picked]; f(); picked.clear(); const o = cur(); if (tool !== 'node' || !o || !readyNodes(o)) return; for (const k of P) { const [r, i] = unkey(k); if (o.rings[r] && ND(o, o.rings[r])[i]) picked.add(k); } drawProps(); draw(); }
function undo() { if (drag) return; if (pen && pen.length) { backPoint(); return draw(); } if (lost && pen) { ({ pen, resume } = lost); lost = null; notes = ['已救回剛才那一筆，可以繼續畫。']; drawStats(); return draw(); } nudge = {}; keepPick(() => step(past, future)); }
function redo() { if (drag) return; if (pen && pen.length) { if (popped.length) pen.push(popped.pop()); return draw(); } nudge = {}; keepPick(() => step(future, past)); }
function undoState() { const p = pen && pen.length; $('bUndo').disabled = !(p || lost && pen || past.length); $('bRedo').disabled = !(p ? popped.length : future.length); }
/** 連續按方向鍵只算一步復原 */
function nudged() { const k = [tool, sel, ...more, ...picked].join(), t = performance.now(), same = nudge.k === k && t - nudge.t < 900 && past.length === nudge.n && nudge.s === last, n = past.length; commit(); if (same && past.length > n) past.pop(); nudge = { k, t, n: past.length, s: last }; undoState(); }

/* ---------- 節點：滑過提示、換到下一點 ---------- */
function hover(o, p) { let h = null; if (o && !isLocked(o) && !o.text && o.kind !== 'photo') { const n = nodeHit(o, p); if (n) h = { k: key(...n) }; else if (!['manual', 'column'].includes(o.kind) && !armHit(o, p)) { const s = segAt(o, p, 6); if (s) h = { k: 's' + s.ri + ':' + s.i, s }; } } if ((h && h.k) !== (hov && hov.k)) { hov = h; draw(); } }
function drawHover(o) {
  if (!hov || drag) return; g.strokeStyle = '#d3128f'; if (hov.s) { const r = o.rings[hov.s.ri]; if (!r || !r.nodes) return; const C = curvePts(r.nodes, r.closed), P = C.filter((_, j) => C.seg[j] === hov.s.i), e = r.nodes[(hov.s.i + 1) % r.nodes.length]; if (P.length && e) { g.lineWidth = 3; trail([...P, e]); } }
  else { const [r, i] = unkey(hov.k), n = o.rings[r] && (ND(o, o.rings[r]) || [])[i]; if (n) { g.lineWidth = 2; g.beginPath(); g.arc(X(n[0]), Y(n[1]), 8, 0, 7); g.stroke(); } }
}
function nextNode(d) { const o = cur(); if (!o || !readyNodes(o)) return; const A = o.rings.flatMap((r, ri) => ND(o, r).map((_, i) => key(ri, i))), i = picked.size ? A.indexOf([...picked][picked.size - 1]) : d > 0 ? -1 : 0; if (!A.length) return; picked = new Set([A[(i + d + A.length) % A.length]]); redraw(); }
/** 游標靠近起點時，先提示放開或點下去會封閉 */
function closeHint() {
  const d = drag, free = d && d.m === 'free' && d.on; if (!mouse || !pen || pen.length < (tool === 'pen' ? 2 : 3) || !(['fill', 'line', 'hole', 'pen'].includes(tool) || tool === 'column' && free) || resume || d && !free || near(mouse, pen[0]) * zoom > (free ? 14 : 12) || free && runLenOf(pen) * zoom < 40) return false;
  g.strokeStyle = '#d3128f'; g.lineWidth = 2.5; g.beginPath(); g.arc(X(pen[0][0]), Y(pen[0][1]), 10, 0, 7); g.stroke(); tagAt(free ? '放開就封閉' : '點這裡封閉', X(pen[0][0]), Y(pen[0][1])); return true;
}

/* ---------- 照著底圖描：顏色、粗細、頭尾 ---------- */
let autoW = true, lineTaper = '', colTaper = '', holeFill = false;
const TAPER = { '': '平頭', R: '兩頭圓', b: '兩頭尖', S: '開頭圓', E: '結尾圓', s: '開頭尖', e: '結尾尖', x: '圓到尖', y: '尖到圓' }, endsKey = (a, z) => Object.keys(S.ENDS).find(k => S.ENDS[k][0] === a && S.ENDS[k][1] === z) || '';
function taperPick(v) { const s = mk('select'); for (const [k, t] of Object.entries(TAPER)) s.add(new Option(t, k)); s.value = v; return s; }
const hexLab = c => Photo.lab(...[1, 3, 5].map(i => parseInt(c.substr(i, 2), 16))), apart = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 和設計裡已有的線色很接近時沿用同一色；深色之間的差別繡出來看不出來，放寬一些 */
function sameInk(c, skip) { const L = hexLab(c); let b = null, m = Infinity; for (const o of objs) { if (o === skip || isOff(o) || !/^#[0-9a-f]{6}$/i.test(o.color || '')) continue; const q = hexLab(o.color), d = apart(L, q) / (L[0] < 30 && q[0] < 30 ? 2 : 1); if (d < m) { m = d; b = o.color; } } return m < 9 ? b : c; }
/** 很細的線在底圖上會暈開變淡；如果顏色正好介於用過的線色和旁邊的底色之間，就當成同一色 */
function fadedInk(line, skip) {
  const c = hexLab(line.color), B = line.bg; let b = null, m = 8; if (line.width > 2) return null;
  for (const o of objs) { if (o === skip || !['line', 'column'].includes(o.kind) || isOff(o) || !/^#[0-9a-f]{6}$/i.test(o.color || '')) continue; const q = hexLab(o.color), v = q.map((x, i) => x - B[i]), n = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; if (n < 900) continue; const t = c.reduce((s, x, i) => s + (x - B[i]) * v[i], 0) / n; if (t < .45 || t > 1.1) continue; const d = apart(c, B.map((x, i) => x + v[i] * t)); if (d < m) { m = d; b = o.color; } } return b;
}
/** 底圖某一點的顏色（取鄰近四格平均）；在圖外或已去除時回傳 null */
function refAt(p) {
  const [x, y] = toPx(p), a = Math.floor(x - .5), b = Math.floor(y - .5), u = x - .5 - a, v = y - .5 - b, o = [0, 0, 0]; for (const [i, j, w] of [[a, b, (1 - u) * (1 - v)], [a + 1, b, u * (1 - v)], [a, b + 1, (1 - u) * v], [a + 1, b + 1, u * v]]) { if (i < 0 || j < 0 || i >= ref.W || j >= ref.H) return null; const k = (j * ref.W + i) * 4; if (ref.px[k + 3] < 128) return null; for (let c = 0; c < 3; c++) o[c] += ref.px[k + c] * w; } return o;
}
/** 沿著描好的線，量底圖上那條線的顏色、粗細與頭尾；線下沒有明顯的筆觸時回傳 null */
function readLine(r) {
  const P = r.closed ? [...r.pts, r.pts[0]] : r.pts, L = runLenOf(P), Q = S.resample(P, Math.max(.2, L / 120)), n = Q.length; if (L < .5) return null;
  for (const R of [1.6, 3, 5]) {
    const step = .1, m = Math.round(R / step), W = Q.map((q, i) => {
      const a = Q[Math.max(0, i - 1)], b = Q[Math.min(n - 1, i + 1)], l = near(a, b) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, C = [], D = []; for (let k = -m; k <= m; k++) { const c = refAt([q[0] + nx * k * step, q[1] + ny * k * step]); if (!c) return null; C.push(c); D.push(Photo.lab(...c.map(Math.round))); }
      let at = -1, top = 0; for (let k = m - 6; k <= m + 6; k++) { const d = Math.min(apart(D[k], D[0]), apart(D[k], D[2 * m])); if (d > top) { top = d; at = k; } } if (top < 12) return null;
      const side = s => { const far = apart(D[s < 0 ? 0 : 2 * m], D[at]) / 2; for (let k = at + s, was = 0; k >= 0 && k <= 2 * m; k += s) { const d = apart(D[k], D[at]); if (d >= far) return (Math.abs(k - at) - (d - far) / (d - was || 1)) * step; was = d; } return R; }; return { w: side(-1) + side(1), c: C[at], top, bg: D[0], bg2: D[2 * m] };
    }), ok = W.filter(Boolean); if (ok.length < n * .5) continue;
    const w = ok.map(e => e.w).sort((a, b) => a - b)[Math.floor(ok.length * .85)]; if (w > R * 1.5) continue; const ink = ok.sort((a, b) => b.top - a.top).slice(0, Math.ceil(ok.length / 2)).map(e => e.c), color = '#' + [0, 1, 2].map(c => Math.round(ink.map(e => e[c]).sort((a, b) => a - b)[ink.length >> 1]).toString(16).padStart(2, '0')).join('');
    const tip = G => { const V = G.filter((_, i) => { const s = i * L / (n - 1); return s >= w * .25 && s <= Math.max(w * .8, w * .25 + L / n); }); return V.length && V.reduce((s, e) => s + (e ? e.w : 0), 0) / V.length < w * .75; }, s = !r.closed && L > w * 2 && tip(W), e = !r.closed && L > w * 2 && tip(W.slice().reverse()); const mid = () => [0, 1, 2].map(c => ok.flatMap(e => [e.bg[c], e.bg2[c]]).sort((a, b) => a - b)[ok.length]); return { color, bg: mid(), width: lim(Math.round(Math.min(w, L * .6) * 10) / 10, .8, 30), taper: r.closed ? '' : endsKey(s ? 't' : roundEnd(Q, w, color) ? 'r' : '', e ? 't' : roundEnd(Q.slice().reverse(), w, color) ? 'r' : '') };
  } return null;
}
/** 每一點要沿法線 NV 移動多少（pick[i].c，沒有就由前後帶動），解出平順的位移；keep 越大，沒有目標的地方越留在原位 */
function settle(NV, pick, ds, closed, pin, keep, hold) {
  const n = NV.length;
  const mu = (.55 / ds) ** 2, V = NV.map(() => [0, 0]), W = pick.map(c => c ? 1 : 0);
  for (let round = 0; round < 3; round++) { const N3 = closed ? 3 * n : n, Dg = [], Bx = []; // 平滑的位移場：三對角方程直接解。封閉的圈接成三圈，取中間那圈
    for (let k = 0; k < N3; k++) { const i = k % n, u = NV[i], v = pick[i] ? W[i] : 0, o = pick[i] ? pick[i].c : 0, e = keep + mu * ((k > 0) + (k < N3 - 1)) + (pin && !i || hold && hold[i] ? 1e6 : 0); let a = e + v * u[0] * u[0], b = v * u[0] * u[1], d = e + v * u[1] * u[1], x = v * o * u[0], y = v * o * u[1]; if (k) { const [p, q, r] = Dg[k - 1], z = p * r - q * q, f = mu * mu / z, [X0, Y0] = Bx[k - 1]; a -= f * r; b += f * q; d -= f * p; x += mu * (r * X0 - q * Y0) / z; y += mu * (p * Y0 - q * X0) / z; } Dg.push([a, b, d]); Bx.push([x, y]); }
    let nx = [0, 0]; for (let k = N3 - 1; k >= 0; k--) { const [a, b, d] = Dg[k], z = a * d - b * b, x = Bx[k][0] + (k < N3 - 1 ? mu * nx[0] : 0), y = Bx[k][1] + (k < N3 - 1 ? mu * nx[1] : 0); nx = [(d * x - b * y) / z, (a * y - b * x) / z]; if (!closed || k >= n && k < 2 * n) V[k % n] = nx; }
    pick.forEach((c, i) => { if (c) { const e = c.c - V[i][0] * NV[i][0] - V[i][1] * NV[i][1]; W[i] = 1 / (1 + (e / .25) ** 2); } }); }
  return V;
}
/** 描線貼齊：把大致描過的線 P 移到底圖那條線的正中央。沿線往兩側量底圖顏色，找出線的左右邊緣取中點；
    轉角由兩邊的線段共同決定位置，斷掉或和別條線相交的地方由前後內插。附近沒有明顯的線就回傳 null。
    look(p)：底圖在 p 的 Lab 顏色；reach：最遠可移動多少 mm；pin：起點不動（接著舊線畫）；ends：'none' 頭尾都接在舊線上、'tail' 只有尾端是線的盡頭 */
function hugLine(P, closed, reach, look, pin, ends) {
  const E = .1, H = [.4, .7, 1.1, 1.7, 2.6], gapOf = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid = L => L.slice().sort((a, b) => a - b)[L.length >> 1]; let wide = 0, good = null, tone = null;
  for (let pass = 0; pass < 4; pass++) {
    const L = runLenOf(P); if (L < 1) return null; let Q = [], from = 0; const step = Math.max(.2, L / 450); for (let i = 1; i < P.length; i++) if (P[i][2] || i === P.length - 1) { const G = P.slice(from, i + 1), q = runLenOf(G) > step ? S.resample(G, step).map(p => [p[0], p[1]]) : [G[0], G[G.length - 1]].map(p => [p[0], p[1]]); if (P[from][2]) q[0][2] = 1; if (P[i][2]) q[q.length - 1][2] = 1; if (Q.length) Q.pop(); Q.push(...q); from = i; } if (closed) Q.pop(); /* 第三個數字 1 是轉角，分段取樣才不會把尖角磨圓 */ const n = Q.length, ds = L / n, R = pass ? Math.max(.45, reach / (pass + 1)) : reach, m = Math.round((R + H[4]) / E), c0 = Math.round(R / E), at = i => closed ? Q[(i + n) % n] : Q[lim(i, 0, n - 1)], w = Math.max(1, Math.round(.45 / ds)); if (n < 5) return null;
    const toCorner = (i, d) => { for (let k = 1; k <= w; k++) { const j = closed ? (i + d * k + n) % n : lim(i + d * k, 0, n - 1); if (Q[j][2]) return Q[j]; } return at(i + d * w); }, NV = Q.map((q, i) => { const a = q[2] ? at(i - w) : toCorner(i, -1), b = q[2] ? at(i + w) : toCorner(i, 1), l = near(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const cand = Q.map((q, i) => { // 這一點兩側可能的線：中心位置 c、寬度 w、明顯程度、顏色
      const D = [], u = NV[i], out = []; for (let k = -m; k <= m; k++) D.push(look([q[0] + u[0] * k * E, q[1] + u[1] * k * E])); const bar = []; for (let k = -c0; k <= c0; k++) { let b = 0, bh = 0; const o = D[k + m]; if (o) for (const h of H) { const j = Math.round(h / E), x = D[k + m - j], y = D[k + m + j]; if (!x || !y) continue; const d = Math.min(gapOf(o, x), gapOf(o, y)); if (d > b * 1.08) { b = d; bh = j; } } bar.push([b, bh]); }
      for (let k = 0; k < bar.length; k++) { const [b, j] = bar[k]; if (b < 14 || k && bar[k - 1][0] > b || k < bar.length - 1 && bar[k + 1][0] >= b) continue; const z = k - c0 + m, edge = s => { const half = gapOf(D[z], D[z + s * j]) / 2; let was = 0; for (let t = 1; t <= j; t++) { const v = D[z + s * t], d = v ? gapOf(D[z], v) : 99; if (d >= half) return (t - (d - half) / (d - was || 1)) * E; was = d; } return j * E; }, r = edge(1), l = edge(-1), c = (k - c0) * E + (r - l) / 2; if (Math.abs(c) <= R && !out.some(o => Math.abs(o.c - c) < .15)) out.push({ c, w: l + r, b, lab: D[z] }); }
      return out;
    });
    const near1 = cand.map(C => C.reduce((a, c) => !a || c.b * (1 - .6 * Math.abs(c.c) / R) > a.b * (1 - .6 * Math.abs(a.c) / R) ? c : a, null)).filter(Boolean); if (near1.length < n * .55) return good;
    if (!tone) { const V = near1.filter((_, i) => i % Math.ceil(near1.length / 80) === 0); let top = -1; for (const a of V) { const k = V.reduce((s, b) => s + (gapOf(a.lab, b.lab) < 16), 0); if (k > top) { top = k; tone = a.lab; } } } // 這條線的顏色，避免中途跳到旁邊別色的線
    const same = near1.filter(c => gapOf(c.lab, tone) < 30); if (same.length < n * .4) return good; wide = mid(same.map(c => c.w));
    let prev = null; const cost = c => (c.c / R) ** 2 + gapOf(c.lab, tone) / 25 + Math.abs(c.w - wide) / wide * .5; // 整條一起挑，前後位置要連貫
    const tips = Q.flatMap((q, i) => q[2] ? [i] : []), byTip = i => tips.some(j => { const d = Math.abs(i - j); return (closed ? Math.min(d, n - d) : d) * ds < wide * .6 + .2; }); // 尖角旁邊斜著量不準，位置改由兩邊的線段決定
    for (let i = 0; i < n; i++) { const C = byTip(i) ? [] : cand[i].filter(c => c.w < wide * 1.6 + .2 && gapOf(c.lab, tone) < 45); cand[i] = C; if (!C.length) continue; for (const c of C) { c.t = cost(c); c.from = null; if (prev) { let b = Infinity; for (const a of prev.C) { const v = a.t + 3 * ((c.c - a.c) / (ds * (i - prev.i))) ** 2; if (v < b) { b = v; c.from = a; } } c.t += b; } c.i = i; } prev = { C, i }; }
    if (!prev) return good; const pick = Array(n).fill(null); let c = prev.C.reduce((a, b) => a.t < b.t ? a : b), got = 0; while (c) { pick[c.i] = c; got++; c = c.from; } if (got < n * .5) return good;
    let run = 0, hole = 0; for (let i = 0; i < n; i++) { run = pick[i] ? 0 : run + ds; hole = Math.max(hole, run); } if (hole > Math.max(4, wide * 4)) return good; // 有一大段根本沒有線
    const V = settle(NV, pick, ds, closed, pin, 1e-3);
    P = Q.map((q, i) => q[2] ? [q[0] + V[i][0], q[1] + V[i][1], 1] : [q[0] + V[i][0], q[1] + V[i][1]]); if (tips.length) P = sharpen(P, tips, closed, ds, wide, look, tone); if (closed) P.push(P[0].slice()); good = P;
  }
  return closed || ends === 'none' ? good : hugEnds(good, reach, look, tone, wide, pin || ends === 'tail');
}
/** 尖角取兩側線段延長後的交點，並去掉角落旁邊畫歪的小段 */
function sharpen(P, tips, closed, ds, wide, look, tone, fit) {
  const inked = p => { const c = look(p); return c && hyp(c[0] - tone[0], c[1] - tone[1], c[2] - tone[2]) < 38 ? 1 : 0; }, rate = fit || (L => { const Q = S.resample(L, .15), h = wide * .3; return Q.reduce((s, p) => s + inked(p) * 2 + (inked([p[0] + h, p[1]]) + inked([p[0] - h, p[1]]) + inked([p[0], p[1] + h]) + inked([p[0], p[1] - h])) / 2, 0) / Q.length / 4; }); // 這一小段落在線裡、而且置中的程度
  const n = P.length, drop = new Set(), a = Math.max(1, Math.round((wide * .6 + .2) / ds)), len = Math.max(3, Math.round(1.6 / ds)), side = (i, d) => { const G = []; for (let k = a + 1; k <= a + len; k++) { const j = closed ? (i + d * k + n * 2) % n : i + d * k; if (!P[j] || P[j][2]) break; G.push(P[j]); } if (G.length < 3) return null; const m = [0, 1].map(k => G.reduce((s, p) => s + p[k], 0) / G.length), u = [G[0][0] - G[G.length - 1][0], G[0][1] - G[G.length - 1][1]], l = hyp(...u); return l < .2 ? null : { m, u: [u[0] / l, u[1] / l] }; };
  for (const i of tips) { P[i] = [P[i][0], P[i][1]]; const A = side(i, -1), B = side(i, 1); if (!A || !B) continue; const z = A.u[0] * B.u[1] - A.u[1] * B.u[0]; if (Math.abs(z) < .4) continue; const t = ((B.m[0] - A.m[0]) * B.u[1] - (B.m[1] - A.m[1]) * B.u[0]) / z, c = [A.m[0] + A.u[0] * t, A.m[1] + A.u[1] * t]; if (t < 0 || near(c, P[i]) > wide + 1) continue; const old = []; for (let k = -a - 1; k <= a + 1; k++) { const q = P[closed ? (i + k + n) % n : i + k]; if (q) old.push([q[0], q[1]]); } const now = [old[0], c, old[old.length - 1]], up = rate(now) - rate(old); if (up < .12 && (up < 0 || runLenOf(now) < runLenOf(old) - .3)) continue; /* 沒有更貼合就不要硬做成尖角 */ P[i] = [c[0], c[1], 1]; for (let k = 1; k <= a; k++) for (const d of [-1, 1]) { const j = closed ? (i + d * k + n) % n : i + d * k; if (j > 0 && j < n - 1 && !P[j][2]) drop.add(j); } }
  return P.filter((_, i) => !drop.has(i));
}
/** 頭尾：差一點就補到線的盡頭，畫過頭就收回來。線還很長或接到別條線，表示是故意停在這裡，不動 */
function hugEnds(P, reach, look, tone, wide, pin) {
  const gapOf = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]), far = Math.min(1.6, Math.max(reach, wide * .8)), one = P => {
    const z = P[P.length - 1]; let k = P.length - 1; while (k > 0 && near(P[k], z) < Math.max(.8, wide)) k--; const l = near(P[k], z) || 1, u = [(z[0] - P[k][0]) / l, (z[1] - P[k][1]) / l], inkAt = p => { const c = look(p); if (!c) return false; const a = look([p[0] - u[1] * (wide * .5 + .7), p[1] + u[0] * (wide * .5 + .7)]), b = look([p[0] + u[1] * (wide * .5 + .7), p[1] - u[0] * (wide * .5 + .7)]), bg = [a, b].filter(Boolean).sort((x, y) => gapOf(y, tone) - gapOf(x, tone)); if (!bg.length) return false; if (bg.length > 1 && gapOf(bg[1], tone) < gapOf(bg[0], tone) * .4) return null; /* 旁邊也是同色：碰到別條線了 */ return gapOf(c, tone) < gapOf(c, bg[0]); };
    if (inkAt(z)) { for (let s = .1; s <= far; s += .1) { const v = inkAt([z[0] + u[0] * s, z[1] + u[1] * s]); if (v === null) return P; if (!v) return s > .15 ? [...P, [z[0] + u[0] * (s - .1), z[1] + u[1] * (s - .1)]] : P; } return P; }
    let j = P.length - 1, s = 0; const over = Math.min(2.4, far * 1.7, runLenOf(P) * .35); while (j > 2 && s < over && !inkAt(P[j])) { s += near(P[j], P[j - 1]); j--; } return s < over && j > 2 && inkAt(P[j]) ? P.slice(0, j + 1) : P;
  }; P = one(P); if (!pin) P = one(P.slice().reverse()).reverse(); return P;
}
/** 色塊貼齊：圈起來的範圍以哪個顏色為主，就把輪廓移到那個顏色的邊緣。外面緊接著一條輪廓線時，移到線的正中央，
    色塊壓在線底下才不會露縫。沒有明顯邊緣的地方（例如藏在別的色塊下面）照原本畫的。P 為封閉輪廓，頭尾同一點。
    part：只移動其中一段（修線），P 從那一段開始，段尾的第三個數字是 2；只回傳那一段。緞面柱重畫柱頭或柱尾時 part.head、part.tail 為真，
    柱頭那條短邊跟著動，另一側的兩個角標 3 */
function hugEdge(P, reach, look, part) {
  const E = .1, gapOf = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]), ring = [{ pts: P }], b = S.bbox(ring), I = [], stop = P => P.findIndex((p, i) => i && p[2] === 2), done = () => good && part ? good.slice(0, stop(good) + 1).map((p, i, A) => p[2] === 1 && i && i < A.length - 1 ? p : [p[0], p[1]]) : good; let good = null, f = b; if (part) { const q = S.bbox([{ pts: P.slice(0, stop(P) + 1) }]); f = { x0: q.x0 - 3, y0: q.y0 - 3, w: q.w + 6, h: q.h + 6 }; } /* 只看重畫那一段附近是什麼顏色 */ for (let i = 0; i < 28; i++) for (let j = 0; j < 28; j++) { const x = f.x0 + (i + .5) / 28 * f.w, y = f.y0 + (j + .5) / 28 * f.h; if (S.inside(ring, x, y, 'nonzero')) { const c = look([x, y]); if (c) I.push(c); } } if (I.length < 12) return null;
  let top = 0, tone = null; for (const a of I) { const k = I.reduce((s, q) => s + (gapOf(a, q) < 9), 0); if (k > top) { top = k; tone = a; } } if (top < I.length * .3) return null; { const G = I.filter(q => gapOf(tone, q) < 9); tone = [0, 1, 2].map(k => G.reduce((s, q) => s + q[k], 0) / G.length); }
  let lined = true; const T = 1.9, edges = (q, u, R) => { // 沿法線（朝外）找「裡面是主色、外面不是」的位置；c 為要移動的距離
    const m = Math.round((R + T + .8) / E), D = [], out = []; for (let k = -m; k <= m; k++) D.push(look([q[0] + u[0] * k * E, q[1] + u[1] * k * E])); const at = k => D[k + m], h = 4; let prev = 0, was = null;
    for (let k = -Math.round((R + T / 2) / E); k <= Math.round(R / E); k++) { const a = at(k - h), z = at(k + h); let g = a && z && gapOf(a, tone) < 16 && gapOf(z, tone) > gapOf(a, tone) + 7 ? gapOf(a, z) : 0; if (was !== null && prev > 0 && prev >= g && was) { out.push(was); was = null; } if (g > prev) was = { k, g, z, a }; if (!g) was = null; prev = g; } if (was) out.push(was);
    return out.map(o => { let c = o.k, bar = 0; for (let e = -h, w = 0; e <= h; e++) { const v = at(o.k + e), d = v ? gapOf(v, o.a) : 99; if (d >= o.g / 2) { c = o.k + e - (d - o.g / 2) / (d - w || 1); break; } w = d; }
      let ink = o.z, far = gapOf(ink, tone), p = o.k + h; for (let e = o.k + h; e <= o.k + h + 8; e++) { const v = at(e); if (v && gapOf(v, tone) > far) { far = gapOf(v, tone); ink = v; p = e; } } if (far > 25) for (let e = p + 1; e <= Math.min(m, c + T * 1.6 / E); e++) { const v = at(e); if (!v) break; if (gapOf(v, ink) > Math.max(12, gapOf(v, tone)) || gapOf(v, ink) > far * .55) { bar = (e - c) * E; break; } } // 外面這一條的另一側又變了顏色：是輪廓線
      return { c: c * E + (bar && lined ? bar / 2 : 0), c0: c * E, g: Math.min(60, Math.max(o.g, far)), bar, dark: far > 25 }; }).filter(o => Math.abs(o.c) <= R); };
  const area = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sign = area > 0 ? -1 : 1;
  for (let pass = 0; pass < 3; pass++) {
    const L = runLenOf(P), step = Math.max(.25, (part ? runLenOf(P.slice(0, stop(P) + 1)) : L) / 450, L / 1500); if (L < 3) return null; let Q = [], from = 0; for (let i = 1; i < P.length; i++) if (P[i][2] || i === P.length - 1) { const G = P.slice(from, i + 1), q = (runLenOf(G) > step ? S.resample(G, step) : [G[0], G[G.length - 1]]).map(p => [p[0], p[1]]); if (P[from][2]) q[0][2] = P[from][2]; if (P[i][2]) q[q.length - 1][2] = P[i][2]; if (Q.length) Q.pop(); Q.push(...q); from = i; } Q.pop(); const end = part ? stop(Q) : 0, c3 = part ? Q.flatMap((q, i) => q[2] === 3 ? [i] : []) : [], hold = part && Q.map((_, i) => !i ? !part.head : i < end ? false : i === end ? !part.tail : !(part.tail && i < c3[0] || part.head && i > c3[1]));
    const n = Q.length, ds = L / n, R = pass ? Math.max(.5, reach / (pass + 1)) : reach, w = Math.max(1, Math.round(.5 / ds)), at = i => Q[(i + n) % n]; if (n < 8) return null; const NV = Q.map((q, i) => { const a = at(i - w), z = at(i + w), l = near(a, z) || 1; return [-(z[1] - a[1]) / l * sign, (z[0] - a[0]) / l * sign]; });
    const tips = Q.flatMap((q, i) => q[2] === 1 && !(part && i > end) ? [i] : []), byTip = i => tips.some(j => { const d = Math.abs(i - j); return Math.min(d, n - d) * ds < .6; }), cand = Q.map((q, i) => byTip(i) ? [] : edges(q, NV[i], R)); if (!pass) { const G = cand.map(C => C.reduce((a, c) => !a || Math.abs(c.c0) < Math.abs(a.c0) ? c : a, null)).filter(c => c && c.dark); const B = G.filter(c => c.bar).map(c => c.bar).sort((a, z) => a - z); lined = B.length >= G.length * .75 && Math.min(b.w, b.h) > 4 * (B[B.length >> 1] || 0); if (!lined) for (const C of cand) for (const c of C) c.c = c.c0; } /* 輪廓線一路都是窄的；眼睛裡的亮點只有靠邊那側窄，不算 */ if (part) for (let i = 0; i < n; i++) if (hold[i] || i > end) cand[i] = []; let last = null, got = 0; const pick = Array(n).fill(null);
    for (let i = 0; i < n; i++) { if (!cand[i].length) continue; for (const c of cand[i]) { c.i = i; c.t = (c.c / R) ** 2 + 6 / c.g; c.from = null; if (last) { let m = Infinity; const d = ds * (i - last.i); for (const a of last.C) { const v = a.t + Math.min(6, 2 * ((c.c - a.c) / d) ** 2); if (v < m) { m = v; c.from = a; } } c.t += m; } } last = { C: cand[i], i }; }
    if (!last) return done(); let c = last.C.reduce((a, z) => a.t < z.t ? a : z); while (c) { pick[c.i] = c; got++; c = c.from; } if (got < (part ? end : n) * .3) return done();
    for (let i = 0; i < n; i++) if (pick[i]) { let k = 0; for (let d = -3; d <= 3; d++) if (pick[(i + d + n) % n]) k++; if (k < 3) pick[i] = null; } // 零星一兩點不可信
    const V = settle(NV, pick, ds, true, false, .03, hold); P = Q.map((q, i) => [q[0] + V[i][0], q[1] + V[i][1], ...(q[2] ? [q[2]] : [])]);
    if (tips.length) P = sharpen(P, tips, true, ds, .8, look, tone, L => { const G = S.resample(L, .2); let s = 0; G.forEach((p, i) => { const a = G[Math.max(0, i - 1)], z = G[Math.min(G.length - 1, i + 1)], l = near(a, z) || 1, e = edges(p, [-(z[1] - a[1]) / l * sign, (z[0] - a[0]) / l * sign], .8); s += e.length ? 1 - Math.min(...e.map(o => Math.abs(o.c))) / .8 : 0; }); return s / G.length; }); P.push(P[0].slice()); good = P;
  }
  return done();
}
let hug = true;
const labAt = p => { const c = refAt(p); return c && Photo.lab(...c.map(Math.round)); };
/** 判斷某一點是不是已經在描好的線上 */
function onLine() { const L = objs.filter(o => o.kind === 'line' && !isOff(o)).flatMap(o => o.rings.map(r => ({ P: r.closed ? [...r.pts, r.pts[0]] : r.pts, w: Math.max(.3, o.width * .35), b: S.bbox([r]) }))); return p => L.some(({ P, w, b }) => p[0] > b.x0 - w && p[0] < b.x1 + w && p[1] > b.y0 - w && p[1] < b.y1 + w && P.some((q, i) => i && segDist(p, P[i - 1], q)[0] < w)); }
/** 節點 → 密集的點，轉角的第三個數字是 1；封閉時頭尾同一點，第一個節點若是轉角要排在最前面 */
function marked(N, closed) { const C = curvePts(N, closed), D = C.map((p, i) => i && C.seg[i] !== C.seg[i - 1] && !N[C.seg[i]][2] ? [p[0], p[1], 1] : [p[0], p[1]]); if (closed) { if (!N[0][2]) D[0][2] = 1; D.push(D[0].slice()); } return D; }
const snapReach = () => lim(16 / zoom, .7, 2.2);
/** 徒手線整理好之後，貼到底圖的線上；沒有線可貼就維持原樣 */
function hugNodes(N, closed, pin, area) {
  if (!hug || !ref || !ref.show) return N; const k = closed ? N.findIndex(p => !p[2]) : -1; if (k > 0) N = [...N.slice(k), ...N.slice(0, k)]; const D = marked(N, closed);
  const reach = snapReach(), small = !closed && !pin && runLenOf(D) < SHORT, Q = area ? hugEdge(D, reach, labAt) : small ? blobLine(D, Math.max(1, reach), labAt) || fitShort(D, Math.max(.9, Math.min(reach, 1.3)), labAt, onLine()) : hugLine(D, closed, reach, labAt, pin); if (!Q) return N; const px = Math.max(zoom, 8), lv = Math.min(smooth, 3); if (closed && k < 0) return fitStroke(Q, px, lv, true);
  const out = []; let from = 0; for (let i = 1; i < Q.length; i++) if (Q[i][2] || i === Q.length - 1) { const M = fitStroke(Q.slice(from, i + 1), px, lv, false); if (out.length) out.pop(); out.push(...M); from = i; } if (closed) out.pop(); return out; // 轉角之間各自整理，尖角才留得住
}
/** 底圖上這條線的開頭是不是圓的：從線的盡頭往內量，圓頭一開始比較窄。盡頭接到別條線時算平頭 */
function roundEnd(Q, w, color) {
  const tone = hexLab(color), z = Q[0]; let k = 1; while (k < Q.length - 1 && near(Q[k], z) < Math.max(.8, w * .8)) k++; const l = near(Q[k], z) || 1, u = [(z[0] - Q[k][0]) / l, (z[1] - Q[k][1]) / l], at = (s, h) => labAt([z[0] + u[0] * s - u[1] * h, z[1] + u[1] * s + u[0] * h]), ink = (s, h) => { const c = at(s, h), a = at(s, -w * .5 - .8), b = at(s, w * .5 + .8); if (!c || !a || !b) return false; const d = apart(c, tone); return d < Math.max(apart(c, a), apart(c, b)); };
  let end = -w * .5; if (!ink(end, 0)) return false; while (ink(end + .05, 0)) { end += .05; if (end > Math.max(1, w * .7)) return false; } let sum = 0, n = 0; for (let d = .06 * w; d < .36 * w; d += .06 * w) { let h = 0; for (const s of [-1, 1]) { let t = 0; while (t < w * .8 && ink(end - d, s * (t + .05))) t += .05; h += t; } sum += h; n++; } return sum / n < w * .86;
}
/* ---------- 短撇、小點 ---------- */
/** 短線附近的底圖，每格 0.1 mm，F 為像不像線的顏色（0～1）；附近沒有明顯的筆觸時回傳 null */
function inkMap(P, reach, look) {
  const Q = S.resample(P, .15), b = S.bbox([{ pts: P }]), pad = Math.max(2.2, reach + 1.2), E = .1, W = Math.ceil((b.w + pad * 2) / E), H = Math.ceil((b.h + pad * 2) / E), x0 = b.x0 - pad, y0 = b.y0 - pad, D = [], gapOf = (a, c) => hyp(a[0] - c[0], a[1] - c[1], a[2] - c[2]); if (W * H > 20000) return null;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) D.push(look([x0 + (i + .5) * E, y0 + (j + .5) * E])); const ok = D.filter(Boolean); if (ok.length < D.length * .6) return null; const bg = [0, 1, 2].map(k => ok.map(c => c[k]).sort((a, c) => a - c)[ok.length >> 1]);
  const dst = new Float32Array(W * H).fill(9); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = [x0 + (i + .5) * E, y0 + (j + .5) * E]; let m = 9; for (const q of Q) m = Math.min(m, near(p, q)); dst[j * W + i] = m; }
  let tone = null, top = 0; D.forEach((c, i) => { if (!c || dst[i] > reach) return; const v = gapOf(c, bg) * (1 - .5 * dst[i] / reach); if (v > top) { top = v; tone = c; } }); if (!tone || gapOf(tone, bg) < 20) return null;
  const v = tone.map((x, k) => x - bg[k]), n2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, F = D.map(c => c ? lim(((c[0] - bg[0]) * v[0] + (c[1] - bg[1]) * v[1] + (c[2] - bg[2]) * v[2]) / n2, 0, 1) : 0); return { F, W, H, x0, y0, E };
}
/** 短線先看底圖上那一小撮顏色的整個形狀，直接取它的中軸。和別的線相連或形狀不像一撇時回傳 null */
function blobLine(P, reach, look) {
  const M = inkMap(P, reach, look); if (!M) return null; const { F, W, H, x0, y0, E } = M, L = runLenOf(P), Q = S.resample(P, .15), seen = new Uint8Array(W * H); let best = null;
  for (let i = 0; i < F.length; i++) { if (F[i] < .5 || seen[i]) continue; const G = [], st = [i]; let edge = false; seen[i] = 1; while (st.length) { const k = st.pop(), x = k % W, y = (k / W) | 0; G.push(k); if (!x || !y || x === W - 1 || y === H - 1) { edge = true; continue; } for (const t of [k - 1, k + 1, k - W, k + W]) if (!seen[t] && F[t] >= .5) { seen[t] = 1; st.push(t); } } if (G.length < 12) continue;
    const pts = G.map(k => [x0 + (k % W + .5) * E, y0 + (((k / W) | 0) + .5) * E]), d = Q.reduce((s, q) => { let m = 9; for (let k = 0; k < pts.length; k += 2) m = Math.min(m, near(q, pts[k])); return s + m; }, 0) / Q.length; if (!best || d < best.d) best = { d, pts, edge }; }
  if (!best || best.edge || best.d > reach) return null; const T = best.pts, m = [0, 1].map(k => T.reduce((s, p) => s + p[k], 0) / T.length); let xx = 0, xy = 0, yy = 0; for (const p of T) { const a = p[0] - m[0], c = p[1] - m[1]; xx += a * a; xy += a * c; yy += c * c; } const mean = (xx + yy) / 2, dif = hyp((xx - yy) / 2, xy), fat = Math.sqrt(Math.max(1e-6, mean - dif) / (mean + dif)), z = P[P.length - 1], dir = [z[0] - P[0][0], z[1] - P[0][1]]; let th = Math.atan2(2 * xy, xx - yy) / 2; if (fat > .8) th = Math.atan2(dir[1], dir[0]);
  let u = [Math.cos(th), Math.sin(th)]; const same = (u[0] * dir[0] + u[1] * dir[1]) / (hyp(...dir) || 1); if (Math.abs(same) < .55 && fat < .6) return null; if (same < 0) u = [-u[0], -u[1]]; const R = T.map(p => [(p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1], -(p[0] - m[0]) * u[1] + (p[1] - m[1]) * u[0]]), lo = Math.min(...R.map(r => r[0])), hi = Math.max(...R.map(r => r[0])), len = hi - lo; if (len < .5 || len > L * 2 + 1.2 || len < L * .45 || T.length * E * E / len > len * 1.3) return null;
  const bins = Math.max(3, Math.min(14, Math.round(len / .3))), C = Array.from({ length: bins }, () => [0, 0, 9, -9]); for (const [a, c] of R) { const k = Math.min(bins - 1, Math.floor((a - lo) / len * bins)), e = C[k]; e[0]++; e[1] += c; e[2] = Math.min(e[2], c); e[3] = Math.max(e[3], c); } if (C.some(e => !e[0] || (e[3] - e[2] + E) * len / bins / E / E > e[0] * 1.6)) return null; // 同一截裡有兩段，表示彎得太多或分岔
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0; C.forEach((e, k) => { const a = (k + .5) / bins * 2 - 1, y = e[1] / e[0], w = e[0]; s0 += w; s1 += w * a; s2 += w * a * a; s3 += w * a ** 3; s4 += w * a ** 4; t0 += w * y; t1 += w * a * y; t2 += w * a * a * y; }); // 二次曲線當中軸
  const det = (a, b, c, d, e, f, g, h, i) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), q = det(s0, s1, s2, s1, s2, s3, s2, s3, s4); if (Math.abs(q) < 1e-9) return null; const c0 = det(t0, s1, s2, t1, s2, s3, t2, s3, s4) / q, c1 = det(s0, t0, s2, s1, t1, s3, s2, t2, s4) / q, c2 = det(s0, s1, t0, s1, s2, t1, s2, s3, t2) / q, bow = len > 1.6 ? c2 : 0, off = len > 1.6 ? c0 : c0 + c2 / 3;
  const bad = Math.sqrt(C.reduce((s, e, k) => { const a = (k + .5) / bins * 2 - 1; return s + e[0] * (e[1] / e[0] - off - c1 * a - bow * a * a) ** 2; }, 0) / s0); if (bad > .18 || Math.abs(bow) > len * .35) return null;
  const O = Array.from({ length: 13 }, (_, k) => { const a = k / 6 - 1, x = lo + (a + 1) / 2 * len, y = off + c1 * a + bow * a * a; return [m[0] + u[0] * x - u[1] * y, m[1] + u[1] * x + u[0] * y]; });
  const far = Math.max(...O.map(p => Math.min(...Q.map(q => near(p, q))))), v0 = [O[12][0] - O[0][0], O[12][1] - O[0][1]], turn = (v0[0] * dir[0] + v0[1] * dir[1]) / (hyp(...v0) * hyp(...dir) || 1); return far > reach + .7 || turn < .72 && fat < .6 ? null : O; // 形狀和筆畫差太多，就不是你要描的那一撇
}
/** 短線和別的線相連時：保留筆畫的形狀，在附近移動、轉動，找最深入線條內部的位置，再把露在外面的頭尾對齊到線的盡頭。
    離筆畫越遠、壓到已經描過的線，分數越低；taken(p)：已經描過 */
function fitShort(P, reach, look, taken) {
  const M = inkMap(P, reach, look); if (!M) return null; const { F, W, H, x0, y0, E } = M, D = Float32Array.from(F, v => v >= .5 ? 9 : 0), U = Float32Array.from(F, v => v < .5 ? 9 : 0);
  for (const G of [D, U]) for (const back of [0, 1]) for (let q = 0; q < W * H; q++) { const i = back ? W * H - 1 - q : q, x = i % W, y = (i / W) | 0, d = back ? 1 : -1; for (const [a, b, c] of [[d, 0, .1], [0, d, .1], [d, d, .1414], [-d, d, .1414]]) if (x + a >= 0 && x + a < W && y + b >= 0 && y + b < H) G[i] = Math.min(G[i], G[i + a + b * W] + c); }
  const at = (G, p) => { const i = Math.floor((p[0] - x0) / E), j = Math.floor((p[1] - y0) / E); return i < 0 || j < 0 || i >= W || j >= H ? 0 : G[j * W + i]; }, deep = p => { const d = at(D, p); return d ? 1 - Math.exp(-d / .3) : -Math.min(1, at(U, p) / .4 + .1); }, Q = S.resample(P, Math.max(.15, runLenOf(P) / 14)), n = Q.length, c = [0, 1].map(k => Q.reduce((s, p) => s + p[k], 0) / n), L = runLenOf(P), move = (p, t, dx, dy) => { const a = Math.cos(t), b = Math.sin(t), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * a - y * b + dx, c[1] + x * b + y * a + dy]; };
  const rate = (t, dx, dy) => { let v = 0, m = 0; for (const q of Q) { const p = move(q, t, dx, dy); v += deep(p) - (taken(p) ? .35 : 0); m += near(p, q) ** 2; } return (v - .35 * m / reach ** 2) / n; }; let best = [rate(0, 0, 0), 0, 0, 0]; const raw = best[0];
  for (let t = -.6; t <= .61; t += .15) for (let dx = -reach; dx <= reach + .01; dx += .15) for (let dy = -reach; dy <= reach + .01; dy += .15) { if (hyp(dx, dy) > reach) continue; const v = rate(t, dx, dy); if (v > best[0]) best = [v, t, dx, dy]; }
  if (best[0] < .15 || raw > best[0] - .01) return null; let R = Q.map(p => move(p, best[1], best[2], best[3])); // 完全沒有落在線裡就不動
  const tip = R => { const z = R[R.length - 1], a = R[Math.max(0, R.length - 4)], l = near(a, z) || 1, u = [(z[0] - a[0]) / l, (z[1] - a[1]) / l]; if (at(D, z)) { for (let s = .1; s <= .9; s += .1) { const p = [z[0] + u[0] * s, z[1] + u[1] * s]; if (!at(D, p)) return s > .15 ? [...R, [z[0] + u[0] * (s - .1), z[1] + u[1] * (s - .1)]] : R; if (at(D, p) > at(D, z) + .12) return R; /* 越往外越粗：那邊是大線，不是尖端 */ } return R; } let k = R.length - 1; while (k > 1 && !at(D, R[k]) && near(R[k], z) < L * .4) k--; return R.slice(0, k + 1); };
  R = tip(tip(R).reverse()).reverse(); return runLenOf(R) < Math.min(.6, L * .4) ? null : R;
}
const SHORT = 5; // mm，比這短的線當成短撇處理
/* ---------- 緞面柱照底圖：沿粗線描一筆 ---------- */
/** 沿著筆畫 P 量底圖那條粗線左右兩邊的邊緣，回傳中線 P、每一點的寬 W、頭尾形狀 ends；邊緣不清楚時回傳 null。
    先看筆畫底下是什麼顏色，再從每一點往兩側找到顏色改變的地方；和別條線相接處的寬度由前後內插 */
function broadLine(P0, closed, reach, look) {
  const E = .1, MAX = 14, gapOf = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid = L => L.slice().sort((a, b) => a - b)[L.length >> 1], L0 = runLenOf(P0); if (L0 < 1) return null;
  const under = S.resample(P0, Math.max(.25, L0 / 200)).map(look).filter(Boolean), tones = []; let rest = under; while (rest.length > under.length * .2 && tones.length < 3) { let top = 0, t = null; for (const a of rest) { const k = rest.reduce((s, q) => s + (gapOf(a, q) < 12), 0); if (k > top) { top = k; t = a; } } tones.push(t); rest = rest.filter(q => gapOf(q, t) >= 18); }
  const even = P => { const L = runLenOf(P), step = Math.max(.2, L / 450); let Q = [], from = 0; for (let i = 1; i < P.length; i++) if (P[i][2] || i === P.length - 1) { const G = P.slice(from, i + 1), q = (runLenOf(G) > step ? S.resample(G, step) : [G[0], G[G.length - 1]]).map(p => [p[0], p[1]]); if (P[from][2]) q[0][2] = 1; if (P[i][2]) q[q.length - 1][2] = 1; if (Q.length) Q.pop(); Q.push(...q); from = i; } if (closed) Q.pop(); return Q; };
  for (const tone of tones) {
    let thr = 16; const inked = p => { const c = look(p); return c ? gapOf(c, tone) : 99; };
    const span = (q, u, R) => { // 法線上最靠近筆畫的那一段顏色：左右邊界
      const at = k => inked([q[0] + u[0] * k * E, q[1] + u[1] * k * E]); let k0 = null; for (let k = 0; k <= R / E && k0 === null; k++) for (const s of k ? [k, -k] : [0]) if (at(s) < thr) { k0 = s; break; } if (k0 === null) return null;
      const go = d => { let was = at(k0); for (let k = k0 + d; Math.abs(k - k0) * E < MAX; k += d) { const v = at(k); if (v >= thr) return (k - d + d * (thr - was) / (v - was || 1)) * E; was = v; } return null; }, a = go(-1), b = go(1); if (a === null || b === null || b - a > MAX || b - a < .25) return null; return { c: (a + b) / 2, w: b - a, a, b };
    };
    const normals = (Q, w) => { const n = Q.length, ds = runLenOf(Q) / n || 1, k = Math.max(1, Math.round(w / ds)), at = i => closed ? Q[(i + n * 9) % n] : Q[lim(i, 0, n - 1)], toC = (i, d) => { for (let j = 1; j <= k; j++) { const q = at(i + d * j); if (q[2]) return q; } return at(i + d * k); }; return Q.map((q, i) => { const a = q[2] ? at(i - k) : toC(i, -1), b = q[2] ? at(i + k) : toC(i, 1), l = near(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }); };
    /** 量每一點；忽然變寬的地方是和別條線相接，不採用 */
    const measure = (Q, R, wide) => { const n = Q.length, ds = runLenOf(Q) / n, NV = normals(Q, lim((wide || 1) * .35, .45, 1.2)), M = Q.map((q, i) => span(q, NV[i], R)), G = M.filter(Boolean); if (G.length < n * .5) return null; const w = mid(G.map(m => m.w)), tips = Q.flatMap((q, i) => q[2] ? [i] : []), k = Math.max(3, Math.round(lim(w * 1.2, 1, 6) / ds));
      const pick = M.map((m, i) => { if (!m || tips.some(j => { const d = Math.abs(i - j); return (closed ? Math.min(d, n - d) : d) * ds < w * .6 + .2; })) return null; const V = []; for (let j = -k; j <= k; j++) { const z = closed ? M[(i + j + n * 9) % n] : M[i + j]; if (z) V.push(z.w); } V.sort((a, b) => a - b); return m.w > V[Math.floor(V.length * .4)] * 1.3 + .3 ? null : m; }); return { n, ds, NV, M, pick, w, tips }; };
    let Q = even(P0), m = null, ok = true; { const m0 = measure(Q, reach, 0); if (!m0) continue; const far = m0.M.flatMap((s, i) => s ? [s.a - .4, s.b + .4].map(d => inked([Q[i][0] + m0.NV[i][0] * d, Q[i][1] + m0.NV[i][1] * d])).filter(v => v < 99) : []); if (!far.length || mid(far) < 18) continue; thr = lim(mid(far) / 2, 9, 45); }
    const corner = L => { if (L.length !== 3) return .5; const [a, c, b] = L, v = [c[0] - (a[0] + b[0]) / 2, c[1] - (a[1] + b[1]) / 2], l = hyp(...v) || 1; return inked([c[0] + v[0] / l * m.w * .4, c[1] + v[1] / l * m.w * .4]) < thr ? 1 : 0; }; // 轉角外側也有顏色，才是真的尖角
    for (let pass = 0; pass < 4 && ok; pass++) {
      m = measure(Q, pass ? Math.max(.5, reach / (pass + 1)) : reach, m && m.w); if (!m) { ok = false; break; }
      if (!closed) { let a = 0, z = m.n - 1; while (a < z && !m.M[a]) a++; while (z > a && !m.M[z]) z--; if ((z - a) * m.ds < 1) { ok = false; break; } if (a || z < m.n - 1) { Q = Q.slice(a, z + 1); m.NV = m.NV.slice(a, z + 1); m.pick = m.pick.slice(a, z + 1); m.tips = m.tips.map(i => i - a).filter(i => i > 0 && i < Q.length - 1); m.n = Q.length; } }
      let run = 0, hole = 0, got = 0; for (const p of m.pick) { run = p ? 0 : run + m.ds; if (p) got++; hole = Math.max(hole, run); } if (got < m.n * .4 || hole > Math.max(4, m.w * 3)) { ok = false; break; }
      const V = settle(m.NV, m.pick, m.ds, closed, false, 1e-3); Q = Q.map((q, i) => [q[0] + V[i][0], q[1] + V[i][1], ...(q[2] ? [1] : [])]); if (m.tips.length) Q = sharpen(Q, m.tips, closed, m.ds, m.w, look, tone, corner); if (closed) Q.push(Q[0].slice()); Q = even(Q); if (closed && Q.length < 8) ok = false;
    }
    if (!ok) continue;
    if (!closed) { const tail = Q => { // 頭尾補到顏色的盡頭；旁邊忽然變寬表示接到別條線，不再往前
        const z = Q[Q.length - 1]; let k = Q.length - 1; while (k > 0 && near(Q[k], z) < lim(m.w * .5, .6, 2)) k--; const l = near(Q[k], z) || 1, u = [(z[0] - Q[k][0]) / l, (z[1] - Q[k][1]) / l], v = [-u[1], u[0]], w0 = span(Q[Math.max(0, k)], v, .5), far = Math.max(reach, (w0 ? w0.w : m.w) * 1.2) + .4, add = []; for (let s = .1; s <= far; s += .1) { const p = [z[0] + u[0] * s, z[1] + u[1] * s]; if (inked(p) >= thr) return s > .15 ? [...Q, ...add] : Q; const x = span(p, v, .1); if (!x && inked([p[0] + v[0] * m.w, p[1] + v[1] * m.w]) < thr || x && w0 && x.w > w0.w * 1.7 + .4) return Q; add.push(p); } return Q;
      }; Q = tail(tail(Q).reverse()).reverse(); Q = even(Q); }
    m = measure(Q, .5, m.w); if (!m) continue; const n = m.n, W = m.pick.map(p => p ? p.w : null), ds = m.ds; if (W.every(v => v === null)) continue;
    { const I = W.flatMap((v, i) => v === null ? [] : [i]); for (let i = 0; i < n; i++) if (W[i] === null) { let a = I.filter(j => j < i).pop(), b = I.find(j => j > i); if (closed) { a = a ?? I[I.length - 1] - n; b = b ?? I[0] + n; } W[i] = a === undefined ? W[b] : b === undefined ? W[a] : m.pick[(a + n) % n].w + (m.pick[b % n].w - m.pick[(a + n) % n].w) * (i - a) / (b - a); } }
    const ends = ['', '']; if (!closed) for (const side of [0, 1]) { // 頭尾：圓的交給「圓頭」，尖的照寬度自己收窄，平的不動
      const at = i => side ? n - 1 - i : i; let k = 0; while (k < n - 1 && W[at(k)] > 1.7 * k * ds) k++; const wb = W[at(k)]; if (k * ds < .4) continue; const V = []; for (let j = 0; j < k; j++) { const t = j * ds / wb; if (t >= .05 && t <= .38) V.push(W[at(j)] / wb); } const v = V.length ? V.reduce((a, b) => a + b) / V.length : 1; if (v < .5 && k * ds < wb * .3) continue; if (v < .9) { ends[side] = 'r'; for (let j = 0; j < k; j++) W[at(j)] = wb; } else for (let j = 0; j < k && j * ds < .35; j++) W[at(j)] = W[at(Math.min(k, Math.ceil(.35 / ds)))];
    }
    let S1 = W; for (let t = Math.round((.35 / ds) ** 2 * 2) + 1; t > 0; t--) S1 = S1.map((v, i) => (S1[closed ? (i + n - 1) % n : Math.max(0, i - 1)] + 2 * v + S1[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]) / 4);
    return { P: Q, W: S1.map((v, i) => Math.max(v, closed ? .8 : lim(.4 + Math.min(i, n - 1 - i) * ds * .3, .4, .8))), ends, tone, NV: m.NV, wide: m.w };
  } return null;
}
/** 中線與寬度 → 緞面柱左右兩邊的節點。轉角取斜接，內側急彎處的點不往回走 */
function broadPair({ P, W, NV }, closed) {
  const n = P.length, ds = runLenOf(P) / n, X = [], Y = [], K = new Map(), way = (a, b) => { const l = near(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, at = i => closed ? (i + n) % n : lim(i, 0, n - 1), T = P.flatMap((p, i) => p[2] && (closed || i && i < n - 1) ? [i] : []), M = new Map(); // 轉角 → [斜接方向與長度, 旁邊要略過多長]
  for (const i of T) { const r = Math.max(2, Math.round(.8 / ds)), u = way(P[at(i - r)], P[i]), v = way(P[i], P[at(i + r)]), t = [u[0] + v[0], u[1] + v[1]], l = hyp(...t) || 1, turn = Math.acos(lim(u[0] * v[0] + u[1] * v[1], -1, 1)); M.set(i, [[-t[1] / l, t[0] / l], Math.min(1.6, 2 / l), W[i] / 2 * Math.tan(Math.min(turn, 2.2) / 2) + ds]); }
  for (let q = 0; q < n + (closed ? 1 : 0); q++) { const i = q % n, c = M.get(i), h = W[i] / 2; if (!c && T.some(j => { const d = Math.abs(i - j); return (closed ? Math.min(d, n - d) : d) * ds < M.get(j)[2]; }) && q && q < n - 1) continue; const u = c ? c[0] : NV[i], k = c ? h * c[1] : h; let a = [P[i][0] + u[0] * k, P[i][1] + u[1] * k], b = [P[i][0] - u[0] * k, P[i][1] - u[1] * k]; if (X.length && !c) { const f = [u[1], -u[0]], fold = (p, o) => (p[0] - o[0]) * f[0] + (p[1] - o[1]) * f[1] < 0; const x = X[X.length - 1], y = Y[Y.length - 1]; if (fold(a, x)) a = x.slice(); if (fold(b, y)) b = y.slice(); } if (c || !q || q === n - (closed ? 0 : 1)) K.set(X.length, [0, 0]); X.push(a); Y.push(b); }
  if (!K.has(X.length - 1)) K.set(X.length - 1, [0, 0]); return fitPair(X, Y, K, .08);
}
/** 粗線的顏色：取中線上離底色最遠的一半，細的地方暈開變淡才不會影響 */
function broadInk({ P, W, NV, wide }) {
  const bg = [], C = P.map(p => refAt(p)); P.forEach((p, i) => { for (const s of [1, -1]) { const h = s * (W[i] / 2 + .6), c = refAt([p[0] + NV[i][0] * h, p[1] + NV[i][1] * h]); if (c) bg.push(Photo.lab(...c.map(Math.round))); } }); const mid = (L, k) => L.map(c => c[k]).sort((a, b) => a - b)[L.length >> 1]; if (!bg.length) return null; const B = [0, 1, 2].map(k => mid(bg, k));
  const T = C.filter(Boolean).map(c => [apart(Photo.lab(...c.map(Math.round)), B), c]).sort((a, b) => b[0] - a[0]).map(e => e[1]); if (!T.length) return null; T.length = Math.ceil(T.length / 2); return { color: '#' + [0, 1, 2].map(k => Math.round(mid(T, k)).toString(16).padStart(2, '0')).join(''), bg: B, width: wide };
}
let colTrace = false;
const tracing = () => tool === 'column' && colTrace && !!ref && ref.show;
function traceColumn(d) {
  const F = pen.slice(d.n - 1), long = runLenOf(F) * zoom; if (long < 14) { pen.length = d.n; return draw(); } const shut = pen.length > 8 && near(F[0], F[F.length - 1]) * zoom < 14 && long > 40; dropPen(); mouse = null;
  let N = fitStroke(F, zoom, smooth, shut); const k = shut ? N.findIndex(p => !p[2]) : -1; if (k > 0) N = [...N.slice(k), ...N.slice(0, k)]; const B = broadLine(marked(N, shut), shut, snapReach(), labAt); if (!B) return tell('底圖這裡找不到邊緣清楚的粗線。請沿著線的中間描，或把「畫法」改成「一對一對」。');
  const taper = shut ? '' : colTaper || endsKey(...B.ends), o = { name: '緞面柱', kind: 'column', type: 'column', ...(taper && { taper }), rings: broadPair(B, shut).map(nodes => ({ closed: false, nodes, pts: [] })) }; o.rings.forEach(r => renode(o, r));
  const wide = Math.max(...B.W), n = add({ color: ink, ...o }); n.name += ' ' + objs.filter(q => q.name.startsWith('緞面柱')).length; if (B.wide < 2) n.pull = Math.min(n.pull, +(B.wide * .08).toFixed(2)); if (autoInk) { const c = broadInk(B); if (c) n.color = fadedInk(c, n) || sameInk(c.color, n); } notes = wide > 9 ? [`最寬處有 ${wide.toFixed(1)} mm，長針會自動分段。想要平整一點，可以改用色塊。`] : []; symCopy(n); placeAll(n); const say = notes; commit(); notes = say; drawStats();
}
/** 相近的線色合併時，由面積大的決定：後畫的大色塊不跟著小色塊偏色，改成小的跟大的。只動自動取色、之後沒改過顏色的物件 */
const fromRef = new Map(), roomOf = o => o.kind === 'fill' ? partsOf(o).reduce((s, g) => s + ringArea(g), 0) : o.rings.reduce((s, r) => s + runLenOf(r.pts), 0) * (o.width || 1);
function bigInk(o, c) { const was = o.color; if (was === c) return; const L = objs.filter(q => q !== o && q.color === was); if (!L.every(q => fromRef.get(q.id) === was && !isLocked(q)) || L.reduce((s, q) => s + roomOf(q), 0) * 2 > roomOf(o)) return; for (const q of [...L, o]) { q.color = c; fromRef.set(q.id, c); } }
/** 新畫好的物件照底圖取顏色，緞面線再取粗細 */
function likeRef(o) {
  if (!ref || !ref.show) return; const line = o.kind === 'line' && (autoInk || autoW) ? readLine(o.rings[0]) : null; if (autoInk) { const c = line ? line.color : refColor(o); if (c) { o.color = line && fadedInk(line, o) || sameInk(c, o); if (o.kind === 'fill') bigInk(o, c); fromRef.set(o.id, o.color); } }
  if (line && autoW && o.type === 'satinline') { o.width = lineW = line.width; if (line.taper) o.taper = line.taper; else delete o.taper; lineTaper = line.taper; if (o.width < 2) o.pull = Math.min(o.pull, +(o.width * .08).toFixed(2)); toolOpts(); }
}
/* ---------- 對稱：畫半邊，接成一整個 ---------- */
let halfOK = false;
/** 左右（上下）對稱時，筆畫頭尾都碰到對稱軸就接成一個封閉圖形；線條只有一頭碰到，就接成一條 */
function joinHalf(P, t) { if (!['h', 'v'].includes(sym.mode) || P.length < 2) return null; const c = symC(); return halfNodes(P, sym.mode === 'h' ? 0 : 1, c[sym.mode === 'h' ? 0 : 1], 16 / zoom, t === 'line'); }
function halfNodes(P, ax, at, reach, open) {
  const flip = p => { const q = p.slice(); q[ax] = 2 * at - q[ax]; for (const k of [3, 5]) if (q.length > 3) q[k + ax] = -q[k + ax]; return q; }, on = p => Math.abs(p[ax] - at) < reach; let N = fixArms(P, false); const a = on(N[0]), z = on(N[N.length - 1]); if (!a && !z || !open && !(a && z)) return null; if (!a) N = revNodes(N);
  const fix = (p, own, other) => { p[ax] = at; const l = hyp(p[own], p[own + 1]), al = own + 1 - ax; if (Math.abs(p[al]) < l * .4) { p[own + ax] = Math.sign(p[own + ax] || 1) * l; p[al] = 0; p[2] = 1; } else p[2] = 0; p[other + ax] = -p[own + ax]; p[other + 1 - ax] = p[own + 1 - ax]; }; // 垂直穿過軸線就接成平順，否則是尖角
  fix(N[0], 5, 3); if (a && z) { const e = N[N.length - 1]; if (N.length < 3 || near(N[0], e) < 1e-6) return null; fix(e, 3, 5); return { P: [...N, ...revNodes(N.slice(1, -1)).map(flip)], closed: true }; }
  return { P: [...revNodes(N.slice(1)).map(flip), ...N], closed: false };
}

/* ---------- 藏線：後面圖形的線不穿過前面 ---------- */
/** 一條線扣掉 cover 裡面的部分，回傳留下的幾段；沒有穿過、整條在裡面、或就是 cover 自己的外框時回傳 null */
function tuckRing(r, cover) {
  const P = S.resample(r.closed ? [...r.pts, r.pts[0]] : r.pts, .15), edge = p => { let d = Infinity; for (const c of cover) { const Q = c.pts; for (let i = 0; i < Q.length; i++) d = Math.min(d, segDist(p, Q[i], Q[(i + 1) % Q.length])[0]); } return d; }; if (P.length < 8) return null;
  const E = P.map(edge), deep = P.map((p, i) => E[i] > .3 && S.inside(cover, p[0], p[1], 'evenodd')), hidden = deep.filter(Boolean).length; if (hidden < 5 || P.length - hidden < 7 || E.filter(d => d < 1).length > P.length * .6) return null; let L = []; for (let i = 0; i < P.length; i++) { if (deep[i]) continue; const b = i; while (i < P.length && !deep[i]) i++; L.push([b, i - 1]); }
  let R = L.map(([b, e]) => ({ pts: P.slice(b, e + 1), head: b === 0, tail: e === P.length - 1 })); if (r.closed && R.length > 1 && R[0].head && R[R.length - 1].tail) { const z = R.pop(); R[0] = { pts: [...z.pts, ...R[0].pts.slice(1)] }; } else if (r.closed) R.forEach(q => { q.head = q.tail = false; });
  R = R.filter(q => (q.pts.length - 1) * .15 > .7); return R.map(q => ({ ...q, nodes: toNodes({ pts: q.pts.map(p => [p[0], p[1]]), closed: false }, .06) }));
}
/** 這條線是哪個色塊的外框（大半貼著它的邊）；沒有就回傳 null */
function ownerOf(o, fills) { const P = o.rings.flatMap(r => S.resample(r.closed ? [...r.pts, r.pts[0]] : r.pts, .8)); let best = null, most = .6; for (const q of fills) { let n = 0; for (const p of P) if (q.rings.some(r => r.pts.some((a, i) => segDist(p, a, r.pts[(i + 1) % r.pts.length])[0] < 1))) n++; if (n / P.length >= most) { most = n / P.length; best = q; } } return best; }
function tuckLines() {
  const top = selected().filter(o => ['fill', 'column'].includes(o.kind) && !isOff(o)); if (!top.length) return tell('請先選取前面的圖形（色塊或緞面柱），再按「藏線」。'); let n = 0, locked = 0; const fills = objs.filter(o => o.kind === 'fill' && !isOff(o)), only = selected().filter(o => o.kind === 'line');
  for (const o of top) { const cover = coverOf(o, 0); if (!cover.length) continue; for (const q of only.length ? only.filter(l => objs.includes(l)) : objs.slice()) { if (q.kind !== 'line' || isOff(q) || q.bgq || q.baste) continue; if (!only.length) { const w = ownerOf(q, fills); if (w && objs.indexOf(w) > objs.indexOf(o)) continue; } const keep = [], add = []; for (const r of q.rings) { const T = tuckRing(r, cover); if (!T) { keep.push(r); continue; } const [a, z] = S.ENDS[q.taper] || ['', '']; for (const p of T) { const t = endsKey(p.head ? a : '', p.tail ? z : ''), m = structuredClone({ ...q, rings: [] }), g = { closed: false, nodes: p.nodes, pts: [] }; delete m.taper; if (t) m.taper = t; renode(m, g); m.rings = [g]; m.start = null; add.push(m); } n++; }
    if (keep.length === q.rings.length) continue; if (isLocked(q)) { locked++; continue; } const out = [...(keep.length ? [{ ...q, rings: keep }] : []), ...add]; out.forEach((m, i) => { m.id = i ? uid++ : q.id; if (i) m.name = `${q.name}-${i + 1}`; }); objs.splice(objs.indexOf(q), 1, ...out); } }
  if (!n) return tell('沒有線穿過這個圖形。完全在裡面的線和它自己的外框會留著。'); if (locked && locked === n) return tell('穿過去的線已鎖定，請先解鎖。'); const live = new Set(objs.map(o => o.id)); more = new Set([...more].filter(i => live.has(i))); picked.clear(); notes = [`已藏好 ${n - locked} 條穿過去的線。剪錯了可以按「復原」。`]; const say = notes; commit(); notes = say; drawStats();
}
/** 對稱繪圖會一次多出幾個，每個都要放到對的圖層 */
const placeAll = n => { for (const o of n.gid ? objs.filter(q => q.gid === n.gid) : [n]) placeNew(o); };
/** 挖洞後，用同樣的形狀補一塊最後才車縫的色塊 */
function patchHole(h) { if (!holeFill) return; const n = add({ name: '補色', kind: 'fill', type: 'auto', color: '#ffffff', rings: [structuredClone(h)] }); if (autoInk) likeRef(n); placeNew(n, 'shine'); }

/* ---------- 修線：重畫一段輪廓 ---------- */
/** 用筆畫 P 換掉 N 的一段；reach 為起訖點可離輪廓多遠（mm）。回傳新的節點，對不上時回傳 null */
function patchNodes(nodes, closed, P, reach, px, level, blend) {
  let N = fixArms(nodes, closed); const spot = p => { const C = curvePts(N, closed), L = C.length; let b = { d: Infinity }; for (let j = 0; j < (closed ? L : L - 1); j++) { const [d, t] = segDist(p, C[j], C[(j + 1) % L]); if (d < b.d) b = { d, i: C.seg[j], j, t }; } return b; };
  const pin = p => { let k = 0; N.forEach((q, i) => { if (near(q, p) < near(N[k], p)) k = i; }); const b = spot(p); if (near(N[k], p) < b.d + 3 / px) return N[k]; const n = N.length; splitSeg(N, closed, b); return N.length > n ? N[b.i + 1] : N[k]; };
  let on = spot(P[0]).d < reach, off = spot(P[P.length - 1]).d < reach; if (!on && !off || closed && !(on && off)) return null; if (!on) { P = P.slice().reverse(); off = false; }
  const a = pin(P[0]); let z; if (off) z = pin(P[P.length - 1]); if (z === a) return null;
  const mean = (A, B) => A.reduce((s, p) => { let d = Infinity; for (let i = 1; i < B.length; i++) d = Math.min(d, segDist(p, B[i - 1], B[i])[0]); return s + d; }, 0) / A.length;
  if (closed) { const from = N.indexOf(a); N = [...N.slice(from), ...N.slice(0, from)]; const k = N.indexOf(z), C = curvePts(N, true), cutAt = C.seg.indexOf(k); if (mean(C.slice(cutAt), P) < mean(C.slice(0, cutAt + 1), P)) { P = P.slice().reverse(); N = [...N.slice(k), ...N.slice(0, k)]; } } // 換掉離筆畫比較近的那一段
  else if (z) { if (N.indexOf(a) > N.indexOf(z)) P = P.slice().reverse(); }
  else { const e = P[P.length - 1]; if (near(N[0], e) < near(N[N.length - 1], e)) return revNodes(patchTail(revNodes(N), N.length - 1 - N.indexOf(a), P, px, level, blend)); return patchTail(N, N.indexOf(a), P, px, level, blend); }
  const s = closed ? 0 : Math.min(N.indexOf(a), N.indexOf(z)), t = Math.max(N.indexOf(a), N.indexOf(z)), M = weld(P, N[s], N[t], px, level, blend), A = N[s], Z = N[t]; A[5] = M[0][5]; A[6] = M[0][6]; joinArm(A, 5); const e = M[M.length - 1]; Z[3] = e[3]; Z[4] = e[4]; joinArm(Z, 3); const out = [...N.slice(0, s + 1), ...M.slice(1, -1), ...N.slice(t)]; out.part = [s, s + M.length - 1]; return out;
}
/** 筆畫兩端拉到接點上，再整理成節點；blend：接點的落差在多長的距離內消化（mm），已經貼齊的筆畫要短，才不會又被拉開 */
function weld(P, a, z, px, level, blend = Infinity) { const L = runLenOf(P) || 1, B = Math.min(L / 3, blend), p0 = P[0], p1 = P[P.length - 1]; let s = 0; const Q = P.map((p, i) => { if (i) s += near(P[i - 1], p); const u = Math.max(0, 1 - s / B), v = z ? Math.max(0, 1 - (L - s) / B) : 0; return [p[0] + (a[0] - p0[0]) * u + (z ? z[0] - p1[0] : 0) * v, p[1] + (a[1] - p0[1]) * u + (z ? z[1] - p1[1] : 0) * v]; }); return fixArms(fitStroke(Q, px, level, false), false); }
function patchTail(N, i, P, px, level, blend) { const M = weld(P, N[i], null, px, level, blend), A = N[i]; A[5] = M[0][5]; A[6] = M[0][6]; joinArm(A, 5); return [...N.slice(0, i + 1), ...M.slice(1)]; }
/** 緞面柱的一側 N 用筆畫 P 重畫一段，另一側 M 形狀不動，兩側重新配對。回傳 [N, M]；畫到對面回傳 'cross'，對不上回傳 null */
function patchPair(N, M, P, reach, px, level, blend) {
  const A = curvePts(N, false, true), B = curvePts(M, false, true), n = A.length, spot = p => { let b = { d: Infinity }; for (let j = 0; j < n - 1; j++) { const [d, t] = segDist(p, A[j], A[j + 1]); if (d < b.d) b = { d, u: j + t }; } return b; }, mixAt = (L, u) => { const j = lim(Math.floor(u), 0, n - 2), t = u - j; return [L[j][0] + (L[j + 1][0] - L[j][0]) * t, L[j][1] + (L[j + 1][1] - L[j][1]) * t]; };
  let a = spot(P[0]), z = spot(P[P.length - 1]); if (a.d > reach && z.d > reach) return null; if (a.d > reach) { P = P.slice().reverse(); [a, z] = [z, a]; } let s = a.u, t, open = '';
  if (z.d <= reach) { t = z.u; if (s > t) { P = P.slice().reverse(); [s, t] = [t, s]; } if (near(mixAt(A, s), mixAt(A, t)) < 3 / px) return null; } else { const e = P[P.length - 1]; if (near(A[0], e) < near(A[n - 1], e)) { P = P.slice().reverse(); t = s; s = 0; open = 'head'; } else { t = n - 1; open = 'tail'; } } // 一頭在外面：換掉整個柱頭或柱尾
  const snapU = u => { const k = Math.round(u / 16) * 16; return near(mixAt(A, u), A[k]) * px < 4 ? k : u; }; if (open !== 'head') s = snapU(s); if (open !== 'tail') t = snapU(t); if (t - s < .5) return null;
  const pa = mixAt(A, s), pz = mixAt(A, t), T = open === 'head' ? revNodes(weld(P.slice().reverse(), pz, null, px, level, blend)) : weld(P, pa, open ? null : pz, px, level, blend), C = curvePts(T, false), crossed = C.some((p, i) => i && B.some((q, j) => j && crossX(C[i - 1], p, B[j - 1], q))); if (crossed) return 'cross';
  const part = (L, lo, hi) => { const o = [mixAt(L, lo)]; for (let j = Math.floor(lo) + 1; j < hi; j++) o.push([L[j][0], L[j][1]]); o.push(mixAt(L, hi)); return o; }, share = L => { const o = [0]; for (let i = 1; i < L.length; i++) o.push(o[i - 1] + near(L[i - 1], L[i])); const all = o[o.length - 1] || 1; return o.map(v => v / all); }, pick = (L, U, u) => { let j = 0; while (j < U.length - 2 && U[j + 1] < u) j++; const t = lim((u - U[j]) / (U[j + 1] - U[j] || 1), 0, 1); return [L[j][0] + (L[j + 1][0] - L[j][0]) * t, L[j][1] + (L[j + 1][1] - L[j][1]) * t]; };
  const Bs = part(B, s, t), UB = share(part(A, s, t)), UC = share(C), marks = new Map(), put = (u, a, b) => { for (const k of marks.keys()) if (Math.abs(k - u) < .004) { const m = marks.get(k); m[0] = Math.min(m[0], a); m[1] = Math.min(m[1], b); return; } marks.set(u, [a, b]); }; // 換掉的這段，兩側依長度比例配對
  T.forEach((q, i) => { if (!q[2] && i && i < T.length - 1) put(UC[C.seg.indexOf(i)], 0, 1); }); M.forEach((q, i) => { const v = i * 16; if (!q[2] && v > s && v < t) { const j = v - Math.floor(s); put(UB[j], 1, 0); } });
  const all = [...new Set([...UB, ...UC, ...marks.keys()])].sort((x, y) => x - y).filter((u, i, L) => !i || u - L[i - 1] > 1e-6 || marks.has(u)), X = [], Y = [], K = new Map(), keep = (v, i) => K.set(i, [N[v][2] ? 1 : 0, M[v][2] ? 1 : 0]);
  for (let j = 0; j < s; j++) { if (j % 16 === 0) keep(j / 16, X.length); X.push(A[j]); Y.push(B[j]); } const i0 = X.length; for (const u of all) { if (marks.has(u)) K.set(X.length, marks.get(u)); X.push(pick(C, UC, u)); Y.push(pick(Bs, UB, u)); } const i1 = X.length - 1; for (let j = Math.floor(t) + 1; j < n; j++) { if (j % 16 === 0) keep(j / 16, X.length); X.push(A[j]); Y.push(B[j]); }
  const way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), far = (L, i, d) => { let j = i; while (j > 0 && j < L.length - 1 && near(L[j], L[i]) < .5) j += d; return L[j]; }, bend = i => { if (!i || i === X.length - 1) return 0; const d = Math.abs(way(far(X, i, -1), X[i]) - way(X[i], far(X, i, 1))); return Math.min(d, 2 * Math.PI - d) > .6 ? 0 : 1; };
  for (const i of [i0, i1]) { const v = Math.round((i === i0 ? s : t) / 16), on = Math.abs(v * 16 - (i === i0 ? s : t)) < 1e-6; K.set(i, [bend(i), on ? M[v][2] ? 1 : 0 : 1]); } if (!K.has(0)) K.set(0, [0, 0]); if (!K.has(X.length - 1)) K.set(X.length - 1, [0, 0]);
  const G = fitPair(X, Y, K, .06), I = [...K.keys()].sort((a, b) => a - b); G.part = [I.indexOf(i0), I.indexOf(i1)]; G.open = open; return G;
}
/** 兩側共用節點位置；K：點的索引 → 兩側是否為曲線點。形狀誤差超過 tol 就在中間加點 */
function fitPair(X, Y, K, tol) {
  const mkN = (L, I, s) => I.map(i => [L[i][0], L[i][1], K.get(i)[s]]); let I; for (let round = 0; round < 9; round++) { I = [...K.keys()].sort((a, b) => a - b); const add = new Set(); [X, Y].forEach((L, s) => { const C = curvePts(mkN(L, I, s), false, true); for (let k = 0; k < I.length - 1; k++) { if (I[k + 1] - I[k] < 2) continue; const Q = C.slice(k * 16, k * 16 + 17); let m = 0; for (let i = I[k] + 1; i < I[k + 1]; i++) { let d = Infinity; for (let j = 1; j < Q.length; j++) d = Math.min(d, segDist(L[i], Q[j - 1], Q[j])[0]); m = Math.max(m, d); } if (m > tol) add.add((I[k] + I[k + 1]) >> 1); } }); if (!add.size) break; for (const i of add) K.set(i, [1, 1]); }
  I = [...K.keys()].sort((a, b) => a - b); return [mkN(X, I, 0), mkN(Y, I, 1)];
}
/** 修線貼齊：重畫的那一段移到底圖的線或顏色邊緣，接點和沒重畫的地方不動。沒有可貼的就照畫的 */
const hugOn = () => hug && !!ref && ref.show;
function patchLine(r, P, R) {
  const plain = patchNodes(r.nodes, r.closed, P, R, zoom, smooth); if (!plain || !hugOn()) return plain;
  const away = q => { let d = Infinity; const A = r.closed ? [...r.pts, r.pts[0]] : r.pts; for (let i = 1; i < A.length; i++) d = Math.min(d, segDist(q, A[i - 1], A[i])[0]); return d; }, a = away(P[0]) < R, z = away(P[P.length - 1]) < R, F = a ? P : P.slice().reverse(), D = marked(fitStroke(F, zoom, smooth, false), false);
  const Q = hugLine(D, false, snapReach(), labAt, false, a && z ? 'none' : 'tail'); return Q && patchNodes(r.nodes, r.closed, Q, R + snapReach(), Math.max(zoom, 8), Math.min(smooth, 3), 1) || plain;
}
function patchEdge(r, P, R) {
  const plain = patchNodes(r.nodes, true, P, R, zoom, smooth); if (!plain || !hugOn()) return plain; const C = curvePts(plain, true), D = marked(plain, true); D[0][2] = 2; const e = C.seg.indexOf(plain.part[1]); if (e < 1) return plain; D[e][2] = 2; D[D.length - 1] = [D[0][0], D[0][1]];
  const Q = hugEdge(D, snapReach(), labAt, {}); return Q && patchNodes(r.nodes, true, Q, R, Math.max(zoom, 8), Math.min(smooth, 3), 1) || plain;
}
function patchSide(N, M, P, R) {
  const plain = patchPair(N, M, P, R, zoom, smooth); if (!Array.isArray(plain) || !hugOn()) return plain; const [n, m] = plain, [a, z] = plain.part.map(i => i * 16), A = curvePts(n, false, true).map((p, i) => i % 16 || n[i / 16][2] ? [p[0], p[1]] : [p[0], p[1], 1]), B = curvePts(m, false, true).map(p => [p[0], p[1]]).reverse(), last = A.length - 1;
  A[a] = [A[a][0], A[a][1], 2]; A[z] = [A[z][0], A[z][1], 2]; if (a) A[0][2] = 1; if (z < last) A[last][2] = 1; B[0][2] = 3; B[B.length - 1][2] = 3; const D = [...A.slice(a), ...B, ...A.slice(0, a), [A[a][0], A[a][1]]], Q = hugEdge(D, snapReach(), labAt, { head: plain.open === 'head', tail: plain.open === 'tail' }); if (!Q) return plain;
  const G = patchPair(N, M, Q, plain.open ? .3 : R, Math.max(zoom, 8), Math.min(smooth, 3), 1); return Array.isArray(G) ? G : plain;
}
function reshape(P) {
  if (runLenOf(P) * zoom < 12) { const h = hit(P[0]); if (h) { select(h.id); return redraw(); } return draw(); }
  const R = 16 / zoom, S1 = selected(), T = (S1.length ? S1 : objs.slice().reverse()).filter(o => usable(o) && ['fill', 'line', 'column'].includes(o.kind)); if (S1.length && S1.every(o => o.text)) return tell('文字要先按右側的「轉成圖形」，才能修線。'); if (S1.length && !T.length) return tell('修線可以用在色塊、線條和緞面柱。物件如果鎖定，請先解鎖。');
  const dst = (r, p) => { let d = Infinity; const Q = r.pts, n = Q.length; for (let i = 1; i < n + (r.closed ? 1 : 0); i++) d = Math.min(d, segDist(p, Q[i - 1], Q[i % n])[0]); return d; }; let b = null;
  for (const o of T) { if (o.text) continue; o.rings.forEach((r, ri) => { const u = dst(r, P[0]), v = dst(r, P[P.length - 1]), both = u < R && v < R; if (!(both || !r.closed && Math.min(u, v) < R)) return; const s = both ? u + v : Math.min(u, v) + 2 * R; if (!b || s < b.s) b = { o, ri, s }; }); }
  if (!b || !readyNodes(b.o)) return tell('請從輪廓線上起筆，再畫回同一條輪廓線上放開。'); const r = b.o.rings[b.ri]; if (b.o.kind === 'column') { const w = b.o.rings[b.ri ^ 1], G = patchSide(r.nodes, w.nodes, P, R); if (!G) return tell('起點和終點太近，請畫長一點。'); if (G === 'cross') return tell('筆畫碰到緞面柱的另一邊了。請只沿著同一邊重畫。'); r.nodes = G[0]; w.nodes = G[1]; renode(b.o, r); renode(b.o, w); if (sel !== b.o.id) select(b.o.id); picked.clear(); notes = []; return commit(); }
  const N = b.o.kind === 'fill' && r.closed ? patchEdge(r, P, R) : patchLine(r, P, R); if (!N || N.length < 2) return tell('起點和終點太近，請畫長一點。'); r.nodes = N; renode(b.o, r); if (sel !== b.o.id) select(b.o.id); picked.clear(); notes = []; commit();
}
