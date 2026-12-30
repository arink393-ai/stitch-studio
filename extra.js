'use strict';
/* 分頁功能列、線色盤、群組、陣列、平移外框、貼布、刺繡檔、密度檢查、列印 */
const ICON = {
  undo: 'M7 4L3 8l4 4M3 8h9a5 5 0 010 10H8', redo: 'M13 4l4 4-4 4M17 8H8a5 5 0 000 10h4', copy: 'M7 7h10v10H7zM4 13H3V3h10v1', cut: 'M5 3l9 11M15 3L6 14M5 17a2 2 0 100-4 2 2 0 000 4M15 17a2 2 0 100-4 2 2 0 000 4', paste: 'M5 4h10v13H5zM8 2h4v3H8z', dup: 'M3 3h9v9H3zM12 8h5v9H8v-5', del: 'M4 6h12M8 6V3h4v3M6 6l1 11h6l1-11',
  fh: 'M10 2v16M7 5L2 15h5zM13 5l5 10h-5z', fv: 'M2 10h16M5 7l10-5v5zM5 13l10 5v-5z', up: 'M10 17V4M5 9l5-5 5 5', down: 'M10 3v13M5 11l5 5 5-5', all: 'M3 3h14v14H3zM6 10l3 3 5-6', sort: 'M3 5h6M3 10h9M3 15h12M16 4v12M14 14l2 2 2-2',
  l: 'M3 2v16M6 5h10v4H6zM6 12h6v4H6z', c: 'M10 2v16M4 5h12v4H4zM6 12h8v4H6z', r: 'M17 2v16M4 5h10v4H4zM8 12h6v4H8z', t: 'M2 3h16M5 6h4v10H5zM12 6h4v6h-4z', m: 'M2 10h16M5 4h4v12H5zM12 6h4v8h-4z', b: 'M2 17h16M5 4h4v10H5zM12 8h4v6h-4z', dx: 'M3 3v14M17 3v14M8 6h4v8H8z', dy: 'M3 3h14M3 17h14M6 8h8v4H6z',
  grp: 'M2 2h4M2 2v4M18 2h-4M18 2v4M2 18h4M2 18v-4M18 18h-4M18 18v-4M6 6h5v5H6zM9 9h5v5H9z', ung: 'M3 3h6v6H3zM11 11h6v6h-6z', union: 'M3 3h9v5h5v9H8v-5H3z', minus: 'M3 3h9v5H8v4H3zM12 8h5v9H8v-5', and: 'M8 8h4v4H8zM3 3h9v9H3zM8 8h9v9H8z', hole: 'M3 3h14v14H3zM10 6.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7',
  open: 'M2 16V4h6l2 2h7v3M2 16l3-7h14l-3 7z', save: 'M3 3h11l3 3v11H3zM6 3v5h7V3M6 17v-6h8v6', imp: 'M10 3v9M6 8l4 4 4-4M3 14v3h14v-3', needle: 'M15 3L5 15M5 15l-2 2M13 3a2 2 0 013 3', print: 'M5 7V3h10v4M5 14H3V7h14v7h-2M5 11h10v6H5z', img: 'M3 4h14v12H3zM3 14l4-5 3 3 3-4 4 5', list: 'M7 5h10M7 10h10M7 15h10M3 5h1M3 10h1M3 15h1', heat: 'M10 2c1 4 5 5 5 10a5 5 0 01-10 0c0-3 2-3 2-6 2 1 3 2 3-4', dot: 'M4 16L16 4M4 16h.01M8 12h.01M12 8h.01M16 4h.01', ruler: 'M2 7h16v6H2zM5 7v3M8 7v2M11 7v3M14 7v2', grid: 'M3 3h14v14H3zM3 8h14M3 12.500h14M8 3v14M12.500 3v14', snap: 'M5 3v7a5 5 0 0010 0V3M5 6h3M12 6h3M8 3v7a2 2 0 004 0V3', out: 'M4 6l7-3 6 6-3 8-9-1z', off: 'M7 7h6v6H7zM3 3h14v14H3z', pad: 'M3 8l7-4 7 4-7 4zM3 12l7 4 7-4', appl: 'M4 4h12v12H4zM4 7l12 6', baste: 'M3 3h3M9 3h3M15 3h2v2M17 8v3M17 14v3h-3M11 17H8M5 17H3v-3M3 11V8', array: 'M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z', ring: 'M10 2h.01M16 6h.01M16 14h.01M10 18h.01M4 14h.01M4 6h.01M10 10h.01', wand: TOOLS.wand[2], erase: TOOLS.erase[2], move: TOOLS.hand[2], font: 'M4 17L10 3l6 14M6.500 12h7', add: 'M10 3v14M3 10h14', fx: 'M10 2l2 5 5 1-4 4 1 5-4-2-4 2 1-5-4-4 5-1z'
};
const icon = d => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
const val = (id, a, b, f) => { const e = $(id), v = lim(Number.isFinite(+e.value) && e.value !== '' ? +e.value : f, a, b); e.value = v; return v; };
const need = (n = 1) => { const L = selected().filter(o => !isLocked(o)); if (L.length >= n) return L; tell(n > 1 ? `請先選取 ${n} 個以上的物件（按住 Shift 點選，或拖曳框選）。` : '請先在畫布上選取物件。'); return null; };
const when = (n, f) => () => { if (need(n)) f(); };
const after = (o, N) => objs.splice(objs.indexOf(o) + 1, 0, ...N);
const born = o => { const n = { ...DEF, ...fabric(), id: uid++, ...o }; return n; };

