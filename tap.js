'use strict';
/* 點圖：用自動轉換的辨識結果當「零件」，在底圖上點哪裡、哪一塊就變成可編輯的刺繡。前後順序照原圖排 */
const TAP = { key: '', parts: [], rank: new Map(), hov: null, busy: 0 };
const tapKey = () => ref ? [ref.key, ref.rle, ref.x, ref.y, ref.w, $('hoop').value, ...['cN', 'cDet', 'cMode'].map(k => $(k).value), $('cBg').checked, $('cEye').checked].join('|') : '';
/** 把轉換結果拆成一塊一塊：色塊依相連範圍、線依每一筆；眼睛和亮點算同一塊 */
function tapParts(list) {
  const P = [], put = (e, i, rings) => { const { on, groups, mixed, name, ...o } = e; P.push({ i, kids: [], name: on === '亮點' ? '眼睛亮點' : e.edge ? '深色塊' : e.kind === 'fill' ? '色塊' : '線條', light: on === '亮點', ink: !!e.edge, o: { ...o, rings }, box: S.bbox(rings), k: e.color + rings[0].pts[0] }); };
  list.forEach((e, i) => { if (e.kind === 'fill') { let j = 0; for (const n of e.groups || [e.rings.length]) put(e, i, e.rings.slice(j, j += n)); } else if (e.kind === 'column') for (let j = 0; j < e.rings.length; j += 2) put(e, i, e.rings.slice(j, j + 2)); else for (const r of e.rings) put(e, i, [r]); });
  for (const p of P) if (p.light) { const c = [(p.box.x0 + p.box.x1) / 2, (p.box.y0 + p.box.y1) / 2], b = P.filter(q => q.ink && S.inside([q.o.rings[0]], c[0], c[1], 'nonzero')).sort((a, z) => a.box.w * a.box.h - z.box.w * z.box.h)[0]; if (b) { b.name = '眼睛'; b.kids.push(p); p.body = b; } }
  return P;
}
function tapReady() { const k = tapKey(); if (!k) return false; if (TAP.key !== k) { TAP.key = k; TAP.hov = null; TAP.parts = tapParts(converted($('cMode').value === 'color' ? 'color' : 'art').list); } return TAP.parts.length > 0; }
const tapMade = p => objs.find(o => TAP.rank.get(o.id) === p.k || o.color === p.o.color && o.rings[0] && String(o.rings[0].pts[0]) === String(p.o.rings[0].pts[0]));
const tapEdge = (p, q) => Math.min(...p.o.rings.flatMap(r => r.pts.map((a, i) => i ? segDist(q, r.pts[i - 1], a)[0] : Infinity)));
/** 點到哪一塊。正好點在線上先給線；只是靠近線、而那條線已經加過，就給下面的色塊 */
function tapHit(q) {
  const m = 5 * fat / zoom; let near = null, fill = null;
  for (const p of TAP.parts.slice().reverse()) { const b = p.box; if (q[0] < b.x0 - m || q[0] > b.x1 + m || q[1] < b.y0 - m || q[1] > b.y1 + m) continue;
    if (p.o.kind === 'fill') { if (!fill && S.inside(p.o.rings, q[0], q[1], 'evenodd')) fill = p; continue; }
    if (p.o.kind === 'column' && S.inside([{ pts: [...p.o.rings[0].pts, ...p.o.rings[1].pts.slice().reverse()] }], q[0], q[1], 'nonzero')) return p; const d = tapEdge(p, q); if (p.o.kind === 'line' && d < .3) return p; if (d < m && !tapMade(p) && (!near || d < near.d)) near = { p, d }; }
  const p = fill && (fill.light || fill.ink) ? fill : near ? near.p : fill; return p && p.body || p;
}
function tapAdd(p) {
  const L = [p, ...p.kids], N = []; for (const q of L) { if (tapMade(q)) continue; const over = new Set(TAP.parts.filter(z => z.i > q.i).map(z => (tapMade(z) || {}).id)), n = add({ ...structuredClone(q.o), name: q.name }), at = objs.findIndex(o => o !== n && o.layer === n.layer && over.has(o.id)); TAP.rank.set(n.id, q.k); if (at >= 0) { objs.splice(objs.indexOf(n), 1); objs.splice(at, 0, n); } N.push(n); }
  return N;
}
/** 手指繞一圈回到起點附近：把圈起來的部分整組加入 */
function tapLoop(d) { const P = d.P || []; if (!d.far || P.length < 8) return null; let len = 0, a = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; if (i < P.length - 1) len += near(P[i], q); a += P[i][0] * q[1] - q[0] * P[i][1]; } const gap = near(P[0], P[P.length - 1]); return gap < Math.max(30 * fat / zoom, len * .12) && Math.abs(a) / 2 > len * len * .02 && len * zoom > 90 ? [{ closed: true, pts: P }] : null; }
/** 大部分落在圈內才算 */
function tapIn(p, C) { let n = 0, k = 0; for (const r of p.o.rings) { const st = Math.max(1, Math.floor(r.pts.length / 40)); for (let i = 0; i < r.pts.length; i += st) { n++; if (S.inside(C, r.pts[i][0], r.pts[i][1], 'nonzero')) k++; } } return k > n * .75; }
function tapEnd(d) {
  const C = tapLoop(d); if (C) { d.L = new Set(TAP.parts.filter(p => !p.body && !tapMade(p) && tapIn(p, C))); d.far = true; if (!d.L.size) return tell('圈起來的範圍裡沒有還沒加的部分。'); }
  if (!d.L.size) return tell('這裡沒有可以加的部分，請點在虛線框起來的地方。'); if (d.far && !C) { const ln = [...d.L].filter(p => p.o.kind !== 'fill' || p.ink); if (ln.length) d.L = new Set(ln); } /* 劃線條時，起點底下的色塊不算 */ const L = [...d.L], one = !d.far && L.length === 1; let say;
  if (one && tapMade(L[0])) { const gone = [L[0], ...L[0].kids].map(tapMade).filter(Boolean).filter(o => !isLocked(o)); if (!gone.length) return tell('這一塊已鎖定。'); objs = objs.filter(o => !gone.includes(o)); say = `已拿掉「${L[0].name}」。再點一次會加回來。`; }
  else { const N = L.sort((a, b) => a.i - b.i).flatMap(tapAdd); if (!N.length) return draw(); say = one ? `已加入「${L[0].name}」。再點一次會拿掉。` : `已加入 ${N.length} 個部分。`; }
  sel = null; more.clear(); commit(); notes = [say]; drawStats(); toolOpts(); draw();
}
function tapDown(raw) { try { if (!ref) return tell('請先載入底圖，再點圖上想繡的部分。'); if (!tapReady()) return tell('這張圖找不到可以加的部分。'); } catch (e) { return fail(e); } drag = { m: 'tap', P: [raw], L: new Set(), far: false }; const p = tapHit(raw); if (p) drag.L.add(p); draw(); }
function tapMove(d, Q) { for (const q of Q) { const a = d.P[d.P.length - 1], l = near(q, a); if (l * zoom < 2) continue; if (near(q, d.P[0]) * zoom > 8 * fat) d.far = true; if (d.far) for (let t = 1, n = Math.ceil(l * zoom / 4); t <= n; t++) { const p = tapHit([a[0] + (q[0] - a[0]) * t / n, a[1] + (q[1] - a[1]) * t / n]); if (p && !tapMade(p) && (p.o.kind !== 'fill' || p.ink)) d.L.add(p); } d.P.push(q); } draw(); }
function tapPath(p) { g.beginPath(); const R = p.o.kind === 'column' ? [{ closed: true, pts: [...p.o.rings[0].pts, ...p.o.rings[1].pts.slice().reverse()] }] : p.o.rings; for (const r of R) { r.pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))); if (r.closed) g.closePath(); } }
/** 還沒加的部分畫虛線；滑鼠指到或手指劃過的部分上色 */
function drawTap() {
  if (!ref || TAP.key !== tapKey()) return; const on = drag && drag.m === 'tap' ? [...drag.L] : TAP.hov ? [TAP.hov] : []; g.save(); g.lineJoin = g.lineCap = 'round';
  for (const p of TAP.parts) { if (p.body || tapMade(p)) continue; tapPath(p); g.lineWidth = 2.5; g.strokeStyle = '#ffffffa0'; g.stroke(); g.lineWidth = 1.2; g.setLineDash([4, 3]); g.strokeStyle = '#0b6b72'; g.stroke(); g.setLineDash([]); }
  if (drag && drag.m === 'tap' && drag.far && drag.P.length > 1) { const C = tapLoop(drag); g.beginPath(); drag.P.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))); if (C) { g.closePath(); g.fillStyle = '#d3128f18'; g.fill(); } g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = '#d3128f'; g.stroke(); g.setLineDash([]); if (C) { on.length = 0; on.push(...TAP.parts.filter(p => !p.body && !tapMade(p) && tapIn(p, C))); } }
  for (const p of on) { tapPath(p); if (p.o.kind !== 'line') { g.fillStyle = '#d3128f55'; g.fill('evenodd'); } g.lineWidth = p.o.kind === 'line' ? Math.max(3, .6 * zoom) : 2; g.strokeStyle = '#d3128f'; g.stroke(); } g.restore();
}
/** 選到這個工具時先把圖看過一遍，點的時候就不用等 */
function tapStart() {
  if (!ref) return tell('請先載入底圖，再點圖上想繡的部分。'); ref.show = true; drawRef(); if (TAP.key === tapKey()) return; tell('正在辨識底圖…'); clearTimeout(TAP.busy);
  TAP.busy = setTimeout(() => { if (tool !== 'tap') return; try { tell(tapReady() ? `找到 ${TAP.parts.filter(p => !p.body).length} 個部分。點一下加入，按住劃過去可以一次加很多條線，繞一圈可以把圈起來的整組加入。` : '這張圖找不到可以加的部分。'); } catch (e) { fail(e); } draw(); }, 40);
}
function tapOpts(O) {
  if (!ref) return O.append(button('載入底圖', '', () => $('rLoad').click())); const go = () => { tapStart(); toolOpts(); };
  const s = mk('select', { title: '越細，分出來的小部分越多' }); for (const q of $('cDet').options) s.add(new Option(q.text, q.value)); s.value = $('cDet').value; s.onchange = () => { $('cDet').value = s.value; go(); }; O.append(mk('label', {}, '細節', s));
  const c = mk('input', { type: 'checkbox', checked: $('cBg').checked }); c.onchange = () => { $('cBg').checked = c.checked; go(); }; O.append(mk('label', {}, c, '不要背景'));
  O.append(button('只留主角', '背景很熱鬧時，依外框線的粗細認出前面的主角', () => { try { keepFigure(); go(); } catch (e) { fail(e); } }));
  O.append(button('加入全部線條', '輪廓線、細線和眼睛一次加完', () => { try { if (!tapReady()) return; } catch (e) { return fail(e); } const L = TAP.parts.filter(p => !p.body && (p.o.kind !== 'fill' || p.ink) && !tapMade(p)); if (L.length) tapEnd({ L: new Set(L), far: true }); else tell('線條都加過了。'); }));
}
