'use strict';
/* 找露縫、補露縫：相鄰圖形之間露出布的細縫，以及剛好碰邊、繡完一拉就會裂開的接縫 */
const GAP = { k: 10, max: 1, lap: .2, grow: .35 }; // 每 mm 格數、最寬算露縫的寬度、至少要疊多少、補的時候多伸進去多少
const discOf = r => { const D = []; for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) if (x * x + y * y <= r * r + 1e-6) D.push([x, y, Math.hypot(x, y)]); return D.sort((a, b) => a[2] - b[2]); };
/** 把一個圖形畫成格子；it 為 { rings, rule } 或 { strokes, w } */
function gapRaster(it, G) {
  const { x0, y0, W, H, k } = G, M = new Uint8Array(W * H);
  if (it.strokes) { const R = it.w / 2 * k; for (const L of it.strokes) L.forEach((q, i) => { const p = L[i ? i - 1 : 0], ax = (p[0] - x0) * k, ay = (p[1] - y0) * k, bx = (q[0] - x0) * k, by = (q[1] - y0) * k, dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1; for (let y = Math.max(0, Math.floor(Math.min(ay, by) - R)); y <= Math.min(H - 1, Math.max(ay, by) + R); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - R)); x <= Math.min(W - 1, Math.max(ax, bx) + R); x++) { const t = Math.max(0, Math.min(1, ((x + .5 - ax) * dx + (y + .5 - ay) * dy) / l)), u = ax + t * dx - x - .5, v = ay + t * dy - y - .5; if (u * u + v * v <= R * R) M[y * W + x] = 1; } }); return M; }
  const rows = Array.from({ length: H }, () => []);
  for (const r of it.rings) { const P = r.pts || r; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; let ay = (p[1] - y0) * k - .5, by = (q[1] - y0) * k - .5, ax = (p[0] - x0) * k, bx = (q[0] - x0) * k, d = 1; if (ay === by) return; if (ay > by) { [ay, by, ax, bx] = [by, ay, bx, ax]; d = -1; } for (let y = Math.max(0, Math.ceil(ay)); y < by && y < H; y++) rows[y].push([ax + (bx - ax) * (y - ay) / (by - ay), d]); }); }
  rows.forEach((R, y) => { R.sort((a, b) => a[0] - b[0]); let n = 0; for (let i = 0; i + 1 < R.length; i++) { n += it.rule === 'evenodd' ? 1 : R[i][1]; if (it.rule === 'evenodd' ? n % 2 : n) for (let x = Math.max(0, Math.ceil(R[i][0] - .5)); x < R[i + 1][0] - .5 && x < W; x++) M[y * W + x] = 1; } }); return M;
}
/** 找出露縫。items 由下到上；grow：可以長大來補縫，fill：是色塊。回傳每一處的格子、長度、是否真的露布、兩旁的圖形 */
function gapScan(items) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const it of items) for (const r of it.rings || it.strokes) for (const p of r.pts || r) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
  if (!(c > a) || !(d > b)) return { list: [], items }; const pad = 2 + Math.max(0, ...items.map(i => i.w || 0)) / 2, k = Math.min(GAP.k, 3000 / (Math.max(c - a, d - b) + 2 * pad)), G = { x0: a - pad, y0: b - pad, k, W: Math.ceil((c - a + 2 * pad) * k), H: Math.ceil((d - b + 2 * pad) * k) }, { W, H } = G, N = W * H, top = new Int16Array(N).fill(-1), solid = new Uint8Array(N), near8 = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1], near4 = near8.slice(0, 4);
  G.top = top; G.items = items; const inset = GAP.lap / 2 * k >= .75; items.forEach((it, i) => { const M = gapRaster(it, G); for (let q = W; q < N - W; q++) if (M[q]) { top[q] = i; if (!solid[q] && (!inset || near8.every(e => M[q + e]))) solid[q] = 1; } }); // 每個圖形先縮一格，剛好碰邊的接縫也會露出來
  const D = discOf((GAP.max + GAP.lap) / 2 * k), spread = (src, on, out, v) => { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const q = y * W + x; if (src[q] !== on || !near4.some(e => src[q + e] !== on)) continue; for (const [u, t] of D) { const X2 = x + u, Y2 = y + t; if (X2 >= 0 && Y2 >= 0 && X2 < W && Y2 < H) out[Y2 * W + X2] = v; } } };
  const fat = solid.slice(); spread(solid, 1, fat, 1); const shut = fat.slice(); spread(fat, 0, shut, 0); // 先脹再縮：比 max 窄的縫會被填起來
  const far = discOf((GAP.max + GAP.lap + .15) * k), who = new Map(), clear = (x, y, u, t, l) => { for (let s = 1; s < l - 1.5; s++) { const q = Math.round(y + t * s / l) * W + Math.round(x + u * s / l); if (top[q] >= 0) return false; } return true; };
  for (let q = 0; q < N; q++) { if (!shut[q] || solid[q]) continue; const x = q % W, y = (q - x) / W; let f = null, g = null;
    for (const [u, t, l] of far) { const X2 = x + u, Y2 = y + t; if (X2 < 0 || Y2 < 0 || X2 >= W || Y2 >= H) continue; const i = top[Y2 * W + X2]; if (i < 0) continue; if (!f) { f = [i, u, t, l]; continue; } if (i === f[0] || f[3] + l > (GAP.max + GAP.lap) * k + 1) continue; if (f[3] >= 1 && (u * f[1] + t * f[2]) / (l * f[3]) > -.3 || !clear(x, y, u, t, l)) continue; g = [i, l]; break; }
    if (!g) continue; const P = [f[0], g[0]].sort((m, n) => m - n), T = P.find(i => items[i].grow); if (P.some(i => items[i].fill)) who.set(q, { P, t: T === undefined ? -1 : T, w: f[3] + g[1] }); }
  const seen = new Set(), list = []; for (const s of who.keys()) { if (seen.has(s)) continue; const cells = [s]; seen.add(s); for (let i = 0; i < cells.length; i++) for (const e of near8) { const n = cells[i] + e; if (who.has(n) && !seen.has(n)) { seen.add(n); cells.push(n); } }
    let bare = 0, mouth = 0, sum = 0; const by = new Map(), ids = new Set(); for (const q of cells) { const w = who.get(q); sum += Math.max(1, w.w); if (top[q] < 0) bare++; if (near4.some(e => !shut[q + e])) mouth++; w.P.forEach(i => ids.add(i)); by.set(w.t, (by.get(w.t) || 0) + 1); }
    const len = cells.length / (sum / cells.length) / k; if (cells.length < .12 * k * k || len < .7 || mouth / k > len / 2.5) continue; // 夾角尖端不算露縫
    const m = cells[cells.length >> 1]; list.push({ cells, len, open: bare > .05 * k * k && bare > cells.length * .15, at: [G.x0 + (m % W + .5) / k, G.y0 + (Math.floor(m / W) + .5) / k], ids: [...ids], who: new Map(cells.map(q => [q, who.get(q).t])), fix: [...by.keys()].some(t => t >= 0) }); }
  G.list = list; return G;
}
/** 圖形 t 補縫後的格子：往縫裡長，再伸進上層底下；不會蓋到別的下層，也不會往外凸 */
function gapGrow(G, t, L) {
  const { W, H, k, top } = G, M = gapRaster(G.items[t], G), was = M.slice(), all = new Set(L.flatMap(g => g.cells)), D = discOf(GAP.grow * k), low = .25 * k; let n = 0;
  for (const g of L) for (const [q, w] of g.who) { if (w !== t) continue; const x = q % W, y = (q - x) / W; for (const [u, v, l] of D) { const X2 = x + u, Y2 = y + v; if (X2 < 1 || Y2 < 1 || X2 >= W - 1 || Y2 >= H - 1) continue; const e = Y2 * W + X2; if (M[e]) continue; if (top[e] < 0 ? all.has(e) && l <= 2 : top[e] > t || l <= low) { M[e] = 1; n++; } } }
  return n ? { M, was } : null;
}
const gapDist = (p, P) => { let m = Infinity; for (let i = 0; i < P.length; i++) m = Math.min(m, segDist(p, P[i], P[(i + 1) % P.length])[0]); return m; };
/** 讓輪廓變成格子 M 的樣子：只換掉有變的那幾段，其他節點原封不動。形狀接不起來時回傳 null */
function gapRings(rings, M, G) {
  const { W, H, k } = G, C = S.trace(Uint8Array.from(M, v => v * 255), W, H, .6).map(P => { const Q = P.map(p => [(p[0] + .5) / k + G.x0, (p[1] + .5) / k + G.y0]); const R = S.resample([...Q, Q[0]], .1); R.pop(); return R; }).filter(P => P.length > 8), used = new Set(), out = rings.map(r => ({ ...r, nodes: r.nodes && structuredClone(r.nodes) })), sgn = P => Math.sign(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
  for (const P of C) {
    const n = P.length, own = P.map(p => { let b = 0, m = Infinity; rings.forEach((r, i) => { const d = gapDist(p, r.pts); if (d < m) { m = d; b = i; } }); return [b, m]; }), vote = new Map(); own.forEach(([i, d]) => vote.set(i, (vote.get(i) || 0) + (d < .08 ? 5 : 1))); const id = [...vote].sort((a, b) => b[1] - a[1])[0][0]; if (used.has(id)) return null; used.add(id);
    const r = out[id], off = own.map(([i, d]) => i !== id || d > .09 ? 1 : 0); for (let i = 0; i < n; i++) if (!off[i]) { let j = 0; while (j < n && !off[(i + j) % n]) j++; if (j < 5) for (let h = 0; h < j; h++) off[(i + h) % n] = 1; }
    if (off.reduce((s, v) => s + v, 0) > n * .4) { // 大半圈都變了：整圈重新整理，比一段一段接穩定
      r.nodes = fixArms(fitStroke([...P, P[0]], 12, 2, true), true); renode({}, r); if (sgn(r.pts) !== sgn(rings[id].pts)) { r.nodes = revNodes(r.nodes); renode({}, r); } continue; }
    const s = off.indexOf(0), runs = []; for (let i = 0; i < n; i++) if (off[(s + i) % n]) { let j = i; while (j < n && off[(s + j) % n]) j++; runs.push([s + i, s + j - 1]); i = j; }
    for (const [i, j] of runs) { let m = 0; const Q = []; for (let h = i - 2; h <= j + 2; h++) { Q.push(P[((h % n) + n) % n]); if (h >= i && h <= j) m = Math.max(m, own[h % n][1]); } if (m < .13) continue; if (!r.nodes) r.nodes = toNodes(r); const E = patchNodes(r.nodes, true, Q, .4, 12, 2, .25); if (!E) return null; r.nodes = E.slice(); renode({}, r); }
  }
  const keep = out.filter((r, i) => used.has(i)); if (!keep.length) return null; const T = gapRaster({ rings: keep, rule: 'evenodd' }, G); let bad = 0; for (let q = W + 1; q < T.length - W - 1; q++) if (T[q] !== M[q] && [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1].every(e => T[q + e] !== M[q + e])) bad++; return bad > 2 ? null : keep;
}

/* ---------- 接到畫面 ---------- */
let gapOn = false, gapKey = null, gapNow = null, gapPic = null;
function gapItems() {
  const L = []; for (const o of objs) { if (isOff(o) || o.bgq || o.baste || o.seq) continue; const e = { o };
    if (o.kind === 'fill') L.push({ ...e, rings: o.rings, rule: o.groups ? 'evenodd' : o.rule, fill: true, grow: !isLocked(o) && !o.text });
    else if (o.kind === 'column') for (const [a, b] of partsOf(o)) L.push({ ...e, rings: [S.columnRing(a.pts, b.pts, o.taper)], rule: 'nonzero' });
    else if (o.kind === 'line' && ['satinline', 'zigzag', 'estitch'].includes(S.resolveType(o))) { const thin = o.taper && S.resolveType(o) === 'satinline'; for (const r of o.rings) L.push(thin && !r.closed ? { ...e, rings: [S.taperRing(r.pts, o.taper, o.width)], rule: 'nonzero' } : { ...e, strokes: [r.closed ? [...r.pts, r.pts[0]] : r.pts], w: o.width }); } }
  return L.map(i => i.rings ? { ...i, rings: i.rings.map(r => r.pts ? r : { pts: r }) } : i);
}
const gapFind = () => { const L = gapItems(); return L.some(i => i.fill) && L.length > 1 ? gapScan(L) : { list: [], items: L }; };
function gapPaint(G) { if (!G.list.length) return null; const c = document.createElement('canvas'); c.width = G.W; c.height = G.H; const q = c.getContext('2d'), I = q.createImageData(G.W, G.H); for (const e of G.list) for (const i of e.cells) I.data.set(e.open ? [216, 0, 60, 255] : [255, 122, 0, 235], i * 4); q.putImageData(I, 0, 0); return c; }
const gapSync = () => { if (gapKey !== plan) { gapKey = plan; gapNow = gapFind(); gapPic = gapPaint(gapNow); } return gapNow; };
function drawGaps() {
  if (!drag) gapSync(); if (!gapPic || gapKey !== plan) return; const G = gapNow; g.save(); g.imageSmoothingEnabled = false; g.drawImage(gapPic, X(G.x0), Y(G.y0), G.W / G.k * zoom, G.H / G.k * zoom);
  g.lineWidth = 2; for (const e of G.list) { g.strokeStyle = e.open ? '#d8003c' : '#d96500'; g.beginPath(); g.arc(X(e.at[0]), Y(e.at[1]), 11, 0, 7); g.stroke(); } g.restore();
}
function gapSay(L) { const a = L.filter(e => e.open).length, b = L.length - a, c = L.filter(e => !e.fix).length; return L.length ? [a && `${a} 處露出布（紅色）`, b && `${b} 處剛好碰邊，繡完可能裂開（橘色）`].filter(Boolean).join('，') + (c ? `。其中 ${c} 處旁邊的色塊已鎖定或是文字，要自己處理` : '') : ''; }
function toggleGaps() { gapOn = !gapOn; $('vGap').setAttribute('aria-pressed', gapOn); gapKey = null; if (gapOn) { if (upto !== null) { stop(); upto = null; $('sim').value = plan.cmds.length; } const t = gapSay(gapSync().list); notes = [t ? `找到 ${t}。按「補露縫」可以自動補好；先選物件，就只補那個物件旁邊的。` : '沒有找到露縫。']; } else notes = []; drawStats(); draw(); }
function fixGaps() {
  const pick = new Set(selected()), mine = (G, e) => !pick.size || e.ids.some(i => pick.has(G.items[i].o)), first = gapFind(), todo = first.list.filter(e => mine(first, e)); if (!todo.length) return tell(pick.size && first.list.length ? '選取的物件旁邊沒有露縫。取消選取再按一次，可以補整個設計。' : '沒有找到露縫。'); if (!todo.some(e => e.fix)) return tell('露縫旁邊的色塊已鎖定或是文字，無法自動補。請先解鎖，文字要先「轉成圖形」。');
  const hit = new Set(), was = snap(), kept = [sel, [...more]]; let G = first; try { for (let round = 0; round < 3; round++) { const L = G.list.filter(e => e.fix && mine(G, e)); if (!L.length) break; const T = new Set(L.flatMap(e => [...e.who.values()])); T.delete(-1); let n = 0;
    for (const t of T) { const o = G.items[t].o, E = gapGrow(G, t, L); if (!E) continue; const type = S.resolveType(o), R = o.groups ? null : gapRings(o.rings, E.M, G); if (R) { if (o.rule !== 'evenodd' && R.length !== o.rings.length) o.rule = 'evenodd'; o.rings = R; } else { const q = Uint8Array.from(E.M, (v, i) => v && !E.was[i] ? 255 : 0), add = S.trace(q, G.W, G.H, .5).map(P => ({ closed: true, pts: P.map(p => [(p[0] + .5) / G.k + G.x0, (p[1] + .5) / G.k + G.y0]) })); if (!add.length || !setShape(o, bool([{ rings: o.rings, rule: o.groups ? 'evenodd' : o.rule }], [{ rings: add, rule: 'evenodd' }, ...add.map(r => ({ stroke: [...r.pts, r.pts[0]], w: .12, rings: [r] }))], 'source-over'))) continue; } if (S.resolveType(o) !== type) o.type = type; hit.add(o); n++; }
    if (!n) break; G = gapFind(); } } catch (e) { load(was); [sel] = kept; more = new Set(kept[1]); refresh(); throw e; } // 出錯就整個還原
  const left = G.list.filter(e => mine(G, e)).length; if (!hit.size) return tell('這幾處沒辦法自動補，請用「修線」把色塊邊緣往外拉。'); picked.clear(); notes = [`已補 ${Math.max(1, todo.length - left)} 處露縫，${hit.size} 個色塊往旁邊長了一點。${left ? `還有 ${left} 處沒補到，開著「找露縫」可以看到位置，請用「修線」調整。` : ''}`]; commit();
}
function initGaps() { ICON.gap = 'M3 3h5v14H3zM12 3h5v14h-5zM10 4v2M10 9v2M10 14v2'; ICON.gapfix = 'M3 3h7v14H3zM10 3h7v14h-7zM7 7l6 6M13 7l-6 6'; for (const [id, i, f] of [['vGap', 'gap', toggleGaps], ['gpGo', 'gapfix', fixGaps]]) { const b = $(id), t = b.textContent; b.replaceChildren(icon(ICON[i]), mk('span', { textContent: t })); b.onclick = () => { try { f(); } catch (e) { fail(e); } }; } }