/* ---------- 分頁 ---------- */
function showTab(t) { for (const b of $('tabs').children) { const on = b.dataset.t === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } for (const p of document.querySelectorAll('.rp')) p.hidden = p.dataset.tab !== t; $('panels').scrollLeft = 0; }
function dock(d) { for (const b of $('dkTabs').children) b.setAttribute('aria-selected', b.dataset.d === d); $('props').hidden = d !== 'props'; $('thread').hidden = d !== 'thread'; }

/* ---------- 群組與排列 ---------- */
let gseq = 1; const newGid = () => 'g' + Date.now().toString(36) + (gseq++);
/** 貼上或複製時，新的一組不可和原本那組綁在一起 */
function regroup(N) { const M = new Map(); for (const o of N) if (o.gid) { if (!M.has(o.gid)) M.set(o.gid, newGid()); o.gid = M.get(o.gid); } }
function group() { const L = need(2); if (!L) return; const g = newGid(); for (const o of L) o.gid = g; notes = ['已設成群組，點其中一個就會一起選取。要單獨修改請用「節點」工具，或先解散。']; commit(); }
function ungroup() { const L = need(); if (!L) return; for (const o of L) delete o.gid; sel = L[0].id; more.clear(); commit(); }
function copies(L, put) { const N = L.map(o => { const n = structuredClone(o); n.id = uid++; return n; }); regroup(N); put(N); return N; }
function arrayCopy() {
  const L = need(); if (!L) return; const r = val('arR', 1, 20, 2), c = val('arC', 1, 20, 3), gap = val('arG', -50, 100, 3), b = boxOf(L), N = []; if (r * c * L.length > 600) return tell('複製的數量太多，請減少列數或欄數。');
  for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) if (i || j) N.push(...copies(L, M => mapPts(M, p => [p[0] + i * (b.w + gap), p[1] + j * (b.h + gap)]))); after(L[L.length - 1], N); notes = [`共 ${r * c} 份。`]; commit(); fit();
}
function ringCopy() {
  const L = need(); if (!L) return; const n = val('cyN', 2, 36, 6), R = val('cyR', 0, 180, 30), b = boxOf(L), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2 + R, N = []; if (n * L.length > 600) return tell('複製的數量太多，請減少份數。');
  for (let i = 1; i < n; i++) N.push(...copies(L, M => rotateObjs(M, 360 * i / n, x, y))); after(L[L.length - 1], N); notes = [`共 ${n} 份，繞著原圖下方 ${R} mm 的圓心排列。`]; commit(); fit();
}

