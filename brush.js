'use strict';
/* 畫筆：像在紙上畫圖一樣直接刷。「線條」一筆變成緞面，筆壓決定粗細；「塗色」刷過的地方合成一整塊 */
let paintAs = 'line', paintW = { line: 3, area: 7, fur: 9 }, pressOn = true, touchy = .65; /* 要壓到多重才是最粗：輕 .45、標準 .65、重 .9 */
const PAINT = { line: [.8, 10], area: [2, 25], fur: [3, 30] }, brushW = () => paintW[paintAs], keepPaint = () => putLS('paint', { paintAs, paintW, pressOn, touchy });
/** 筆壓 → 粗細比例。平常寫字的力道約 .3～.6，重壓就到最粗 */
const pressOf = p => .25 + .75 * Math.pow(lim(p / touchy, 0, 1), .8);
/** 有沒有真的筆壓：滑鼠和手指整筆都是同一個數字 */
const hasPress = P => { const v = P.map(p => p[2]); return pressOn && Math.max(...v) - Math.min(...v) > .03; };
/** 停筆時整理形狀：接近直線就拉直，接近封閉就變成橢圓或直邊多邊形；其他形狀不動，回傳 null */
function tidyShape(P, px) {
  const a = P[0], z = P[P.length - 1], L = runLenOf(P); if (L * px < 40) return null; const gap = near(a, z);
  if (gap > L * .9) { const off = Math.max(...P.map(p => segDist(p, a, z)[0])); return off < gap * .09 ? { line: true, pts: [a.slice(0, 2), z.slice(0, 2)] } : null; }
  if (gap > L * .18) return null; const N = fitStroke(P, px, 6, true), K = N.filter(p => !p[2]).map(p => [p[0], p[1]]); if (K.length === 3 || K.length === 4) return { pts: [...K, K[0].slice()], corner: true };
  if (K.length > 4) return null; const C = curvePts(N, true); let A = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0; const o = C[0]; // 用面積的慣性矩找橢圓的中心、長短軸與角度
  C.forEach((p, i) => { const q = C[(i + 1) % C.length], x = p[0] - o[0], y = p[1] - o[1], u = q[0] - o[0], v = q[1] - o[1], c = x * v - u * y; A += c / 2; mx += (x + u) * c / 6; my += (y + v) * c / 6; xx += (x * x + x * u + u * u) * c / 12; yy += (y * y + y * v + v * v) * c / 12; xy += (x * v + 2 * x * y + 2 * u * v + u * y) * c / 24; });
  if (Math.abs(A) < .5) return null; const cx = mx / A, cy = my / A, X = xx / A - cx * cx, Y = yy / A - cy * cy, Z = xy / A - cx * cy, d = hyp((X - Y) / 2, Z), r1 = 2 * Math.sqrt(Math.max(0, (X + Y) / 2 + d)), r2 = 2 * Math.sqrt(Math.max(0, (X + Y) / 2 - d)); if (r2 < .3) return null; const round = r2 / r1 > .88, t = round ? 0 : Math.atan2(2 * Z, X - Y) / 2, R1 = round ? Math.sqrt(r1 * r2) : r1, R2 = round ? R1 : r2;
  return { oval: true, pts: Array.from({ length: 65 }, (_, i) => { const b = (i % 64) / 32 * Math.PI, x = R1 * Math.cos(b), y = R2 * Math.sin(b); return [o[0] + cx + x * Math.cos(t) - y * Math.sin(t), o[1] + cy + x * Math.sin(t) + y * Math.cos(t)]; }) };
}
/** 有筆壓的一筆 → 緞面柱左右兩邊；F 為 [x, y, 筆壓]，w 為最粗的寬度 */
function pressPair(F, N, w) {
  const cum = [0]; F.forEach((p, i) => { if (i) cum.push(cum[i - 1] + near(F[i - 1], p)); }); const all = cum[cum.length - 1], P = []; let from = 0;
  for (let i = 1; i < N.length; i++) if (!N[i][2] || i === N.length - 1) { const C = curvePts(N.slice(from, i + 1).map((p, k, A) => k && k < A.length - 1 ? p : [p[0], p[1], 0]), false), l = runLenOf(C), q = (l > .3 ? S.resample(C, .3) : [C[0], C[C.length - 1]]).map(p => [p[0], p[1]]); if (from) q[0][2] = 1; if (P.length) P.pop(); P.push(...q); if (i < N.length - 1) P[P.length - 1][2] = 1; from = i; }
  const n = P.length, ds = runLenOf(P) / (n - 1), k = Math.max(1, Math.round(.7 / ds)); let j = 0;
  let W = P.map((_, i) => { const s = all * i / (n - 1); while (j < F.length - 2 && cum[j + 1] < s) j++; const t = lim((s - cum[j]) / (cum[j + 1] - cum[j] || 1), 0, 1); return w * pressOf(F[j][2] + (F[j + 1][2] - F[j][2]) * t); });
  for (let t = Math.round((.8 / ds) ** 2 * 2) + 1; t > 0; t--) W = W.map((v, i) => (W[Math.max(0, i - 1)] + 2 * v + W[Math.min(n - 1, i + 1)]) / 4); W = W.map(v => Math.max(.8, v));
  const NV = P.map((q, i) => { let a = i, b = i; for (let c = 0; c < k && a > 0; c++) { a--; if (P[a][2]) break; } for (let c = 0; c < k && b < n - 1; c++) { b++; if (P[b][2]) break; } const l = near(P[a], P[b]) || 1; return [-(P[b][1] - P[a][1]) / l, (P[b][0] - P[a][0]) / l]; });
  return { sides: broadPair({ P, W, NV }, false), W };
}
/** 塗色塗得太快，中間會留下小縫：這一筆旁邊的小縫一起補滿，原本就有的大洞（例如眼睛亮點）不動 */
function fillSlits(R, L, w) {
  const by = r => { const A = Math.abs(areaOf([r])), c = runLenOf([...r.pts, r.pts[0]]); return { A, thin: 2 * A / (c || 1) }; };
  return R.filter((r, i) => { const { A, thin } = by(r); if (A > 12 || A > 4 && thin > .5) return true; const inHole = R.reduce((k, q, j) => j !== i && S.inside([q], r.pts[0][0], r.pts[0][1], 'evenodd') ? k + 1 : k, 0) % 2 === 1; return !inHole || !r.pts.some(p => L.some(s => s.some((q, j) => near(q, p) < w / 2 + .15 || j && segDist(p, s[j - 1], q)[0] < w / 2 + .15))); });
}
const FINE = 10; // 塗色合併每公釐取 10 點（邊緣有反鋸齒，誤差約 0.02 mm），放開筆才不會頓
const rimOf = (Q, w) => Q.map(q => { const b = S.bbox([q]); return { stroke: [...q.pts, q.pts[0]], w, rings: [{ closed: true, pts: [[b.x0 - w, b.y0 - w], [b.x1 + w, b.y1 + w]] }] }; });
/** 一列一列塗過去，邊緣會像波浪：往外長 r 再縮回來，凹進去的小缺口就填平，外圍大小不變 */
function evenEdge(R, r) {
  const big = bool([{ rings: R, rule: 'evenodd' }], rimOf(R, r * 2), 'source-over', FINE), out = bool([{ rings: big, rule: 'evenodd' }], rimOf(big, r * 2), 'destination-out', FINE); return out.length ? out : R;
}
/** 點在深色塊裡的亮點：底下挖空（邊緣留 0.3 mm 重疊才不露縫），不會疊得太厚 */
function hollowUnder(n, x, y, r) {
  if (r < .8 || !layerOf(n) || layKind(layerOf(n)) !== 'shine') return; const o = objs.slice(0, objs.indexOf(n)).reverse().find(o => o.kind === 'fill' && !isOff(o) && S.inside(o.rings, x, y, o.rule)); if (!o || isLocked(o) || o.text || !n.rings[0].pts.every(p => S.inside(o.rings, p[0], p[1], o.rule))) return;
  const R = { closed: true, nodes: ovalNodes(x, y, r - .3, r - .3), pts: [] }; renode({}, R); carve(o, [R]);
}
/** 塗色：和同色、摸得到的色塊合成一塊；中間隔著別的顏色就另開一塊，才不會被蓋住 */
function paintArea(P, w) {
  const L = [P, ...symMaps().map(f => P.map(f))], h = w / 2 + .1, strokes = L.map(s => { const b = S.bbox([{ pts: s }]); return { stroke: s, w, rings: [{ closed: true, pts: [[b.x0 - h, b.y0 - h], [b.x1 + h, b.y1 + h]] }] }; });
  const made = fillSlits(evenEdge(bool(strokes, [], 'source-over', FINE), Math.min(1.5, w * .25)), L, w); if (!made.length) return; const fur = paintAs === 'fur', combs = fur ? L.filter(s => s.length > 2 && runLenOf(s) > 2).map(softGuide) : [], probe = { ...DEF, kind: 'fill', type: fur ? 'fur' : fillType, rings: made, rule: 'evenodd', color: ink, id: -1 }; if (ref && ref.show && autoInk) likeRef(probe);
  const wide = bool([{ rings: made, rule: 'evenodd' }], rimOf(made, 1.2), 'source-over', FINE), meet = o => bool([{ rings: o.color === probe.color ? wide : made, rule: 'evenodd' }], /* 同色差一條細縫也算接上 */ [{ rings: o.rings, rule: o.rule }], 'destination-in', FINE).length > 0, up = objs.filter(o => !isOff(o)).reverse(); let to = null; const bm = S.bbox(wide), apartBox = o => { const b = S.bbox(o.rings); return b.x0 > bm.x1 || b.x1 < bm.x0 || b.y0 > bm.y1 || b.y1 < bm.y0; };
  for (const o of up) { if (o.kind !== 'fill' || apartBox(o) || !meet(o)) continue; if (o.color === probe.color && !isLocked(o) && !o.text && !o.fx && !o.auto && (o.type === 'fur') === fur) to = o; break; }
  if (to) { if (fur) to.comb = [...(to.comb || []), ...combs].slice(-60); setShape(to, fillSlits(evenEdge(bool([to], [{ rings: made, rule: 'evenodd' }], 'source-over', FINE), .4), L, w)); sel = to.id; more.clear(); return commit(); }
  const n = add({ name: fur ? '毛流' : '塗色', kind: 'fill', type: probe.type, ...(fur && { comb: combs, fringe: 1, len: 3.2, underlay: true }), ...(fillGap && { spacing: fillGap }), rings: made, rule: 'evenodd', color: probe.color }); n.name += ' ' + objs.filter(q => q.name.startsWith(n.name)).length; placeNew(n); commit();
}
/** 圓頭會往內收，先把兩端各往外接半個筆寬，放開後的長度才和畫的時候一樣 */
function longEnds(N, a, z) { const C = curvePts(N, false), out = (p, q, h) => { const l = near(p, q) || 1; return [p[0] + (p[0] - q[0]) / l * h, p[1] + (p[1] - q[1]) / l * h, 0]; }, far = L => L.find(p => near(p, L[0]) * zoom > 6) || L[L.length - 1], R = C.slice().reverse(), M = N.map((p, i) => i && i < N.length - 1 ? p.slice() : [p[0], p[1], 1]); return [out(C[0], far(C), a), ...M, out(R[0], far(R), z)]; }
function paintLine(F, w) {
  const long = runLenOf(F), name = n => { n.name += ' ' + objs.filter(q => q.name.startsWith('筆畫')).length; }, press = hasPress(F), flat = pressOn && F[0][2] !== .5, shut = F.length > 8 && near(F[0], F[F.length - 1]) * zoom < 14 && long * zoom > 60, done = (n, r) => { name(n); likeRef(n); symCopy(n); placeAll(n); if (r) for (const o of n.gid ? objs.filter(q => q.gid === n.gid) : [n]) { const b = S.bbox(o.rings); hollowUnder(o, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, r); } commit(); };
  if (long * zoom < 6 || long < .6) { const r = Math.max(.8, w * (flat ? pressOf(Math.max(...F.map(p => p[2]))) : 1) / 2), R = { closed: true, nodes: ovalNodes(F[0][0], F[0][1], r, r), pts: [] }; renode({}, R); return done(add({ name: '筆畫', kind: 'fill', type: 'auto', rings: [R], color: ink }), r); }
  const base = { name: '筆畫', color: ink }; if (!press || shut) { const W = Math.max(.8, flat ? w * F.reduce((s, p) => s + pressOf(p[2]), 0) / F.length : w), N = F.shape ? F.shape.map(p => p.slice()) : fitStroke(F, zoom, smooth, shut), r = { closed: shut, nodes: shut ? N : longEnds(N, W / 2, W / 2), pts: [] }; renode({}, r); return done(add({ ...base, kind: 'line', type: 'satinline', width: +lim(W, .8, 30).toFixed(1), ...(!shut && { taper: 'R' }), rings: [r] })); }
  let N = F.shape || fitStroke(F, zoom, smooth, false); { const h = L => Math.max(.8, w * L.reduce((s, p) => s + pressOf(p[2]), 0) / L.length) / 2, a = h(F.slice(0, 4)), z = h(F.slice(-4)), M = longEnds(N, a, z), A = M[0], Z = M[M.length - 1]; N = M; F = [[A[0], A[1], F[0][2]], ...F, [Z[0], Z[1], F[F.length - 1][2]]]; } const { sides, W } = pressPair(F, N, w), a = W[0] > 1.2, z = W[W.length - 1] > 1.2, taper = a && z ? 'R' : a ? 'S' : z ? 'E' : ''; const o = { ...base, kind: 'column', type: 'column', ...(taper && { taper }), rings: sides.map(nodes => ({ closed: false, nodes, pts: [] })) }; o.rings.forEach(r => renode(o, r)); done(add(o));
}
/** 觸控筆剛碰到時筆壓常是 0，照實記錄，起筆才不會有一個墨點 */
const forceOf = e => e.pointerType === 'pen' ? e.pressure || 0 : .5;
const brushDown = (p, e) => { fresh(); notes = []; mouse = null; drag = { m: 'brush', P: [[p[0], p[1], forceOf(e)]] }; draw(); };
function brushMove(d, e) { for (const c of allMoves(e)) { const q = inv(c), z = d.P[d.P.length - 1]; if (d.tidy) { if (d.tidy.line) d.P[d.P.length - 1] = [q[0], q[1], z[2]]; continue; } if (near(q, z) * zoom > 1.2) d.P.push([q[0], q[1], forceOf(c)]); else z[2] = Math.max(z[2], forceOf(c)); }
  const G = !d.tidy && e.getPredictedEvents ? e.getPredictedEvents() : [], z = d.P[d.P.length - 1]; d.tip = null; if (G.length) { const q = inv(G[Math.min(1, G.length - 1)]), l = near(q, z), k = Math.min(1, 12 / zoom / (l || 1)); d.tip = [z[0] + (q[0] - z[0]) * k, z[1] + (q[1] - z[1]) * k, z[2]]; } draw(); } // 預測的筆尖只用來顯示，不會存進圖裡