/* ---------- 平移外框、貼布、疏縫 ---------- */
function offsetObjs(asFill) {
  const L = need(); if (!L) return; const d = val('ofD', -20, 30, 2), n = asFill ? 1 : val('ofN', 1, 12, 1), A = L.flatMap(o => coverOf(o, 0).map(r => r)); if (!A.length) return tell('這個物件沒有可以平移的外形。請選色塊、文字、緞面柱或較寬的線條。'); if (!d) return tell('距離不可以是 0。');
  let R = null; for (const o of L) { const c = coverOf(o, 0); if (c.length) R = R ? bool([{ rings: R, rule: 'evenodd' }], [{ rings: c, rule: 'evenodd' }], 'source-over') : c; } const N = [];
  for (let i = 1; i <= n; i++) { const rings = S.offset(R, 'evenodd', d * i); if (!rings.length) break; N.push(born({ layer: L[0].layer, name: asFill ? '底襯' : `外框 ${d > 0 ? '+' : ''}${d * i} mm`, kind: asFill ? 'fill' : 'line', type: asFill ? 'tatami' : 'bean', rule: 'evenodd', color: asFill ? '#ffffff' : L[0].color, width: 2, rings })); }
  if (!N.length) return tell('往內縮太多，已經沒有剩下的範圍。'); if (asFill) objs.splice(Math.min(...L.map(o => objs.indexOf(o))), 0, ...N); else after(L[L.length - 1], N); sel = N[0].id; more = new Set(N.slice(1).map(o => o.id)); commit();
}
function applique() {
  const L = need(); if (!L) return; const o = L.find(o => o.kind === 'fill'); if (!o || L.length > 1) return tell('請選取一個色塊，做為貼布的形狀。'); const rings = o.rings.map(r => ({ ...structuredClone(r), closed: true })), C = ['#1565c0', '#ef6c00', '#2e7d32'].filter(c => c !== o.color), l = addLayer('貼布：' + o.name.slice(0, 20), layers.findIndex(l => l.id === o.layer) + 1).id, base = { layer: l, kind: 'line', trim: 'cut' };
  const inner = S.offset(o.rings, o.rule, -.6); objs.push(born({ ...base, name: '1 定位線（放布前）', type: 'run', runLen: 2.5, color: C[0], rings }), born({ ...base, name: '2 固定線（縫後剪邊）', type: 'bean', runLen: 2.5, color: C[1], rings: inner.length ? inner : structuredClone(rings) }), born({ ...base, name: '3 緞面包邊', type: 'satinline', width: 3.5, color: o.color, rings: structuredClone(rings) }));
  o.hidden = true; sel = objs[objs.length - 1].id; more.clear(); notes = ['貼布分三步：繡完定位線放上布片，繡完固定線把多餘的布剪掉，再繡包邊。三步用不同線色，機器才會停下來等你。原本的色塊已隱藏。']; commit();
}
function baste() {
  if (!objs.length) return tell('還沒有設計可以加疏縫框。'); const old = objs.find(o => o.baste); if (old) objs = objs.filter(o => o !== old); const b = box(), m = 5; const o = born({ layer: objs[0].layer, baste: true, name: '疏縫框', kind: 'line', type: 'run', runLen: 6, color: '#8a8a8a', rings: [{ closed: true, pts: [[b.x0 - m, b.y0 - m], [b.x1 + m, b.y0 - m], [b.x1 + m, b.y1 + m], [b.x0 - m, b.y1 + m]] }] }); o.layer = layers[0].id; objs.unshift(o); sel = o.id; more.clear(); notes = ['疏縫框會最先車，繡完後拆掉。']; commit();
}

/* ---------- 特殊針法的設定欄 ---------- */
function fancyProps(o, t, { field, pr, chk }) {
  if (['contour', 'circle', 'spiralfill', 'radial'].includes(t)) { pr('線距（mm，越小越密）', 'spacing', .3, 5, .05); pr('針長（mm）', 'len', 1.5, 7, .5); chk('打底針', 'underlay'); }
  if (t === 'fur') {
    pr('邊緣毛的長度（mm）', 'fringe', 0, 4, .25); pr('線距（mm，越小越密）', 'spacing', .3, 3, .02); pr('最長的針（mm）', 'len', 1.6, 6, .2); if (!(o.comb || []).length) pr('毛的方向（度）', 'angle', -180, 180, 15); if (o.sparse) pr('毛的多寡（0–1）', 'sparse', .05, 1, .05); else chk('底層（避免露布）', 'underlay');
    $('props').append(mk('div', { className: 'row' }, button('梳毛', '在色塊上順著毛的方向畫線，可以畫很多條', () => { const id = o.id; setTool('dir'); dirCurve = true; select(id); toolOpts(); draw(); }), ...((o.comb || []).length ? [button('清掉梳毛線', '', () => { delete o.comb; commit(); })] : []), ...(o.sparse ? [] : [button('加深淺毛', '疊上稀疏的深色毛和淺色毛，看起來更立體', () => addShades(o))])));
  }
  if (t === 'crossfill') pr('每格大小（mm）', 'cell', 1, 8, .25); if (t === 'stipple') { pr('線的間隔（mm）', 'cell', 1, 15, .5); pr('針長（mm）', 'runLen', 1, 4, .5); }
  if (t === 'motif' || t === 'motifline') { const s = mk('select'); for (const [k, [n]] of Object.entries(S.MOTIFS)) s.add(new Option(n, k)); s.value = o.motif; s.onchange = () => { o.motif = s.value; commit(); }; field('圖案', s, true); pr('圖案大小（mm）', 'cell', 2, 20, .5); if (t === 'motif') pr('角度（度）', 'angle', -180, 180, 15); }
  if (t === 'hair') { pr('毛的長度（mm）', 'fringe', .8, 4, .25); pr('毛的間隔（mm，越小越密）', 'spacing', .5, 5, .1); pr('毛往外張開（度，正負是兩側）', 'lean', -90, 90, 5); $('props').append(mk('div', { className: 'row' }, button('毛換另一側', '毛從線的另一邊長出來', () => { o.lean = -(o.lean ?? -15); commit(); }), button('加深淺毛', '疊上深色毛和淺色毛，看起來更立體', () => addShades(o)))); }
  if (t === 'stem') pr('寬度（mm）', 'width', .5, 5, .25); if (t === 'candle') pr('結粒間隔（mm）', 'cell', 1.5, 15, .5);
}