function brushUp(d) {
  if (d.P.every(p => !p[2])) for (const p of d.P) p[2] = .5; // 沒有筆壓的筆
  const w = brushW(); if (d.tidy) { d.P = d.P.map(p => p); if (d.tidy.line) d.P.shape = [d.P[0], d.P[d.P.length - 1]].map(p => [p[0], p[1], 0]); else if (d.tidy.corner) d.P.shape = d.tidy.pts.slice(0, -1).map(p => [p[0], p[1], 0]); else if (d.tidy.oval) d.P.shape = toNodes({ closed: true, pts: d.tidy.pts.slice(0, -1) }, .05); }
  if (paintAs !== 'line') { const P = d.P.length < 3 || d.tidy ? d.P.map(p => [p[0], p[1]]) : curvePts(fitStroke(d.P, zoom, Math.min(smooth, 4), false), false); return paintArea(P, w); } paintLine(d.P, w);
}
/** 停筆不動時呼叫：把目前這一筆拉直或變圓 */
function holdTidy() {
  const d = drag; if (!d || d.tidy || ref && ref.show && hug) return false; const P = d.m === 'brush' ? d.P : d.m === 'free' && d.on ? pen.slice(d.n - 1) : null; if (!P || d.m === 'free' && (d.n !== 1 || resume)) return false; const t = tidyShape(P, zoom); if (!t || t.line && tool === 'fill') return false;
  if (d.m === 'brush') { const v = P.reduce((s, p) => s + p[2], 0) / P.length; d.tidy = t; d.P = t.pts.map(p => [p[0], p[1], v]); } else { d.tidy = t; pen = t.line ? t.pts.map(p => [p[0], p[1], 0]) : (t.corner ? t.pts.slice(0, -1).map(p => [p[0], p[1], 0]) : toNodes({ closed: true, pts: t.pts.slice(0, -1) }, .05)); } mouse = null; draw(); return true;
}
/** 畫的當下就用平滑曲線，粗細也先平均過，和放開後的樣子一致 */
function softTrail(Q, w, press) {
  const n = Q.length, mid = (a, b) => [X((a[0] + b[0]) / 2), Y((a[1] + b[1]) / 2)], W = press ? Q.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) { s += pressOf(Q[k][2]); c++; } return Math.max(.8 * zoom, w * s / c); }) : null;
  g.lineWidth = w; g.beginPath(); g.moveTo(X(Q[0][0]), Y(Q[0][1])); for (let i = 1; i < n; i++) { const m = i < n - 1 ? mid(Q[i], Q[i + 1]) : [X(Q[i][0]), Y(Q[i][1])]; if (W) g.lineWidth = W[i]; g.quadraticCurveTo(X(Q[i][0]), Y(Q[i][1]), ...m); if (W) { g.stroke(); g.beginPath(); g.moveTo(...m); } } if (!W) g.stroke();
}
function drawBrush() {
  const d = drag, w = brushW() + (d && d.m === 'brush' ? 2 * fabric().pull + .25 : 0) /* 拉力補償與繡線本身的粗細 */; g.lineCap = g.lineJoin = 'round';
  if (d && d.m === 'brush') { const P = d.tip ? [...d.P, d.tip] : d.P, press = paintAs === 'line' && hasPress(P), L = [null, ...symMaps()]; g.strokeStyle = g.fillStyle = mixTones(ink)[1]; /* 和繡線同樣的色調，放開時才不會變色 */
    for (const f of L) { const Q = f ? P.map(p => [...f(p), p[2]]) : P; g.globalAlpha = f ? .6 : 1; if (Q.length === 1 || paintAs === 'line' && Q.every(p => near(p, Q[0]) * zoom < 3)) { g.beginPath(); g.arc(X(Q[0][0]), Y(Q[0][1]), w * zoom / 2 * (paintAs === 'line' && Q[0][2] !== .5 && pressOn ? pressOf(Q[0][2]) : 1), 0, 7); g.fill(); } else softTrail(Q, w * zoom, press); } g.globalAlpha = 1; }
  else if (mouse) { g.lineWidth = 1.5; g.strokeStyle = '#1c2b33'; g.beginPath(); g.arc(X(mouse[0]), Y(mouse[1]), w / 2 * zoom, 0, 7); g.stroke(); } g.lineCap = 'butt'; g.lineJoin = 'miter';
}
function brushOpts(lab, O) {
  const s = mk('select'); s.add(new Option('線條（緞面）', 'line')); s.add(new Option('塗色（色塊）', 'area')); s.add(new Option('毛流（順著筆畫長毛）', 'fur')); s.value = paintAs; s.onchange = () => { paintAs = s.value; keepPaint(); toolOpts(); draw(); }; lab('畫成', s);
  const c = lab('線色', mk('input', { type: 'color', value: ink })); c.onchange = () => { ink = c.value; autoInk = false; toolOpts(); }; if (ref) { const a = lab('', mk('input', { type: 'checkbox', checked: autoInk })); a.after('照底圖取色'); a.onchange = () => { autoInk = a.checked; }; }
  const [lo, hi] = PAINT[paintAs], b = mk('input', { type: 'range', min: lo, max: hi, step: .1, value: brushW() }), t = mk('span', { textContent: brushW() + ' mm', style: 'flex:none;width:54px' }); lab('粗細', b); O.append(t); b.oninput = () => { paintW[paintAs] = +b.value; t.textContent = b.value + ' mm'; keepPaint(); draw(); };
  smoothOpt(lab, O); if (paintAs === 'line') { const p = lab('', mk('input', { type: 'checkbox', checked: pressOn })); p.after('筆壓'); p.parentNode.title = '用觸控筆或手繪板時，下筆越重線越粗'; p.onchange = () => { pressOn = p.checked; keepPaint(); }; }
}
function initBrush() { const s = LS('paint') || {}, v = s.paintW || {}; if ([.45, .65, .9].includes(s.touchy)) touchy = s.touchy; if (PAINT[s.paintAs]) paintAs = s.paintAs; if (typeof s.pressOn === 'boolean') pressOn = s.pressOn; for (const k of ['line', 'area', 'fur']) if (Number.isFinite(v[k])) paintW[k] = lim(v[k], ...PAINT[k]); }