/** 改成毛邊時給合適的起始值 */
function hairStart(o) { if (o.type !== 'hair' || Number.isFinite(o.lean)) return; o.fringe = 2.5; o.lean = -15; o.spacing = Math.max(.9, o.spacing); }
/** 在毛流色塊上疊稀疏的深、淺兩層毛 */
function addShades(o) { const at = objs.indexOf(o), tone = k => '#' + [1, 3, 5].map(i => { const v = parseInt(o.color.substr(i, 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0'); }).join(''), mk1 = (name, k, sparse, seed) => ({ ...structuredClone(o), id: uid++, name: `${o.name}・${name}`, color: tone(k), seed, ...(o.type === 'hair' ? { spacing: Math.min(5, o.spacing * 1.6) } : { sparse, underlay: false, fringe: Math.min(4, (o.fringe ?? 1) * .8) }) }); objs.splice(at + 1, 0, mk1('深毛', -.28, .2, 31), mk1('淺毛', .38, .2, 47)); commit(); }
/* ---------- 線色盤 ---------- */
function setInk(c) { const L = selected(); if (L.length) { for (const o of L) if (!isLocked(o)) o.color = c; commit(); } else { ink = c; autoInk = false; toolOpts(); drawPal(); } }
function drawPal() { const c = (cur() ? cur().color : ink).toLowerCase(); let hit = 0; [...$('pal').children].forEach((b, i) => { const on = b.dataset.c === c; if (on) hit = i + 1; b.setAttribute('aria-pressed', on); }); const k = S.pecIndex([c])[0]; $('palNow').textContent = `目前 ${c}` + (hit ? `，Brother 色票 ${hit}` : `，匯出 PES 時會用最接近的 Brother 色票 ${k}`); }

/* ---------- 開啟刺繡檔 ---------- */
/** PE-Design 的文字只記字型名稱：有安裝就用原字型，沒有就換成相近的字型 */
function pesText(t, fit, arch) { // fit：舊版內建字型，依原本外框的寬度決定大小；arch：拱形文字的半徑
  const list = TextTool.available().map(f => f[0]), has = t.font && TextTool.usable(t), font = has ? t.font : list.includes('Arial') ? 'Arial' : list[0]; let q = { ...t, font }, note = has ? '' : `文字用的字型${t.font ? `「${t.font}」` : '（PE-Design 內建）'}這台電腦沒有，先改用 ${font}，可在右側換字型`;
  try { let R = TextTool.build(q); if (fit) { const b = S.bbox(R.rings), k = Math.min(fit[0] / (b.w || 1), 1.3 * fit[1] / (b.h || 1)); q = { ...q, size: Math.max(3, +(q.size * k).toFixed(2)) }; R = TextTool.build(q); } if (arch) { const b = S.bbox(R.rings); q = { ...q, arc: lim(Math.round(b.w / arch * 180 / Math.PI), -330, 330) }; R = TextTool.build(q); } return { ...R, t: q, note }; } catch (e) { return null; }
}
/** 有可編輯物件時回傳 { objs, notes }，沒有則回傳 null（只有針跡） */
function pesObjects(B) {
  let d; try { d = PesObjects.parse(B); } catch (e) { return null; } if (!d || !d.list.some(o => o.t !== 'raw')) return null;
  const R = PesObjects.convert(d, { text: pesText, pec: i => '#' + (S.PEC[(i || 1) - 1] || '333333') }); if (!R.objs.length) return null; if (d.left) R.notes.unshift(`檔案有 ${d.total} 個物件，只讀懂前 ${d.list.length} 個`); return { ...R, part: !!d.left, ver: d.ver };
}
function openStitches(buf, name) {
  const ext = name.split('.').pop().toLowerCase(), E = ext === 'pes' ? pesObjects(buf) : null; let B; try { B = S.readStitches(buf, ext); } catch (e) { if (!E) throw e; B = []; } fresh(); const title = name.replace(/\.[^.]+$/, '').slice(0, 24), mid = R => { const b = S.bbox(R); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }, P = B.flatMap(b => b.runs.flat());
  const raw = l => { const c = mid([{ pts: P }]); B.forEach((k, i) => objs.push(born({ layer: l, name: `第 ${i + 1} 色`, kind: 'manual', type: 'raw', seq: true, underlay: false, color: k.color, rings: k.runs.map(r => ({ closed: false, pts: r.map(p => [+(p[0] - c[0]).toFixed(2), +(p[1] - c[1]).toFixed(2)]) })) }))); };
  const take = l => { actL = l; pickL = 'layer'; sel = null; more.clear(); for (const o of objs.filter(o => o.layer === l)) sel ? more.add(o.id) : sel = o.id; };
  if (!E) { const l = addLayer(title).id; raw(l); take(l); notes = [`已把刺繡檔加進設計：${P.length.toLocaleString()} 針、${B.length} 個線色。${ext === 'pes' ? '這個 PES 只存了針跡，沒有可編輯的物件。' : '刺繡檔只有針點，'}可以移動、換色、用節點工具逐針修改；放大縮小會改變疏密，建議不超過一成。` + (ext === 'pes' || ext === 'pec' ? '' : '這種格式不記錄線色，請自行指定。')]; commit(); return fit(); }
  /* 物件用自己的針跡外框對齊原始針跡，兩層才會重疊在同一位置 */
  const made = S.build(E.objs.map((o, i) => born({ ...o, id: 9e6 + i }))), c = [(made.box.x0 + made.box.x1) / 2, (made.box.y0 + made.box.y1) / 2], mv = p => { p[0] = +(p[0] - c[0]).toFixed(3); p[1] = +(p[1] - c[1]).toFixed(3); }; for (const o of E.objs) for (const r of o.rings) { r.pts.forEach(mv); (r.nodes || []).forEach(mv); }
  if (P.length) { const l = addLayer(title + '（原始針跡）', undefined, { hidden: !E.part }).id; raw(l); } const l = addLayer(title + '（可編輯）', undefined, { hidden: E.part }).id; for (const o of E.objs) objs.push(born({ ...o, layer: l })); take(l);
  notes = [`讀到 PE-Design 的可編輯物件 ${E.objs.length} 個，可以改形狀、針法、線色和順序。針跡是重新產生的，和原檔會有些微差異；` + (E.part ? '因為沒有全部讀懂，目前先顯示「原始針跡」圖層，「可編輯」圖層是隱藏的。兩層不要同時顯示，否則會重複車縫。' : P.length ? '原檔針跡放在隱藏的「原始針跡」圖層，可打開來對照，但不要兩層一起匯出。' : ''), ...E.notes.map(n => n + '。')]; commit(); fit();
}

/* ---------- 密度檢查 ---------- */
window.nowPlan = () => plan;
let densOn = false, densKey = null, dens = null;
function density() { // 每 1 mm 方格內線的總長 × 線寬 0.4 = 疊了幾層
  const M = new Map(); let p = null; for (const c of plan.cmds) { if (c.c === S.STITCH && p && p.c !== S.TRIM && p.c !== S.COLOR) { const l = Math.hypot(c.x - p.x, c.y - p.y), n = Math.max(1, Math.ceil(l / .25)); for (let i = 0; i < n; i++) { const t = (i + .5) / n, k = Math.floor(p.x + (c.x - p.x) * t) + ',' + Math.floor(p.y + (c.y - p.y) * t); M.set(k, (M.get(k) || 0) + l / n * .4); } } p = c; } return M;
}
function drawDensity() { if (densKey !== plan) { densKey = plan; dens = density(); } for (const [k, v] of dens) { if (v < 3) continue; const [x, y] = k.split(',').map(Number); g.fillStyle = v < 4 ? '#ffb300b0' : v < 5.5 ? '#f4511ec8' : '#b71c1cdd'; g.fillRect(X(x), Y(y), zoom + .5, zoom + .5); } }
function toggleDens() { densOn = !densOn; $('vDens').setAttribute('aria-pressed', densOn); densKey = null; if (densOn) { const V = [...density().values()], hot = V.filter(v => v >= 4).length; notes = [hot ? `有 ${hot} 平方公厘疊得比較厚（橘紅色與深紅色）。可以用「編排」的「鏤空下層」減少厚度，或把線距加大。` : '沒有疊得太厚的地方。']; } else notes = []; drawStats(); draw(); }

/* ---------- 圖片與列印 ---------- */
function picture(k, plan = window.nowPlan()) { // k：每公釐像素
  const b = plan.box, m = 3, c = document.createElement('canvas'); c.width = Math.ceil((b.w + 2 * m) * k); c.height = Math.ceil((b.h + 2 * m) * k); const q = c.getContext('2d'); q.fillStyle = $('bg').value; q.fillRect(0, 0, c.width, c.height); q.lineCap = 'round'; let ci = 0, p = null;
  for (const w of [0]) for (const s of plan.cmds) { if (s.c === S.COLOR) ci++; if (s.c === S.STITCH && p) for (const [f, z] of [[.78, .42], [1.02, .28]]) { q.strokeStyle = shade(plan.colors[ci], f); q.lineWidth = z * k; q.beginPath(); q.moveTo((p.x - b.x0 + m) * k, (p.y - b.y0 + m) * k); q.lineTo((s.x - b.x0 + m) * k, (s.y - b.y0 + m) * k); q.stroke(); } p = s; } return { c, w: b.w + 2 * m, h: b.h + 2 * m };
}
function savePng() { const P = picture(Math.min(16, 4000 / Math.max(plan.box.w, plan.box.h, 1))); P.c.toBlob(b => dl(b, '.png', 'image/png')); }
function sheet() {
  const P = picture(8), T = $('sheet'), im = mk('img', { src: P.c.toDataURL('image/png'), alt: '' }), cnt = plan.colors.map(() => 0), ix = S.pecIndex(plan.colors); let n = 0; for (const s of plan.cmds) if (s.c === S.COLOR) n++; else if (s.c === S.STITCH) cnt[n]++; im.style.width = P.w + 'mm'; im.style.height = P.h + 'mm';
  const t = mk('table', {}, mk('tr', {}, ...['順序', '線色', '色碼', 'Brother 色票', '針數'].map(x => mk('th', { textContent: x }))), ...plan.colors.map((c, i) => { const s = mk('i'); s.style.background = c; return mk('tr', {}, mk('td', { textContent: i + 1 }), mk('td', {}, s), mk('td', { textContent: c }), mk('td', { textContent: ix[i] }), mk('td', { textContent: cnt[i] })); })); T.replaceChildren(mk('h2', { textContent: `${$('name').value}　${plan.box.w.toFixed(1)} × ${plan.box.h.toFixed(1)} mm` }), im, t); return im;
}
async function printSheet() { const im = sheet(); try { await im.decode(); } catch (e) { /* 仍可列印 */ } if (plan.box.w > 180 || plan.box.h > 230) tell('設計比 A4 紙大，列印時會被裁切。'); window.print(); }

/* ---------- 批次姓名 ---------- */
function nameFiles(o, names) { // 每個名字各做一份檔案內容，不改動目前的設計
  const old = objs, keep = plan; try { return names.map(s => { const t = { ...o.text, s }, b = S.bbox(o.rings), n = TextTool.build(t), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, q = { ...o, ...n, rings: n.rings.map(r => ({ ...r, pts: r.pts.map(p => [p[0] + x, p[1] + y]) })) }; objs = old.map(e => e === o ? q : e); const p = S.build(objs.filter(e => !isOff(e)), { autoTrim: cut.on, trimAt: cut.at, bare: cut.bare }), f = $('fmt').value; return { s, data: S['to' + f](p, 'NAME'), ext: '.' + f.toLowerCase(), box: p.box }; }); } finally { objs = old; plan = keep; }
}
async function batchNames() {
  const o = selected().find(o => o.text); if (!o) return tell('請先選取一個文字物件，它的字型、大小、弧度會套用到每個名字。'); const L = [...new Set($('nm').value.split('\n').map(s => s.trim()).filter(Boolean))]; if (!L.length) return tell('請先輸入名單，一行一個名字。'); if (L.length > 60) return tell('一次最多 60 個名字。');
  try { const F = nameFiles(o, L), [w, h] = hoop(), big = F.filter(f => f.box.w > w || f.box.h > h).map(f => f.s), base = $('name').value; for (const f of F) { $('name').value = `${base}-${f.s}`; dl(f.data, f.ext, 'application/octet-stream'); $('name').value = base; await new Promise(r => setTimeout(r, 350)); } tell(`已匯出 ${F.length} 個檔案。` + (big.length ? `超出繡框：${big.join('、')}。` : '') + '瀏覽器若詢問是否允許下載多個檔案，請按允許。'); } catch (e) { fail(e); }
}

/* ---------- 啟動 ---------- */
function initExtra() {
  const cmds = (k, L) => document.querySelector(`[data-cmds=${k}]`).append(...L.map(([t, i, f, h]) => { const b = button('', h || '', f); b.append(icon(ICON[i]), t); return b; })), put = (id, i) => { const b = $(id), t = b.textContent; b.replaceChildren(icon(ICON[i]), mk('span', { textContent: t })); };
  cmds('clip', [['複製', 'copy', when(1, () => { clipObjs = structuredClone(selected()); tell('已複製，按「貼上」放進設計。'); })], ['剪下', 'cut', when(1, () => { clipObjs = structuredClone(selected()); del(); })], ['貼上', 'paste', () => clipObjs.length ? paste(clipObjs, 6) : tell('還沒有複製任何物件。')], ['再製', 'dup', when(1, dup)], ['刪除', 'del', when(1, del)], ['全選', 'all', () => { sel = null; more.clear(); for (const o of objs) if (!isLocked(o) && !isOff(o)) sel ? more.add(o.id) : sel = o.id; redraw(); }], ['左右翻轉', 'fh', when(1, () => mirror(true))], ['上下翻轉', 'fv', when(1, () => mirror(false))]]);
  cmds('seq', [['提前車縫', 'up', when(1, () => order(-1))], ['延後車縫', 'down', when(1, () => order(1))], ['同色排在一起', 'sort', () => $('bSort').click()]]);
  cmds('align', [['靠左', 'l'], ['水平置中', 'c'], ['靠右', 'r'], ['靠上', 't'], ['垂直置中', 'm'], ['靠下', 'b'], ['水平均分', 'dx'], ['垂直均分', 'dy']].map(([t, k]) => [t, k, when(k[0] === 'd' ? 3 : 2, () => align(k))]));
  cmds('group', [['設成群組', 'grp', group], ['解散群組', 'ung', ungroup]]);
  cmds('bool', [['合併成一塊', 'union', when(2, () => combine('union'))], ['用上層挖空下層', 'minus', when(2, () => combine('minus'))], ['只留重疊處', 'and', when(2, () => combine('and'))], ['鏤空下層', 'hole', when(1, () => knockout(false)), '挖掉被選取圖形蓋住的部分，減少厚度'], ['當成洞挖掉', 'hole', when(1, () => knockout(true)), '照選取的形狀挖穿下方色塊，並移除這個圖形'], ['藏線', 'minus', when(1, tuckLines), '後面圖形的線穿過選取的圖形時，把裡面那段剪掉；眼睛、嘴巴這種完全在裡面的線會留著']]);
  for (const [id, i] of Object.entries({ bOpen: 'open', bSave: 'save', bStitch: 'needle', bImport: 'imp', bPrint: 'print', bPng: 'img', bChart: 'list', bUndo: 'undo', bRedo: 'redo', vDens: 'heat', vPts: 'dot', vRule: 'ruler', vGrid: 'grid', vSnap: 'snap', vOut: 'out', ofLine: 'off', ofFill: 'pad', apGo: 'appl', bsGo: 'baste', arGo: 'array', cyGo: 'ring', rFig: 'pad', rBack: 'undo', rWand: 'wand', rErase: 'erase', rMove: 'move', rDel: 'del', bFont: 'font', nmGo: 'needle' })) put(id, i);
  for (const [id, f] of [['ofLine', () => offsetObjs(false)], ['ofFill', () => offsetObjs(true)], ['apGo', applique], ['bsGo', baste], ['arGo', arrayCopy], ['cyGo', ringCopy], ['vDens', toggleDens], ['bPng', savePng], ['bPrint', printSheet], ['nmGo', batchNames]]) $(id).onclick = () => { try { f(); } catch (e) { fail(e); } };
  for (const p of document.querySelectorAll('.rp')) { const t = p.dataset.tab, b = button(t, '', () => showTab(t)); b.setAttribute('role', 'tab'); b.dataset.t = t; $('tabs').append(b); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-label', t); }
  $('tabs').onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const B = [...$('tabs').children], n = B[(B.indexOf(document.activeElement) + d + B.length) % B.length]; n.click(); n.focus(); };
  for (const b of $('dkTabs').children) b.onclick = () => dock(b.dataset.d); S.PEC.forEach((c, i) => { const b = button('', `Brother 色票 ${i + 1}`, () => setInk('#' + c)); b.dataset.c = '#' + c; b.style.background = '#' + c; $('pal').append(b); }); showTab('常用'); dock('props');
}
