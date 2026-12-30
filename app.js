'use strict';
const $ = id => document.getElementById(id), S = Stitch, KEY = 'stitchstudio.project';
const NS = 'http://www.w3.org/2000/svg';
const DEF = { type: 'auto', rule: 'nonzero', angle: 45, angleAuto: true, spacing: .4, len: 4, runLen: 2.5, pull: .2, underlay: true, width: 3, fx: '', fxTwo: true, fxColor: '#ffffff', fxSize: 4, fxGap: 4, fxAngle: 0, trim: 'auto', dir: '', start: null, lock: false, cell: 3, motif: 'flower' };
const FXDEF = { gradient: { fxTwo: true, fxAngle: 90 }, dots: { fxTwo: true, fxSize: 4, fxGap: 4, fxAngle: 0 }, stripe: { fxTwo: true, fxSize: 3, fxGap: 3, fxAngle: 45 }, check: { fxTwo: false, fxSize: 5, fxGap: 5, fxAngle: 0 }, lace: { fxTwo: false, fxSize: 4, fxAngle: 0 } };
const FAB = { '棉布／帆布': [.4, .2], '丹寧／厚布': [.4, .15], 'T恤／針織': [.42, .35], '毛巾／刷毛': [.36, .4], '薄紗／輕薄布': [.5, .15] };
const TYPES = { fill: { auto: '自動判斷', tatami: '平針填滿（大面積）', satinfill: '緞面填滿（窄形）', satinline: '緞面外框', bean: '三重線外框', run: '單線外框', zigzag: '鋸齒外框', estitch: 'E 字針外框（貼布）', ...S.FILLS }, line: { auto: '自動判斷', satinline: '緞面線', bean: '三重線', run: '單線', zigzag: '鋸齒線', estitch: 'E 字針', ...S.LINES }, column: { column: '緞面柱' }, manual: { raw: '逐針' }, photo: { raw: '照片線條' } };
const SHAPES = { circle: '圓形', oval: '橢圓', triangle: '三角形', rounded: '圓角方形', square: '方形', polygon: '多邊形', star: '星形', heart: '愛心', flower: '花形', ring: '圓環', moon: '月亮', mandala: '曼陀羅', spiral: '螺旋', wave: '波浪', arrow: '箭頭', plus: '十字', leaf: '葉子', drop: '水滴', cloud: '雲朵' };
const PAL = ['#c62828', '#1565c0', '#f4b400', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f', '#37474f'];
const TXT = { s: '', font: 'PingFang TC', size: 20, bold: true, space: 0, arc: 0, vert: false, rot: 0 };
const CUT = { on: true, at: 3, bare: true }; let cut = { ...CUT };
let objs = [], sel = null, uid = 1, plan = S.build([]), upto = null, showPts = false, notes = [], past = [], future = [];
let zoom = 4, ox = 0, oy = 0, pen = null, mouse = null, playing = 0;
const cv = $('cv'), g = cv.getContext('2d'), cur = () => objs.find(o => o.id === sel);

/* ---------- 狀態 ---------- */
const snap = () => JSON.stringify({ v: 1, name: $('name').value, hoop: $('hoop').value, bg: $('bg').value, ...(ref && { refk: ref.key, mask: ref.rle || '' }), cut, layers, ...usedMotifs(), objs });
let last = '', demo = false, ref = null;
const fresh = () => { if (demo) { objs = []; layers = []; sel = null; demo = false; regen(); } }; // 開始做自己的設計時移除示範
function commit() { demo = false; tidyLayers(); const s = snap(); if (s !== last) { if (last) past.push(last); trimPast(); future = []; last = s; } save(s); refresh(); }
/** 復原最多 60 步；大設計另外限制總量，免得佔滿記憶體 */
function trimPast() { if (past.length > 60) past.shift(); let n = 0, i = past.length; while (i > 0 && (n += past[i - 1].length) < 5e7) i--; if (i > 0) past.splice(0, Math.min(i, Math.max(0, past.length - 5))); }
/* 自動儲存：平常放 localStorage；超過它的上限（約 5 MB）就改放 IndexedDB，localStorage 只留記號 */
const BIG = '@big', turn = {}; let saveOK = true, twin = false;
const big = { db: null, open() { return this.db = this.db || new Promise((ok, no) => { const r = indexedDB.open('stitchstudio-auto', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }, async run(m, f) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction('kv', m), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); }, get(k) { return this.run('readonly', s => s.get(k)); }, put(k, v) { return this.run('readwrite', s => s.put(v, k)); }, del(k) { return this.run('readwrite', s => s.delete(k)); } };
const savedAs = ok => { if (ok !== saveOK) { saveOK = ok; drawStats(); } };
function keep(k, v) {
  const n = turn[k] = (turn[k] || 0) + 1; let was = null;
  try { was = localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); savedAs(true); if (was === BIG) big.del(k).catch(() => {}); return; } catch (e) { /* 太大，改放 IndexedDB */ }
  big.put(k, v).then(() => { if (turn[k] === n) { localStorage.setItem(k, BIG); savedAs(true); } }).catch(() => { if (turn[k] === n) savedAs(false); });
}
const kept = k => { const s = localStorage.getItem(k); return s === BIG ? big.get(k) : s; };
addEventListener('storage', e => { if (e.key === KEY && e.newValue && !twin) { twin = true; drawStats(); } });
const save = s => keep(KEY, s);
function load(s) {
  const d = JSON.parse(s); if (!d || !Array.isArray(d.objs)) throw new Error('不是針跡工坊的專案檔');
  const num = (v, f) => Number.isFinite(+v) ? +v : f; readMotifs(d.motifs);
  const list = d.objs.map((o, i) => {
    if (!Array.isArray(o.rings) || !o.rings.every(r => Array.isArray(r.pts) && r.pts.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1])))) throw new Error('專案檔的圖形資料損壞');
    const pair = o.kind === 'column' && o.rings.length > 1 && o.rings.length % 2 === 0 && o.rings.every((r, i) => r.pts.length > 1 && r.pts.length === o.rings[i ^ 1].pts.length), kind = ['line', 'photo', 'manual'].includes(o.kind) || pair ? o.kind : 'fill', pt = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
    const g = Array.isArray(o.groups) && o.groups.every(n => Number.isInteger(n) && n > 0) && o.groups.reduce((a, b) => a + b, 0) === o.rings.length ? o.groups : null, q = g && o.text;
    const text = q && typeof q.s === 'string' ? { s: q.s.slice(0, 200), font: String(q.font || TXT.font), size: lim(num(q.size, 20), 3, 200), bold: !!q.bold, space: lim(num(q.space, 0), -5, 30), arc: lim(num(q.arc, 0), -330, 330), vert: !!q.vert, rot: num(q.rot, 0) } : null;
    const old = Array.isArray(o.nodes) && o.nodes.length > 1 && o.nodes.every(pt) && o.rings.length === 1 && o.nodes.map(p => [p[0], p[1], o.smooth ? 1 : 0]); // 舊版專案的節點
    let rings = o.rings.map(r => { const N = old || (Array.isArray(r.nodes) && r.nodes.length > 1 && r.nodes.every(pt) ? r.nodes.map(p => [p[0], p[1], p[2] ? 1 : 0, ...(kind !== 'column' && p.length === 7 && p.slice(3).every(Number.isFinite) ? p.slice(3) : [])]) : null); return { closed: !!r.closed, pts: r.pts.map(p => [p[0], p[1]]), ...(N && { nodes: N }) }; }); if (pair && rings.some((r, i) => (r.nodes || []).length !== (rings[i ^ 1].nodes || []).length)) rings = rings.map(({ closed, pts }) => ({ closed, pts }));
    return { ...DEF, ...(g && { groups: g }), ...(text && { text }), ...(g && o.mixed && { mixed: true }), ...(o.auto && { auto: true }), id: Number.isInteger(o.id) && o.id > 0 && d.objs.findIndex(q => q.id === o.id) === i ? o.id : 100000 + i, name: String(o.name || '圖形'), layer: o.layer, kind, hidden: !!o.hidden, lock: !!o.lock, start: pt(o.start) ? [o.start[0], o.start[1]] : null, dir: ['f', 'r'].includes(o.dir) ? o.dir : '', trim: ['cut', 'keep', 'run'].includes(o.trim) ? o.trim : 'auto', rings, color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#333333', type: TYPES[kind][o.type] ? o.type : kind === 'photo' || kind === 'manual' ? 'raw' : kind === 'column' ? kind : 'auto', rule: o.rule === 'evenodd' ? 'evenodd' : 'nonzero', underlay: !!o.underlay, ...(o.edge && { edge: true }), ...(o.apart && { apart: true }), angleAuto: o.angleAuto !== false,
      angle: num(o.angle, 45), spacing: lim(num(o.spacing, .4), .25, 5), len: lim(num(o.len, 4), 1.5, 7), runLen: lim(num(o.runLen, 2.5), .4, 7), pull: lim(num(o.pull, .2), 0, 1), width: lim(num(o.width, 3), .1, 30), ...(typeof o.taper === 'string' && Object.hasOwn(S.ENDS, o.taper) && { taper: o.taper }),
      cell: lim(num(o.cell, 3), 1, 20), motif: S.MOTIFS[o.motif] ? o.motif : 'flower', ...(o.gid && { gid: String(o.gid).slice(0, 30) }), ...(o.seq && { seq: true }), ...(o.trapped && { trapped: true }), ...(o.baste && { baste: true }), ...(o.bgq && { bgq: true }), ...(kind === 'fill' && Array.isArray(o.guide) && o.guide.length > 1 && o.guide.length <= 80 && o.guide.every(pt) && { guide: o.guide.map(p => [p[0], p[1]]) }), ...(kind === 'fill' && Array.isArray(o.comb) && { comb: o.comb.filter(L => Array.isArray(L) && L.length > 1 && L.length <= 80 && L.every(pt)).slice(0, 60).map(L => L.map(p => [p[0], p[1]])) }), ...(Number.isFinite(o.fringe) && { fringe: lim(o.fringe, 0, 4) }), ...(o.sparse > 0 && { sparse: lim(num(o.sparse, .25), .05, 1) }), ...(Number.isFinite(o.lean) && { lean: lim(o.lean, -90, 90) }), ...(Number.isInteger(o.seed) && { seed: o.seed }), fx: S.FX[o.fx] ? o.fx : '', fxTwo: o.fxTwo !== false, fxColor: /^#[0-9a-f]{6}$/i.test(o.fxColor) ? o.fxColor : '#ffffff', fxSize: lim(num(o.fxSize, 4), .8, 60), fxGap: lim(num(o.fxGap, 4), .8, 60), fxAngle: num(o.fxAngle, 0) };
  });
  const u = d.cut || {}; cut = { on: u.on !== false, at: lim(num(u.at, 3), 1, 20), bare: u.bare !== false }; $('ctOn').checked = cut.on; $('ctAt').value = cut.at; $('ctBare').checked = cut.bare;
  objs = list; readLayers(d); tidyLayers(); uid = Math.max(uid, ...objs.map(o => o.id + 1)); $('name').value = d.name || 'design'; if (d.hoop) setHoop(String(d.hoop)); if (/^#[0-9a-f]{6}$/i.test(d.bg)) $('bg').value = d.bg;
  if (ref && d.refk === ref.key && (d.mask || '') !== ref.rle) { setMask(d.mask || ''); saveRef(); }
  if (!cur()) sel = null; for (const i of [...more]) if (!objs.some(o => o.id === i)) more.delete(i); picked.clear();
}
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
function step(from, to) { if (!from.length) return; to.push(last); last = from.pop(); const keep = sel, m = [...more]; load(last); sel = objs.some(o => o.id === keep) ? keep : null; more = new Set(m.filter(i => objs.some(o => o.id === i))); last = snap(); save(last); refresh(); }
function regen() { stop(); plan = S.build(objs.filter(o => !isOff(o)), { autoTrim: cut.on, trimAt: cut.at, bare: cut.bare }); upto = null; $('sim').max = plan.cmds.length; $('sim').value = plan.cmds.length; }
function refresh() { regen(); drawList(); drawProps(); drawStats(); draw(); }
function add(o) { const n = { ...DEF, ...fabric(), id: uid++, layer: o.layer || drawLayer().id, ...o }; objs.push(n); sel = n.id; more.clear(); picked.clear(); return n; }
const fabric = () => { const f = FAB[$('fabric').value]; return { spacing: f[0], pull: f[1] }; };
const box = () => S.bbox(objs.flatMap(o => o.rings));
function mapPts(list, f) { for (const o of list) { for (const r of o.rings) { r.pts = r.pts.map(f); if (r.nodes) r.nodes = r.nodes.map(p => { const q = f(p), n = [...q, p[2]]; if (p.length > 3) for (const k of [3, 5]) { const h = f([p[0] + p[k], p[1] + p[k + 1]]); n.push(h[0] - q[0], h[1] - q[1]); } return n; }); } if (o.start) o.start = f(o.start); if (o.guide) o.guide = o.guide.map(f); if (o.comb) o.comb = o.comb.map(L => L.map(f)); } }
function scale(list, k, cx, cy) { mapPts(list, p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]); for (const o of list) { o.width = lim(o.width * k, .1, 30); if (o.fx) { o.fxSize = lim(o.fxSize * k, .8, 60); o.fxGap = lim(o.fxGap * k, .8, 60); } if (o.text) { o.text.size *= k; o.text.space *= k; } } }

/* ---------- 花樣效果 ---------- */
const mixWhite = h => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.substr(i, 2), 16) * .25 + 255 * .75).toString(16).padStart(2, '0')).join('');
function setFx(k) {
  const o = cur(); notes = []; if (!o || o.kind !== 'fill') { notes = ['請先在畫布上點選一個色塊或文字，再套用花樣。']; return drawStats(); }
  if (k && k !== o.fx) { Object.assign(o, FXDEF[k]); if (o.fxColor === '#ffffff' || o.fxColor === o.color) o.fxColor = mixWhite(o.color); } o.fx = k; commit();
}

/* ---------- 底圖與照片 ---------- */
let moveRef = false; // {src,img,px,W,H,x,y,w,op,show}：x,y 為中心（mm），w 為寬（mm）
const refH = () => ref.w * ref.H / ref.W, refData = () => ref && { src: ref.src, x: ref.x, y: ref.y, w: ref.w, op: ref.op, show: ref.show, mask: ref.rle || '', ...(ref.comb.length && { comb: ref.comb }) };
function saveRef() { keep(KEY + '.ref', ref ? JSON.stringify(refData()) : null); }
async function setRef(d) {
  ref = null; setMove(false);
  if (d && /^data:image\/(png|jpeg|webp);base64,/.test(d.src)) {
    const img = new Image(); img.src = d.src; await img.decode(); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0);
    const n = (v, f) => Number.isFinite(v) ? v : f; ref = { src: d.src, img, W: c.width, H: c.height, px: q.getImageData(0, 0, c.width, c.height).data, x: n(d.x, 0), y: n(d.y, 0), w: lim(n(d.w, 80), 5, 400), op: lim(n(d.op, .7), .1, 1), show: d.show !== false, key: `${c.width}x${c.height}:${d.src.length}`, rle: '', comb: Array.isArray(d.comb) ? d.comb.filter(L => Array.isArray(L) && L.length > 1 && L.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) : [] }; ref.orig = ref.px; ref.cvs = c; if (typeof d.mask === 'string' && d.mask) setMask(d.mask); wsel = null;
  }
  saveRef(); drawRef();
}
async function loadImage(f) {
  const wasDemo = demo;
  const u = URL.createObjectURL(f), img = new Image(); img.src = u;
  try { await img.decode(); } catch (e) { throw new Error('這張圖片無法讀取。iPhone 的 HEIC 照片請先轉存成 JPG。'); } finally { URL.revokeObjectURL(u); }
  const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(img, 0, 0, c.width, c.height);
  const a = q.getImageData(0, 0, c.width, c.height).data; let clear = false; for (let i = 3; i < a.length; i += 4) if (a[i] < 250) { clear = true; break; }
  if (wasDemo) { fresh(); commit(); }
  const [hw, hh] = hoop(), b = objs.length ? box() : { x0: 0, x1: 0, y0: 0, y1: 0 }, sub = Photo.subject(a, c.width, c.height), fresh1 = !objs.length; await setRef({ src: c.toDataURL(clear || c.width * c.height < 2e5 ? 'image/png' : 'image/jpeg', .92) /* 小圖不再壓縮，細字才不會糊 */, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: Math.min(hw * .9, hh * .9 * c.width / c.height) }); $('cMode').value = Photo.looksDrawn(ref.px, ref.W, ref.H) ? 'art' : 'color'; $('cN').value = $('cMode').value === 'art' ? 7 : 6; $('cBg').checked = sub.bg; const fg = !sub.bg && fresh1 && $('cMode').value === 'art' ? figureOf() : null; if (fg) { setMask(pack(fg.on.map(v => 1 - v))); saveRef(); Object.assign(sub, { bg: true, x0: fg.x0, x1: fg.x1, y0: fg.y0, y1: fg.y1 }); notes.push('已自動去掉後面的背景，只留主角。要連背景一起繡，請按「還原底圖」。'); }
  if (sub.bg && !objs.length) { // 四周留白很多的圖：把主角放大到繡框大小，細節才繡得出來
    const sw = (sub.x1 - sub.x0) * c.width, sh = (sub.y1 - sub.y0) * c.height, w = Math.min(400, Math.min(hw * .9 / sw, hh * .9 / sh) * c.width), k = w / c.width; if (w > ref.w * 1.05) { ref.w = w; ref.x = (.5 - (sub.x0 + sub.x1) / 2) * w; ref.y = (.5 - (sub.y0 + sub.y1) / 2) * c.height * k; saveRef(); drawRef(); if (!fg) notes.push('圖片四周的空白很多，已把主角放大到繡框大小。'); } }
  drawConv(); last = snap(); drawStats(); fit();
}
/** 熱鬧背景裡的主角範圍；同一張圖只算一次。找不到就是 null */
function figureOf() { if (ref.fig === undefined) ref.fig = Photo.figure(Photo.relight(ref.orig, ref.W, ref.H) || ref.orig, ref.W, ref.H); return ref.fig; }
function keepFigure() {
  if (!ref) return tell(noPic); const f = figureOf(), s = f ? null : Photo.subject(ref.orig, ref.W, ref.H); notes = [];
  if (!f) { if (s.bg) { $('cBg').checked = true; return tell('這張圖的背景是素色，已勾選「去除素色背景」，轉換時會自動去掉。'); } return tell('分不出主角和背景。請用「魔術棒去背」點選背景，或用「橡皮擦」擦掉。'); }
  ref.show = true; changeMask(m => { for (let i = 0; i < m.length; i++) if (!f.on[i]) m[i] = 1; }); $('cBg').checked = false; drawRef(); tell('已去掉背景，只留主角。多擦或少擦的地方，可以用「橡皮擦」修；要復原請按「還原底圖」。');
}
const noPic = '請先在「圖片」匯入一張圖。';
function setMove(v) { moveRef = v; $('rMove').setAttribute('aria-pressed', v); cv.style.cursor = v ? 'move' : ''; }
function drawRef() { $('refOn').hidden = !ref; $('rLoad').textContent = ref ? '換一張圖片' : '載入圖片'; if (ref) { $('rShow').checked = ref.show; $('rOp').value = ref.op; $('rW').value = +ref.w.toFixed(1); } drawConv(); draw(); }
function drawConv() { const o = cur(), ok = !!(o && o.kind === 'fill' && !o.auto && !o.text); $('cSel').disabled = !ok; if (!ok) $('cSel').checked = false; const c = $('cMode').value; for (const e of document.querySelectorAll('[data-m]')) e.hidden = !e.dataset.m.split(' ').includes(c); }
/** 圖形範圍內底圖的代表色（各色版中位數） */
function refColor(o) {
  if (!ref || !ref.show) return null; const b = S.bbox(o.rings), P = [], k = ref.W / ref.w, get = (x, y) => { const i = Math.floor((x - ref.x) * k + ref.W / 2), j = Math.floor((y - ref.y) * k + ref.H / 2); if (i >= 0 && j >= 0 && i < ref.W && j < ref.H) { const p = (j * ref.W + i) * 4; if (ref.px[p + 3] > 128) P.push([ref.px[p], ref.px[p + 1], ref.px[p + 2]]); } };
  if (o.kind === 'fill') { for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const x = b.x0 + (i + .5) / 24 * b.w, y = b.y0 + (j + .5) / 24 * b.h; if (S.inside(o.rings, x, y, o.rule)) get(x, y); } } else for (const p of o.rings[0].pts) get(p[0], p[1]);
  if (o.kind === 'fill' && P.length > 4) { // 取佔最多面積的顏色，不受裡面的線條、亮點或邊緣影響
    const L = P.map(p => Photo.lab(...p)), n = L.map(a => L.reduce((s, q) => s + (apart(a, q) < 9), 0)), m = n.indexOf(Math.max(...n)), Q = P.filter((_, i) => apart(L[m], L[i]) < 9); P.length = 0; P.push(...Q);
  }
  return P.length ? '#' + [0, 1, 2].map(c => P.map(p => p[c]).sort((a, b) => a - b)[P.length >> 1].toString(16).padStart(2, '0')).join('') : null;
}
/** 去背後留下的部分在圖裡的範圍（0–1） */
function leftOver() { const { W, H, m } = ref; let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!m[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x0: x0 / W, y0: y0 / H, x1: (x1 + 1) / W, y1: (y1 + 1) / H }; }
/** 要轉換的範圍（mm）：去背時只取主角，否則取落在繡框裡的部分；範圍越小，細節越清楚 */
function cropRef() {
  const rh = refH(), s = $('cBg').checked ? Photo.subject(ref.px, ref.W, ref.H) : null, L = ref.x - ref.w / 2, T = ref.y - rh / 2, [hw, hh] = hoop(), m = 2; let a = L, b = T, c = L + ref.w, d = T + rh; const v = !(s && s.bg) && ref.m && ref.rle ? leftOver() : null; if (v) { a = Math.max(a, L + v.x0 * ref.w - m); b = Math.max(b, T + v.y0 * rh - m); c = Math.min(c, L + v.x1 * ref.w + m); d = Math.min(d, T + v.y1 * rh + m); if (ref.w > hw || rh > hh) { a = Math.max(a, -hw / 2); b = Math.max(b, -hh / 2); c = Math.min(c, hw / 2); d = Math.min(d, hh / 2); } if (c - a >= 5 && d - b >= 5) return { x0: a, y0: b, w: c - a, h: d - b }; a = L; b = T; c = L + ref.w; d = T + rh; }
  if (s && s.bg) { a = Math.max(a, L + s.x0 * ref.w - m); b = Math.max(b, T + s.y0 * rh - m); c = Math.min(c, L + s.x1 * ref.w + m); d = Math.min(d, T + s.y1 * rh + m); } else if (ref.w > hw || rh > hh) { a = Math.max(a, -hw / 2); b = Math.max(b, -hh / 2); c = Math.min(c, hw / 2); d = Math.min(d, hh / 2); if (c - a < 5 || d - b < 5) return { x0: L, y0: T, w: ref.w, h: rh }; }
  return { x0: a, y0: b, w: c - a, h: d - b };
}
/* 向量圖：圖片先描成平滑曲線，刺繡、點圖、存 SVG 都用同一份。設定沒變就不重算 */
const VEC = { key: '', res: null, on: false, P: null };
const vecKey = mode => ref ? [mode, ref.key, ref.rle, ref.x, ref.y, ref.w, $('hoop').value, ...['cN', 'cDet', 'cCell', 'cRow'].map(k => $(k).value), $('cBg').checked, $('cEye').checked].join('|') : '';
/** 轉換結果（還沒放進畫布）；一鍵轉換和「點圖」共用 */
function converted(mode) {
  const vec = ['art', 'color'].includes(mode), key = vec && !$('cSel').checked ? vecKey(mode) : ''; if (key && VEC.key === key) { notes.push(...VEC.res.say); return { ...VEC.res, list: structuredClone(VEC.res.list) }; }
  const n = notes.length, R = sketched(mode); if (vec) R.list = R.list.map(Vec.shape); if (key) { VEC.key = key; VEC.P = null; VEC.res = { ...R, list: structuredClone(R.list), say: notes.slice(n) }; } return R;
}
const vecMode = () => $('cMode').value === 'color' ? 'color' : 'art';
function showVec(on) { if (on && !ref) return tell('請先載入圖片。'); if (on) { notes = []; const { list } = converted(vecMode()); ref.show = true; const n = list.reduce((s, e) => s + e.rings.reduce((t, r) => t + (r.nodes ? r.nodes.length : 0), 0), 0); notes = [`這是圖片描成的向量圖：${list.length} 層、${n} 個曲線節點。刺繡會照這張圖打。`]; } VEC.on = !!on; $('cVec').setAttribute('aria-pressed', VEC.on); drawRef(); drawStats(); }
/** 目前設定的向量圖路徑；設定改了就回到原圖 */
function vecPaths() { if (!VEC.on || !ref || VEC.key !== vecKey(vecMode())) return null; if (!VEC.P) VEC.P = Vec.draw(VEC.res.list).map(s => ({ ...s, p: new Path2D(s.d) })); return VEC.P; }
function paintVec(P, dpr) { g.save(); g.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * X(0), dpr * Y(0)); g.lineCap = g.lineJoin = 'round'; for (const s of P) { if (s.w) { g.lineWidth = s.w; g.strokeStyle = s.color; g.stroke(s.p); } else { g.fillStyle = s.color; g.fill(s.p, s.rule || 'evenodd'); } } g.restore(); }
function saveVec() { if (!ref) return tell('請先載入圖片。'); notes = []; const { list } = converted(vecMode()), b = S.bbox(list.flatMap(e => e.rings)); dl(Vec.svg(list, { x0: b.x0 - 1, y0: b.y0 - 1, w: b.w + 2, h: b.h + 2 }), '.svg', 'image/svg+xml'); notes = ['向量圖已存成 SVG，大小是實際的公釐數。用繪圖軟體改好後，可以按「匯入 SVG」放回來。']; drawStats(); }
/** 選取的圖形範圍（和底圖重疊的部分），照片寫實只算這一塊，細節才夠 */
function cropSel(o) { const b = S.bbox(o.rings), rh = refH(), x0 = Math.max(b.x0 - 1, ref.x - ref.w / 2), y0 = Math.max(b.y0 - 1, ref.y - rh / 2), x1 = Math.min(b.x1 + 1, ref.x + ref.w / 2), y1 = Math.min(b.y1 + 1, ref.y + rh / 2); if (x1 - x0 < 5 || y1 - y0 < 5) throw new Error('選取的圖形沒有蓋到照片。'); return { x0, y0, w: x1 - x0, h: y1 - y0 }; }
/** 照片寫實：每個線色一層順著毛的長短針，由深到淡疊上去，鬍鬚、亮點最後 */
function furList(data, W, H, mask, place, ppm, own) {
  let D = data; if ($('cBg').checked && !mask) { const L = Photo.segment(data, W, H, { colors: 8, radius: 2, maj: 2, minPx: 60, removeBg: true, ppm }); if (L.length) { const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d', { willReadFrequently: true }); for (const s of L) { q.beginPath(); for (const r of s.rings) { r.pts.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](p[0], p[1])); q.closePath(); } q.fill('evenodd'); } const a = q.getImageData(0, 0, W, H).data; mask = Uint8Array.from({ length: W * H }, (_, i) => a[i * 4 + 3] > 128 ? 1 : 0); } }
  if (own && mask) { const f = Fur.fill(D, W, H, mask, ppm, { grow: $('cRim').checked ? .7 : 0 }); D = f.data; mask = f.mask; }
  const inv = L => L.map(p => { const a = place([0, 0]), b = place([W, H]), x = ref.x + p[0] * ref.w, y = ref.y + p[1] * ref.w; return [(x - a[0]) / (b[0] - a[0]) * W, (y - a[1]) / (b[1] - a[1]) * H]; }), R = Fur.paint(D, W, H, { colors: lim(Math.round(+$('cN').value) || 14, 2, 24), ppm, mask, guides: ref.comb.map(inv), hairs: $('cHair').checked }), raw = (on, name, color, runs) => ({ on, name, kind: 'photo', type: 'raw', color, underlay: false, rings: runs.map(r => ({ closed: false, pts: r.map(place) })) });
  const list = R.layers.map((l, i) => raw('毛色', `毛色 ${i + 1}`, l.color, l.runs)); if (R.hair.length) list.push(raw('細毛', '鬍鬚與細毛', '#f7f5ef', R.hair)); if (R.shine) list.push(raw('亮點', '眼睛亮點', R.shine.color, R.shine.runs));
  if ($('cRim').checked && own) { const R = S.offset(own.rings, own.rule, .9).sort((a, b) => S.bbox([b]).w * S.bbox([b]).h - S.bbox([a]).w * S.bbox([a]).h)[0], N = Vec.fit(R.pts, true, .06); list.push({ on: '包邊', name: '布章包邊', kind: 'line', type: 'satinline', width: 2.2, spacing: .36, underlay: true, color: $('cRimC').value, rings: [N ? { closed: true, nodes: N, pts: Vec.flat(N, true, 0) } : R] }); /* 照圈選的形狀走，耳朵尖才不會被切掉 */ }
  else if ($('cRim').checked) { const P = S.trace(Fur.soft(R.on, W, H, .5 * ppm), W, H, .3).filter(p => { const b = S.bbox([{ pts: p }]); return b.w > 6 * ppm && b.h > 6 * ppm; }), big = P.sort((a, b) => { const f = p => { const q = S.bbox([{ pts: p }]); return q.w * q.h; }; return f(b) - f(a); })[0]; if (big) { const c = { kind: 'fill', rings: [{ closed: true, pts: big.map(p => place([p[0] + .5, p[1] + .5])) }] }, N = Vec.fit(c.rings[0].pts, true, .15); list.push({ on: '包邊', name: '布章包邊', kind: 'line', type: 'satinline', width: 2.6, spacing: .36, underlay: true, color: $('cRimC').value, rings: [N ? { closed: true, nodes: N, pts: Vec.flat(N, true, 0) } : c.rings[0]] }); } }
  return list;
}
function sketched(mode) {
  const det = $('cDet').value, R0 = mode === 'fur' && $('cSel').checked && cur() ? cropSel(cur()) : cropRef(), { w, h, x0, y0 } = R0, fine = det === 'max', pxmm = mode === 'fur' ? Math.min(8, 960 / Math.max(w, h)) : mode === 'art' ? Math.min(10, 1000 / Math.max(w, h)) : Math.min(fine ? 9 : 6, (fine ? 900 : 560) / Math.max(w, h)), W = Math.max(8, Math.round(w * pxmm)), H = Math.max(8, Math.round(h * pxmm));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(ref.cvs, (ref.x - ref.w / 2 - x0) / w * W, (ref.y - refH() / 2 - y0) / h * H, ref.w / w * W, refH() / h * H); const data = q.getImageData(0, 0, W, H).data;
  let mask = null; const o = cur(); if ($('cSel').checked && o) { q.clearRect(0, 0, W, H); q.beginPath(); for (const r of o.rings) { r.pts.forEach((p, i) => q[i ? 'lineTo' : 'moveTo']((p[0] - x0) / w * W, (p[1] - y0) / h * H)); q.closePath(); } q.fill(o.rule); const a = q.getImageData(0, 0, W, H).data; mask = Uint8Array.from({ length: W * H }, (_, i) => a[i * 4 + 3] > 128 ? 1 : 0); }
  let list; const place = p => [Math.round((x0 + p[0] / W * w) * 1000) / 1000, Math.round((y0 + p[1] / H * h) * 1000) / 1000];
  const n = lim(Math.round(+$('cN').value) || 6, 2, 15), fill = (s, i, name) => ({ name, kind: 'fill', rule: 'evenodd', mixed: true, groups: s.groups, color: s.color, angle: [45, -45, 20, -20, 70, -70][i % 6], rings: s.rings.map(r => ({ closed: true, pts: r.pts.map(place) })) });
  if (mode === 'fur') list = furList(data, W, H, mask, place, W / w, mask && o);
  else if (mode === 'art') {
    const [minMm2, minLen] = { low: [3, 1.6], mid: [1.4, .9], high: [.7, .6], max: [.35, .4] }[det], lit = Photo.relight(data, W, H), fg = ref.rle || $('cBg').checked ? null : figureOf(), front = fg && Uint8Array.from({ length: W * H }, (_, i) => { const u = Math.floor(((x0 + (i % W + .5) / W * w - ref.x) / ref.w + .5) * ref.W), v = Math.floor(((y0 + (Math.floor(i / W) + .5) / H * h - ref.y) / refH() + .5) * ref.H); return u >= 0 && v >= 0 && u < ref.W && v < ref.H ? fg.on[v * ref.W + u] : 0; }), R = Photo.cartoon(lit || data, W, H, { colors: n, ppm: W / w, minMm2, minLen, removeBg: $('cBg').checked, mask, front, eyes: $('cEye').checked });
    // 由遠到近：背景 → 背景線條 → 後方色塊 → 後方線條 → 色塊 → 輪廓線 → 亮點
    const cuts = [...new Set(R.strokes.filter(s => !s.last).map(s => s.before))].sort((a, b) => a - b), nbg = R.fills.filter(f => f.bg).length, part = k => { const n = cuts.filter(c => c > nbg && c <= k).length, m = cuts.filter(c => c > nbg).length; return n === m ? '' : m > 1 && n ? '中間' : '後方'; }, used = new Map();
    const fills = R.fills.map((s, i) => ({ k: s.ink ? 1e9 : s.k, e: { ...fill(s, i, s.bg ? '背景色' : s.ink ? '深色塊' : `色塊 ${i + 1 - nbg}・${s.depth}`), on: s.bg ? '背景' : s.ink ? '輪廓線' : part(s.k) + '色塊', ...(s.ink && { edge: true }) } }));
    const strokes = R.strokes.map(s => { const at = s.bg ? '背景' : s.last ? '' : part(s.before - 1), nm = at + (s.bold ? '加粗細線' : s.thin ? '細線' : s.bg || at ? '線條' : '輪廓線') + (s.last && !s.bg && s.level ? s.level < -1 ? '・最後面' : '・後面' : ''), n = (used.get(nm) || 0) + 1, o = { on: s.bg ? '背景線條' : at ? at + '線條' : '輪廓線', name: nm + (n > 1 ? ' ' + n : ''), color: s.color }; used.set(nm, n);
      return { k: s.last ? 1e9 : s.before - .5, e: s.thin ? { ...o, kind: 'line', type: s.bold ? 'run' : 'bean', runLen: .5 /* 針短一點，小圓弧才不會變成多邊形 */, apart: true, rings: s.thin.map(P => ({ closed: false, pts: P.map(place) })) } : { ...o, kind: 'column', type: 'column', pull: .1, spacing: .38, rings: s.rails.flat().map(P => ({ closed: false, pts: P.map(place) })) } }; });
    list = [...[...fills, ...strokes].sort((a, b) => a.k - b.k).map(q => q.e), ...(R.light ? [{ ...fill(R.light, 1, '眼睛亮點'), on: '亮點', pull: .15, apart: true }] : [])]; if (!R.strokes.length) notes.push('這張圖沒有清楚的深色輪廓線，改用「照片色塊」可能比較適合。');
  } else if (mode === 'cross') {
    const z = lim(+$('cCell').value || 2, 1, 6), a = Math.round(x0 / z), b = Math.round(y0 / z), cw = Math.max(2, Math.round(w / z)), ch = Math.max(2, Math.round(h / z)), k = document.createElement('canvas'); if (cw * ch > 40000) throw new Error('格子太多了，請把每格加大或把圖片縮小。'); k.width = cw; k.height = ch; const p = k.getContext('2d'), I = p.createImageData(cw, ch); // 每格取平均色
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const s = [0, 0, 0, 0, 0]; for (let v = Math.floor(y / ch * H); v < Math.max(Math.floor(y / ch * H) + 1, (y + 1) / ch * H); v++) for (let u = Math.floor(x / cw * W); u < Math.max(Math.floor(x / cw * W) + 1, (x + 1) / cw * W); u++) { const i = (v * W + u) * 4; if (v >= H || u >= W) continue; s[4]++; if (data[i + 3] > 127 && (!mask || mask[v * W + u])) { s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2]; s[3]++; } } if (s[3] * 2 >= s[4] && s[3]) I.data.set([s[0] / s[3], s[1] / s[3], s[2] / s[3], 255], (y * cw + x) * 4); }
    list = Photo.crossGrid(I.data, cw, ch, { colors: n, removeBg: $('cBg').checked }).map((s, i) => ({ on: '十字繡', name: `十字繡 ${i + 1}`, kind: 'fill', type: 'crossfill', rule: 'evenodd', cell: z, underlay: false, color: s.color, rings: s.rings.map(r => ({ closed: true, pts: r.pts.map(q => [+((q[0] + a) * z).toFixed(3), +((q[1] + b) * z).toFixed(3)]) })) })); if (!list.length) throw new Error('去除背景後沒有剩下圖案，請取消「去除素色背景」再試。');
  } else if (mode === 'color') {
    const [mm2, rad, maj] = { low: [8, 5, 2], mid: [3.5, 3, 2], high: [1.5, 2, 2], max: [.7, 1, 1] }[det];
    list = Photo.segment(data, W, H, { colors: n, radius: rad, maj, minPx: mm2 * (W / w) * (H / h), removeBg: $('cBg').checked, mask, ppm: W / w }).map((s, i, A) => ({ ...fill(s, i, s.bg ? '背景色' : `照片色塊 ${i + (A[0].bg ? 0 : 1)}`), on: s.bg ? '背景' : '色塊' }));
    if (!list.length) throw new Error('去除背景後沒有剩下圖案，請取消「去除素色背景」再試。');
  } else { const rings = Photo.lines(data, W, H, w, h, { row: lim(+$('cRow').value || 1.2, .8, 3), mask }); if (!rings.length) throw new Error('照片太淡，沒有可以刺繡的線條。'); list = [{ on: '照片線條', name: '照片線條', kind: 'photo', type: 'raw', color: '#1c1c1c', underlay: false, rings: rings.map(r => ({ closed: false, pts: r.pts.map(p => [Math.round((x0 + p[0]) * 1000) / 1000, Math.round((y0 + p[1]) * 1000) / 1000]) })) }]; }
  return { list, mask, o };
}
function convert() {
  if (combing) setTool('select');
  notes = []; const { list, mask, o } = converted($('cMode').value);
  objs = objs.filter(e => !e.auto); if (mask) { const m = objs.find(e => e.id === o.id); if (m) m.hidden = true; } // 選取範圍只當剪裁用
  const keep = objs, made = new Map(); dropEmptyAuto(); if (!layers.some(l => !l.auto)) addLayer('手繪'); // 自動圖層放最下面，自己畫的留在上面
  for (const { on } of list) if (!made.has(on)) made.set(on, addLayer(on, made.size, { auto: true }).id); objs = []; for (const { on, ...e } of list) add({ ...e, layer: made.get(on), auto: true }); objs.push(...keep); actL = layers.filter(l => !l.auto).pop().id; pickL = 'layer'; sel = null; ref.show = false; VEC.on = false; $('cVec').setAttribute('aria-pressed', false); saveRef(); drawRef(); if (tool === 'erase' || tool === 'wand') setTool('select'); commit(); fit();
}
function splitParts(o) { // 把一個顏色拆成可單獨編輯的色塊
  let i = 0; const L = o.groups.map((n, j) => { const rings = o.rings.slice(i, i + n); i += n; const { id, groups, mixed, auto, ...rest } = o; return { ...rest, id: uid++, rings, name: `${o.name}-${j + 1}` }; }); objs.splice(objs.indexOf(o), 1, ...L); sel = L[0].id; commit();
}

/* ---------- 文字 ---------- */
const label = s => '文字：' + s.replace(/\s+/g, ' ').slice(0, 12);
function retext(o, ch) {
  const t = { ...o.text, ...ch }; notes = [];
  try {
    if (!TextTool.usable(t)) throw new Error(`這台電腦沒有字型「${t.font}」，請改選其他字型或重新載入字型檔。`);
    const b = S.bbox(o.rings), n = TextTool.build(t), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; for (const r of n.rings) r.pts = r.pts.map(p => [p[0] + x, p[1] + y]);
    Object.assign(o, n, { text: t, name: label(t.s) });
  } catch (e) { notes = [e.message]; }
  commit();
}
function addText() {
  notes = [];
  try {
    if ($('tf').value.startsWith('stitch:')) return addStitchText();
    const t = { ...TXT, s: $('ts').value.replace(/\s+$/, ''), font: $('tf').value, size: lim(+$('th').value || 20, 3, 200) }; if (!t.s.trim()) throw new Error('請先輸入要刺繡的文字。');
    const n = TextTool.build(t); fresh(); const c = objs.length ? box() : null; if (c) { const b = S.bbox(n.rings), x = (c.x0 + c.x1) / 2, y = c.y1 + b.h / 2 + 4; for (const r of n.rings) r.pts = r.pts.map(p => [p[0] + x, p[1] + y]); }
    add({ name: label(t.s), kind: 'fill', rule: 'evenodd', ...n, text: t, color: PAL[objs.length % PAL.length] }); commit(); fit();
  } catch (e) { fail(e); }
}
function fontOptions(sel, val) { const L = TextTool.available(); if (val && !L.some(f => f[0] === val)) L.unshift([val, val + '（未安裝）']); sel.replaceChildren(...L.map(f => new Option(f[1], f[0]))); if (val) sel.value = val; }

/* ---------- SVG 匯入 ---------- */
function importSVG(text, fname) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), src = doc.documentElement;
  if (doc.querySelector('parsererror') || src.localName !== 'svg') throw new Error('這不是有效的 SVG 檔');
  const count = q => src.querySelectorAll(q).length, warn = [];
  if (count('text')) warn.push('SVG 裡的文字已略過。請改用左側「打字」加入，或先在繪圖軟體把文字轉外框。');
  if (count('image')) warn.push('SVG 裡嵌入的點陣圖片已略過，只能轉換向量圖形。');
  if (count('[clip-path],[mask]')) warn.push('裁切與遮罩未套用，請確認圖形範圍。');
  src.querySelectorAll('script,foreignObject,image,animate,animateTransform,animateMotion,set,iframe,a[href^="javascript"]').forEach(e => e.remove());
  [src, ...src.querySelectorAll('*')].forEach(e => [...e.attributes].forEach(a => { if (/^on/i.test(a.name)) e.removeAttribute(a.name); }));
  src.querySelectorAll('style').forEach(e => { e.textContent = e.textContent.replace(/@import[^;]*;?/gi, '').replace(/url\([^)#]*\)/gi, 'none'); });
  const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;top:0;width:1000px;height:1000px;overflow:hidden;color:#000'; document.body.append(host);
  const out = []; let grad = false;
  try {
    const svg = document.importNode(src, true); host.attachShadow({ mode: 'open' }).append(svg);
    for (let pass = 0; pass < 4; pass++) for (const u of svg.querySelectorAll('use')) { // 展開 <use>
      const h = u.getAttribute('href') || u.getAttribute('xlink:href') || '', t = h[0] === '#' && svg.querySelector('#' + CSS.escape(h.slice(1))); if (!t || t.contains(u)) { u.remove(); continue; }
      const G = document.createElementNS(NS, 'g'); for (const a of u.attributes) if (!/href|^(x|y|width|height|id)$/.test(a.name)) G.setAttribute(a.name, a.value);
      G.setAttribute('transform', `${u.getAttribute('transform') || ''} translate(${parseFloat(u.getAttribute('x')) || 0} ${parseFloat(u.getAttribute('y')) || 0})`);
      const c = t.cloneNode(true); c.removeAttribute('id'); if (c.localName === 'symbol') { const g2 = document.createElementNS(NS, 'g'); g2.append(...c.childNodes); G.append(g2); } else G.append(c); u.replaceWith(G);
      if (svg.querySelectorAll('*').length > 20000) throw new Error('SVG 太複雜，請先簡化圖形');
    }
    const inv = svg.getScreenCTM().inverse();
    for (const e of svg.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon')) {
      if (e.closest('defs,clipPath,mask,symbol,pattern,marker')) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility !== 'visible') continue;
      let hid = false; for (let p = e; p && p !== svg; p = p.parentElement) if (getComputedStyle(p).display === 'none' || +getComputedStyle(p).opacity === 0) hid = true; if (hid) continue;
      const v = n => e[n].baseVal.value, n = e.localName; let d;
      if (n === 'path') d = e.getAttribute('d') || '';
      else if (n === 'rect') { const x = v('x'), y = v('y'), w = v('width'), h = v('height'); if (!w || !h) continue; let rx = parseFloat(cs.rx), ry = parseFloat(cs.ry); if (isNaN(rx)) rx = isNaN(ry) ? 0 : ry; if (isNaN(ry)) ry = rx; rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
        d = rx && ry ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : `M${x} ${y}h${w}v${h}h${-w}z`; }
      else if (n === 'circle' || n === 'ellipse') { const x = v('cx'), y = v('cy'), a = n === 'circle' ? v('r') : v('rx'), b = n === 'circle' ? a : v('ry'); if (!a || !b) continue; d = `M${x - a} ${y}A${a} ${b} 0 1 1 ${x + a} ${y}A${a} ${b} 0 1 1 ${x - a} ${y}Z`; }
      else if (n === 'line') d = `M${v('x1')} ${v('y1')}L${v('x2')} ${v('y2')}`;
      else d = 'M' + (e.getAttribute('points') || '') + (n === 'polygon' ? 'Z' : '');
      const m = inv.multiply(e.getScreenCTM()), k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
      const rings = S.parsePath(d).map(r => ({ closed: r.closed, pts: r.pts.map(p => [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f]) })); if (!rings.length || !k) continue;
      const col = (c, op) => { if (!c || c === 'none' || op === 0) return null; if (c.startsWith('url')) { grad = true; const id = c.match(/#([^")]+)/), st = id && svg.querySelector('#' + CSS.escape(id[1]) + ' stop'); c = st ? getComputedStyle(st).stopColor : 'rgb(128,128,128)'; } const q = c.match(/[\d.]+/g); if (!q || q.length < 3 || q[3] === '0') return null; return '#' + q.slice(0, 3).map(z => Math.round(+z).toString(16).padStart(2, '0')).join(''); };
      const base = e.id || { path: '路徑', rect: '矩形', circle: '圓形', ellipse: '橢圓', line: '線段', polyline: '折線', polygon: '多邊形' }[n];
      const f = n !== 'line' && col(cs.fill, +cs.fillOpacity), s = col(cs.stroke, +cs.strokeOpacity), sw = parseFloat(cs.strokeWidth) * k;
      if (f) out.push({ name: base, kind: 'fill', rings: rings.map(r => ({ pts: r.pts, closed: true })), color: f, rule: cs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero' });
      if (s && sw > 0) out.push({ name: base + ' 線條', kind: 'line', rings: JSON.parse(JSON.stringify(rings)), color: s, width: sw });
    }
  } finally { host.remove(); }
  if (out.length) fresh();
  if (!out.length) throw new Error('SVG 裡找不到可以轉換的向量圖形' + (warn.length ? '。' + warn[0] : ''));
  if (grad) warn.push('漸層已改用單一顏色。');
  const b = S.bbox(out.flatMap(o => o.rings)), u = (src.getAttribute('width') || '').match(/^\s*([\d.]+)\s*(mm|cm|in)\s*$/), vb = (src.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  // 有寫實體尺寸就照用，否則縮放到長邊 80 mm
  const k = u ? u[1] * { mm: 1, cm: 10, in: 25.4 }[u[2]] / (vb[2] || u[1] * { mm: 96 / 25.4, cm: 96 / 2.54, in: 96 }[u[2]]) : 80 / (Math.max(b.w, b.h) || 1), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  for (const o of out) { for (const r of o.rings) r.pts = r.pts.map(p => [(p[0] - cx) * k, (p[1] - cy) * k]); if (o.width) o.width = lim(o.width * k, .1, 30); add(o); }
  if (objs.length === out.length) $('name').value = fname.replace(/\.svg$/i, '').slice(0, 30);
  notes = warn; sel = null; commit(); fit();
}

/* ---------- 畫面 ---------- */
const X = x => x * zoom + ox, Y = y => y * zoom + oy, inv = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom]; };
const hoop = () => $('hoop').value.split('×').map(Number);
/** 繡框的位置：有底圖時對準底圖；設計放得進繡框卻凸出去時，把框移到剛好包住 */
function seat() {
  const a = seatAt(); if (!ref || !objs.length) return a; const b = box(), [w, h] = hoop(), cx = (a.x0 + a.x1) / 2, cy = (a.y0 + a.y1) / 2, dx = b.x1 - b.x0 <= w ? lim(cx, b.x1 - w / 2, b.x0 + w / 2) - cx : 0, dy = b.y1 - b.y0 <= h ? lim(cy, b.y1 - h / 2, b.y0 + h / 2) - cy : 0; return { x0: a.x0 + dx, x1: a.x1 + dx, y0: a.y0 + dy, y1: a.y1 + dy };
}
const seatAt = () => ref && (ref.w > hoop()[0] || refH() > hoop()[1]) ? { x0: 0, x1: 0, y0: 0, y1: 0 } /* 底圖比繡框大（主角放大過）：框放在正中央 */ : ref ? { x0: ref.x - ref.w / 2, x1: ref.x + ref.w / 2, y0: ref.y - refH() / 2, y1: ref.y + refH() / 2 } : objs.length ? box() : { x0: 0, x1: 0, y0: 0, y1: 0 };
let home = { x0: 0, x1: 0, y0: 0, y1: 0 }; // 繡框固定在這裡，只有按「符合畫面」或載入檔案時才重新置中
function fit(keep) { const r = cv.getBoundingClientRect(), [w, h] = hoop(); if (keep !== true) home = seat(); const b = home; const W = Math.max(w, b.x1 - b.x0), H = Math.max(h, b.y1 - b.y0); zoom = Math.min(r.width / W, r.height / H) * .9; ox = r.width / 2 - (b.x0 + b.x1) / 2 * zoom; oy = r.height / 2 - (b.y0 + b.y1) / 2 * zoom; draw(); }
function zoomAt(k, x, y) { const z = lim(zoom * k, .8, 80); ox = x - (x - ox) * z / zoom; oy = y - (y - oy) * z / zoom; zoom = z; draw(); }
/** 線的陰影：縮小看時變淡，免得整片顏色看起來偏灰 */
function mixTones(c) { const t = lim((.4 * zoom - 1.5) / 4, 0, 1); return [shade(c, .95 - .25 * t), shade(c, .99 - .04 * t), c, shade(c, 1.02 + .04 * t)]; }
function shade(h, k) { return '#' + [1, 3, 5].map(i => Math.round(lim(parseInt(h.substr(i, 2), 16) * k + (k > 1 ? 255 * (k - 1) * .6 : 0), 0, 255)).toString(16).padStart(2, '0')).join(''); }
/** 把前 n 個指令畫成線；want 可只挑部分物件 */
function strands(q, n, want) {
  let ci = 0, c = plan.colors[0], px = 0, py = 0, tones = c && mixTones(c); q.lineCap = 'round'; const W = cv.clientWidth + 30, V = cv.clientHeight + 30, off = (x, y) => (x < -30 && px < -30) || (y < -30 && py < -30) || (x > W && px > W) || (y > V && py > V);
  for (let i = 0; i < n; i++) {
    const s = plan.cmds[i], x = X(s.x), y = Y(s.y);
    if (s.c === S.COLOR) { c = plan.colors[++ci]; tones = mixTones(c); }
    else if (want && !want(s.o) || off(x, y)) { /* 另外畫，或在畫面外 */ }
    else if (s.c === S.STITCH && i) {
      if (showPts) { q.strokeStyle = c; q.lineWidth = 1; q.beginPath(); q.moveTo(px, py); q.lineTo(x, y); q.stroke(); }
      else { // 深色底線 + 依方向變化的亮面，模擬絲線光澤
        const a = Math.abs(Math.sin(Math.atan2(y - py, x - px) - .6)), w = Math.max(.6, .42 * zoom);
        q.beginPath(); q.moveTo(px, py); q.lineTo(x, y); q.strokeStyle = tones[0]; q.lineWidth = w; q.stroke(); q.strokeStyle = tones[a > .66 ? 3 : a > .33 ? 2 : 1]; q.lineWidth = w * .72; q.stroke();
      }
    } else if (s.c === S.JUMP && showPts && i) { q.strokeStyle = '#d3128f'; q.setLineDash([4, 4]); q.lineWidth = 1; q.beginPath(); q.moveTo(px, py); q.lineTo(x, y); q.stroke(); q.setLineDash([]); }
    px = x; py = y;
  }
  if (!showPts) return; q.strokeStyle = '#b3261e'; q.lineWidth = 1.5; for (let i = 0; i < n; i++) { const s = plan.cmds[i]; if (s.c !== S.TRIM || want && !want(s.o)) continue; const x = X(s.x), y = Y(s.y); q.beginPath(); q.moveTo(x - 3, y - 3); q.lineTo(x + 3, y + 3); q.moveTo(x + 3, y - 3); q.lineTo(x - 3, y + 3); q.stroke(); }
  if (zoom > 3) { q.fillStyle = '#1c2b33'; for (let i = 0; i < n; i++) { const s = plan.cmds[i]; if (s.c === S.STITCH && (!want || want(s.o))) q.fillRect(X(s.x) - 1.2, Y(s.y) - 1.2, 2.4, 2.4); } }
}
/* 不動的針跡先畫在一張底片上，拖曳、描圖時直接貼上，針數再多也不會頓。縮放平移大設計時先貼舊底片，停下來再重畫 */
const film = { c: null, q: null, plan: null, key: '', v: null, wait: 0 };
function showFilm(n, skip, dpr) {
  const key = [n, [...skip], showPts, cv.width, cv.height, dpr].join(), same = film.plan === plan && film.key === key, v = [zoom, ox, oy], still = same && v.every((x, i) => x === film.v[i]);
  if (!film.c) { film.c = document.createElement('canvas'); film.q = film.c.getContext('2d'); }
  if (!still && same && n > 5000 && !film.due) { clearTimeout(film.wait); film.wait = setTimeout(() => { film.due = true; draw(); }, 110); }
  else if (!still) { clearTimeout(film.wait); film.due = false; if (film.c.width !== cv.width || film.c.height !== cv.height) { film.c.width = cv.width; film.c.height = cv.height; } film.q.setTransform(1, 0, 0, 1, 0, 0); film.q.clearRect(0, 0, cv.width, cv.height); film.q.setTransform(dpr, 0, 0, dpr, 0, 0); strands(film.q, n, skip.size ? id => !skip.has(id) : null); Object.assign(film, { plan, key, v }); }
  const k = zoom / film.v[0]; g.drawImage(film.c, ox - film.v[1] * k, oy - film.v[2] * k, cv.width / dpr * k, cv.height / dpr * k);
}
let raf = 0; function draw() { if (!raf) raf = requestAnimationFrame(paint); }
function paint() {
  raf = 0; const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1; if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#dfe5e7'; g.fillRect(0, 0, r.width, r.height);
  const [hw, hh] = hoop(), b = home, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  g.fillStyle = $('bg').value; g.beginPath(); g.roundRect(X(cx - hw / 2), Y(cy - hh / 2), hw * zoom, hh * zoom, 10); g.fill(); g.strokeStyle = '#8fa0a8'; g.lineWidth = 1.5; g.stroke();
  drawGrid(r.width, r.height);
  const vp = ref && ref.show ? vecPaths() : null; if (vp) paintVec(vp, dpr); else if (ref && ref.show) { g.globalAlpha = ref.op; g.drawImage(ref.cvs, X(ref.x - ref.w / 2), Y(ref.y - refH() / 2), ref.w * zoom, refH() * zoom); g.globalAlpha = 1; if (moveRef) { g.setLineDash([6, 4]); g.strokeRect(X(ref.x - ref.w / 2), Y(ref.y - refH() / 2), ref.w * zoom, refH() * zoom); g.setLineDash([]); } }
  if (ref && ref.show && (pen || $('rFade').checked)) g.globalAlpha = .4;
  const n = (outline || onImg() && (tool === 'erase' || tool === 'wand')) && upto === null ? 0 : upto ?? plan.cmds.length, H = hiddenIds(), mv = drag && drag.m === 'move' && drag.moved ? new Set(drag.L.map(o => o.id)) : null;
  if (upto !== null) strands(g, n); else if (n) { showFilm(n, new Set([...(H || []), ...(mv || [])]), dpr); if (mv) strands(g, n, id => mv.has(id)); }
  g.globalAlpha = 1; if (densOn && upto === null) drawDensity(); if (gapOn && upto === null) drawGaps();
  if (upto !== null && n) { const px = X(plan.cmds[n - 1].x), py = Y(plan.cmds[n - 1].y); g.strokeStyle = '#1c2b33'; g.lineWidth = 2; g.beginPath(); g.moveTo(px - 9, py); g.lineTo(px + 9, py); g.moveTo(px, py - 9); g.lineTo(px, py + 9); g.stroke(); }
  if (outline && upto === null) for (const o of objs) if (!isOff(o)) { g.strokeStyle = o.color; g.lineWidth = 1.5; drawOutline(o); }
  drawGhost(); drawSym(); drawOverlay(); drawRuler(r.width, r.height, X(cx - hw / 2), Y(cy - hh / 2)); drawLens(r.width, dpr);
}
function button(txt, label, fn, cls) { const b = document.createElement('button'); b.textContent = txt; if (label) { b.setAttribute('aria-label', label); b.title = label; } if (cls) b.className = cls; b.onclick = fn; return b; }
function drawList() { drawLayers(); }
function drawProps() {
  drawConv();
  const P = $('props'), o = cur(); P.replaceChildren(); const h = document.createElement('h2'); P.append(h);
  if (!o) { h.textContent = '物件設定'; const p = document.createElement('p'); p.textContent = '點選畫布上的圖形，可調整針法、顏色與密度。'; P.append(p); return; }
  if (selected().length > 1) { h.remove(); return multiProps(P, selected()); }
  h.textContent = '物件設定'; const t = S.resolveType(o), b = S.bbox(o.rings);
  const field = (label, el, wide) => { const d = document.createElement('div'); d.className = 'f' + (wide ? ' w' : ''); const l = document.createElement('label'); el.id = 'p' + P.children.length; l.htmlFor = el.id; l.textContent = label; d.append(l, el); P.append(d); };
  const num = (label, v, min, max, st, set) => { const e = document.createElement('input'); Object.assign(e, { type: 'number', min, max, step: st, value: +v.toFixed(2) }); e.onchange = () => { if (e.value !== '' && isFinite(+e.value)) set(lim(+e.value, min, max)); commit(); }; field(label, e); };
  const pr = (label, k, min, max, st) => num(label, o[k], min, max, st, v => { o[k] = v; });
  const chk = (label, k) => { const e = document.createElement('input'); e.type = 'checkbox'; e.checked = !!o[k]; e.onchange = () => { o[k] = e.checked; commit(); }; field(label, e); };
  const nm = document.createElement('input'); nm.value = o.name; nm.maxLength = 60; nm.onchange = () => { o.name = nm.value.trim() || o.name; commit(); }; field('名稱', nm, true);
  if (o.text) {
    const q = document.createElement('textarea'); q.rows = 2; q.maxLength = 200; q.value = o.text.s; q.onchange = () => { if (q.value.trim()) retext(o, { s: q.value.replace(/\s+$/, '') }); else drawProps(); }; field('文字', q, true);
    const f = document.createElement('select'); fontOptions(f, o.text.font); f.onchange = () => retext(o, { font: f.value }); field('字型', f, true);
    const tn = (l, k, a, z, st) => { const e = document.createElement('input'); Object.assign(e, { type: 'number', min: a, max: z, step: st, value: +o.text[k].toFixed(2) }); e.onchange = () => { if (e.value !== '') retext(o, { [k]: lim(+e.value, a, z) }); }; field(l, e); };
    const tc = (l, k) => { const e = document.createElement('input'); e.type = 'checkbox'; e.checked = o.text[k]; e.onchange = () => retext(o, { [k]: e.checked }); field(l, e); };
    tn('字高（mm）', 'size', 3, 200, 1); tn('字距（mm）', 'space', -5, 30, .5); if (!o.text.vert) tn('弧度（度，負數向下彎）', 'arc', -330, 330, 15); tc('粗體', 'bold'); tc('直書', 'vert');
  }
  field('圖層', layerSelect([o]), true); carveProps(P); nodeProps(P, o);
  if (o.kind === 'fill') {
    const e = document.createElement('select'); e.add(new Option('無', '')); for (const [k, v] of Object.entries(S.FX)) e.add(new Option(v, k)); e.value = o.fx; e.onchange = () => setFx(e.value); field('花樣', e, true);
    if (o.fx) {
      const two = { gradient: '漸變到第二色', dots: '線色當底、第二色當點', stripe: '兩色相間', check: '直向用第二色', lace: '小花用第二色' }[o.fx]; chk(two, 'fxTwo');
      if (o.fxTwo) { const q = document.createElement('input'); q.type = 'color'; q.value = o.fxColor; q.onchange = () => { o.fxColor = q.value; commit(); }; field('第二色', q); }
      if (o.fx !== 'gradient') pr({ dots: '圓點直徑（mm）', stripe: '條紋寬（mm）', check: '格紋寬（mm）', lace: '網格大小（mm）' }[o.fx], 'fxSize', o.fx === 'lace' ? 2 : 1, 60, .5); if (['dots', 'stripe', 'check'].includes(o.fx)) pr('間隔（mm）', 'fxGap', .8, 60, .5); pr(o.fx === 'gradient' ? '漸層方向（度，90 為向下）' : '花樣角度（度）', 'fxAngle', -360, 360, 15);
    }
  }
  const s = document.createElement('select'); for (const [k, v] of Object.entries(TYPES[o.kind])) s.add(new Option(k === 'auto' && o.mixed ? '自動（每塊各自判斷）' : k === 'auto' ? `自動（${TYPES[o.kind][S.resolveType({ ...o, type: 'auto' })].replace(/（.*/, '')}）` : v, k)); s.value = o.type; s.onchange = () => { o.type = s.value; hairStart(o); commit(); }; if (!o.fx && s.length > 1) field('針法', s, true);
  const c = document.createElement('input'); c.type = 'color'; c.value = o.color; c.onchange = () => { o.color = c.value; commit(); }; field('線色', c);
  num('寬（mm）', b.w, 1, 400, 1, v => { if (b.w) scale([o], v / b.w, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); });
  num('旋轉（度，套用後歸零）', 0, -360, 360, 15, v => { const a = v * Math.PI / 180, C = Math.cos(a), Z = Math.sin(a), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; rotateObjs([o], v, x, y); });
  const fill = o.fx || t === 'tatami' || t === 'satinfill'; if (!o.fx) fancyProps(o, t, { field, pr, chk });
  if (!o.fx && ['satinline', 'zigzag', 'estitch'].includes(t)) pr(t === 'satinline' ? '緞面寬度（mm）' : '寬度（mm）', 'width', .8, 30, .1); if (!o.fx && (t === 'satinline' && o.kind === 'line' && o.rings.some(r => !r.closed) || o.kind === 'column')) { const s = taperPick(o.taper || ''); s.onchange = () => { s.value ? o.taper = s.value : delete o.taper; commit(); }; field('頭尾', s); } if (!o.fx && (t === 'zigzag' || t === 'estitch')) pr('間隔（mm）', 'runLen', 1, 7, .5);
  if (fill || t === 'satinline' || t === 'column') pr('線距（mm，越小越密）', 'spacing', .25, 5, .02);
  if (!o.fx) { if (o.guide && fill) P.append(mk('div', { className: 'row' }, button('改回直的針向', '', () => { delete o.guide; commit(); }))); else if (t === 'satinfill') chk('自動決定方向', 'angleAuto'); if (!o.guide && (t === 'tatami' || t === 'satinfill' && !o.angleAuto)) pr('針跡角度（度）', 'angle', -180, 180, 15);
  if (t === 'tatami') pr('針長（mm）', 'len', 1.5, 7, .5); if (t === 'run' || t === 'bean') pr('針長（mm）', 'runLen', .4, 7, .1); }
  if (o.fx !== 'lace' && (fill || t === 'satinline' || t === 'column' || t === 'zigzag')) { pr('拉力補償（mm）', 'pull', 0, 1, .05); chk('打底針', 'underlay'); if (!o.fx && fill) chk('收邊線（邊緣較圓順）', 'edge'); if (fill && (o.groups || o.rings.length > 1)) chk('分開的小塊之間剪線', 'apart'); }
  const row = document.createElement('div'); row.className = 'row'; row.append(button('複製', '', dup), button('刪除', '', del)); if (o.mixed && o.groups.length > 1 && o.groups.length <= 80) row.append(button(`拆成 ${o.groups.length} 個色塊`, '', () => splitParts(o))); if (ref && !o.text) row.append(button('取底圖顏色', '', () => { const s = ref.show; ref.show = true; const c = refColor(o); ref.show = s; if (c) { o.color = c; commit(); } })); P.append(row); sewProps(P, o, field);
}
function drawStats() {
  densKey = null; drawPal();
  const st = plan.cmds.filter(s => s.c === S.STITCH).length, tr = plan.cmds.filter(s => s.c === S.TRIM).length, b = plan.box, ch = Math.max(0, plan.colors.length - 1), [w, h] = hoop();
  $('stat').textContent = objs.length ? `${b.w.toFixed(1)} × ${b.h.toFixed(1)} mm｜${st.toLocaleString()} 針｜剪線 ${tr}｜約 ${Math.max(1, Math.round(st / mach().spm + ch * 1.5 + tr * .1))} 分鐘（${mach().spm} 針/分）` : '尚無針跡';
  $('seq').replaceChildren(...plan.colors.map((c, i) => { const e = document.createElement('i'); e.style.background = c; e.title = `第 ${i + 1} 色 ${c}`; return e; }));
  if (document.activeElement !== $('dw')) $('dw').value = objs.length ? box().w.toFixed(0) : '';
  { let left = 0, far = 0; plan.cmds.forEach((s, i, C) => { if (s.c === S.JUMP && i && C[i - 1].c === S.STITCH) { left++; far = Math.max(far, Math.hypot(s.x - C[i - 1].x, s.y - C[i - 1].y)); } }); for (const k of ['ctAt', 'ctBare']) $(k).disabled = !cut.on; $('ctInfo').textContent = st ? `剪線 ${tr} 次（含換色與結尾），` + (left ? `留下 ${left} 條跳線，最長 ${far.toFixed(1)} mm。` : '沒有留下跳線。') : ''; }
  undoState(); for (const k of ['bExport', 'bChart', 'play', 'skGo']) $(k).disabled = !st;
  const H = notes.map(t => [t, 1]); if (st > 30000) H.push([`這個設計有 ${st.toLocaleString()} 針，會繡很久。可減少顏色或縮小尺寸。`, 1]);
  if (!saveOK) H.push(['瀏覽器空間不足，這次的修改沒有自動儲存。請按「檔案 → 儲存專案」。', 1]); if (twin) H.push(['另一個分頁也開著針跡工坊，後改的會蓋掉先改的自動儲存。請只留一個分頁。', 1]);
  if (st && mach().max && Math.max(w, h) > mach().max) H.push([`${mach().name} 最大只能繡 ${mach().max} × ${mach().max} mm，請把繡框改成 ${mach().max}×${mach().max}。`, 1]);
  if (tr > 100) H.push([`這個設計要剪線 ${tr} 次。機器不會自動剪線的話，請減少顏色或降低細節。`, 1]);
  if (st && (b.w > w || b.h > h)) H.push([b.h <= w && b.w <= h ? '設計超出繡框，旋轉 90 度即可放入。' : '設計超出繡框，請縮小或換較大的繡框。', 1]);
  for (const o of objs) if (o.text && !isOff(o) && ['tatami', 'satinfill'].includes(S.resolveType(o)) && S.strokeWidth(o.rings) < .8) H.push([`「${o.text.s.replace(/\s+/g, ' ').slice(0, 8)}」的筆畫太細，繡出來可能糊掉。請加大字高、選粗體或較粗的字型。`, 1]);
  for (const o of objs) if (o.fx === 'lace' && !isOff(o) && S.strokeWidth(o.rings) < o.fxSize * 2) H.push([`「${o.name}」對蕾絲來說太窄，網格會看不清楚。請放大、縮小網格，或改用其他花樣。`, 1]);
  $('hint').replaceChildren(...H.map(([t, w]) => { const d = document.createElement('div'); d.textContent = t; if (w) d.className = 'warn'; return d; }));
}

/* ---------- 播放與檔案 ---------- */
function stop() { cancelAnimationFrame(playing); playing = 0; $('play').textContent = '播放車縫'; }
$('play').onclick = () => { if (playing) return stop(); const n = plan.cmds.length, v = n / 900 * $('spd').value; let t = upto === null || upto >= n ? 0 : upto; $('play').textContent = '暫停'; const f = () => { t += Math.max(.2, v); if (t >= n) { upto = null; $('sim').value = n; stop(); return draw(); } upto = Math.floor(t); $('sim').value = upto; draw(); playing = requestAnimationFrame(f); }; playing = requestAnimationFrame(f); };
$('sim').oninput = e => { stop(); upto = +e.target.value; if (upto >= plan.cmds.length) upto = null; draw(); };
function dl(data, ext, type) { const a = document.createElement('a'), n = ($('name').value.trim() || 'design').replace(/[\\/:*?"<>|]/g, '_'); if (tab.on && shareFile(data, n + ext, type)) return; a.href = URL.createObjectURL(new Blob([data], { type })); a.download = n + ext; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const fail = e => { notes = [e.message || String(e)]; drawStats(); };
$('bExport').onclick = () => { try { const f = $('fmt').value; dl(S['to' + f](plan, $('name').value), '.' + f.toLowerCase(), 'application/octet-stream'); } catch (e) { fail(e); } };
$('bChart').onclick = () => { let n = 0; const cnt = plan.colors.map(() => 0); for (const s of plan.cmds) if (s.c === S.COLOR) n++; else if (s.c === S.STITCH) cnt[n]++; const ix = S.pecIndex(plan.colors); dl('\ufeff' + `${$('name').value} 線色表\n尺寸 ${plan.box.w.toFixed(1)} × ${plan.box.h.toFixed(1)} mm\n\n` + plan.colors.map((c, i) => `第 ${i + 1} 色\t${c}\tPES 色票 ${ix[i]}（#${S.PEC[ix[i] - 1]}）\t${cnt[i]} 針`).join('\n') + '\n', '-線色表.txt', 'text/plain'); };
$('bSave').onclick = () => dl(JSON.stringify({ ...JSON.parse(snap()), ref: refData() }), '.stitch.json', 'application/json');
for (const [k, v] of Object.entries(S.FX)) $('fx').append(button(v, '', () => setFx(k))); $('fx').append(button('取消花樣', '', () => setFx('')));
$('bText').onclick = addText; fontOptions($('tf')); $('bFont').onclick = () => pick('.ttf,.otf,.woff,.woff2');
$('rLoad').onclick = () => pick('image/png,image/jpeg,image/webp,image/*'); $('rShow').onchange = e => { ref.show = e.target.checked; saveRef(); draw(); }; $('rOp').oninput = e => { ref.op = +e.target.value; draw(); }; $('rOp').onchange = saveRef; $('rFade').onchange = draw;
$('rW').onchange = e => { ref.w = lim(+e.target.value || ref.w, 5, 400); saveRef(); drawRef(); fit(); }; $('rFig').onclick = () => { try { keepFigure(); } catch (e) { fail(e); } }; $('rBack').onclick = () => { if (!ref) return tell(noPic); if (!ref.rle) return tell('底圖沒有去掉任何部分。'); ref.show = true; changeMask(m => m.fill(0)); drawRef(); tell('底圖已全部補回。'); }; $('rMove').onclick = () => { if (!ref) return tell(noPic); if (tool !== 'select') setTool('select'); setMove(!moveRef); if (moveRef) { ref.show = true; drawRef(); } draw(); }; $('rDel').onclick = () => setRef(null); $('rWand').onclick = () => { if (!ref) return tell(noPic); ref.show = true; setTool('wand'); }; $('rErase').onclick = () => { if (!ref) return tell(noPic); ref.show = true; setTool('erase'); }; $('cMode').onchange = drawConv;
$('cVec').onclick = () => { try { showVec(!vecPaths()); } catch (e) { fail(e); } }; $('cSvg').onclick = () => { try { saveVec(); } catch (e) { fail(e); } };
$('cComb').onclick = () => { if (!ref) return tell(noPic); const on = !combing; setTool(on ? 'dir' : 'select'); if (on) { combing = true; dirCurve = true; ref.show = true; sel = sel && $('cSel').checked ? sel : null; toolOpts(); drawRef(); tell('在照片上順著毛的方向畫線，額頭、臉頰、鼻樑各畫一兩條就夠。畫完再按「自動轉成刺繡」。'); } $('cComb').setAttribute('aria-pressed', combing); };
$('cCombX').onclick = () => { if (!ref || !ref.comb.length) return tell('還沒有畫毛流線。'); ref.comb.pop(); saveRef(); draw(); };
$('cMode').addEventListener('change', () => { const v = $('cMode').value; if (v === 'fur' && +$('cN').value < 12) $('cN').value = 14; else if (v !== 'fur' && +$('cN').value > 12) $('cN').value = v === 'art' ? 7 : 6; });
$('cGo').onclick = () => { $('cGo').disabled = true; $('cGo').textContent = '轉換中…'; setTimeout(() => { try { convert(); } catch (e) { fail(e); } $('cGo').disabled = false; $('cGo').textContent = '自動轉成刺繡'; }, 30); };
const pick = a => { $('file').accept = a; $('file').value = ''; $('file').click(); };
$('bStitch').onclick = () => pick('.pes,.pec,.dst,.exp,.jef'); $('bImport').onclick = () => pick('.svg,image/svg+xml'); $('bOpen').onclick = () => pick('.json,application/json');
async function open(f) { if (!f) return; try { notes = []; if (/^image\/(?!svg)/.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(f.name)) return await loadImage(f); if (STX.test(f.name)) return openStitches(new Uint8Array(await f.arrayBuffer()), f.name); const t = await f.text(); if (/\.json$/i.test(f.name)) { const d = JSON.parse(t); if (d && d.font) { const n = cleanName(d.font) || '字型'; fonts[n] = readFont(n, d); putLS('fonts', fonts); fillFonts('stitch:' + n); return tell(`已載入刺繡字型「${n}」。`); } if (d && d.lib) { const n = await restoreLib(d); return tell(`已還原 ${n} 個設計到圖庫。`); } load(t); await setRef(d.ref || null); commit(); fit(); } else if (/\.(ttf|otf|woff2?)$/i.test(f.name)) { const n = await TextTool.loadFile(f); fillFonts(n); drawProps(); } else if (/\.svg$/i.test(f.name) || f.type === 'image/svg+xml') importSVG(t, f.name); else throw new Error('只支援圖片、SVG、刺繡檔（PES／DST／EXP／JEF）、字型檔與專案檔。'); } catch (e) { fail(e); } }
$('file').onchange = e => open(e.target.files[0]); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); open(e.dataTransfer.files[0]); });
$('bUndo').onclick = undo; $('bRedo').onclick = redo;
$('bClear').onclick = () => { objs = []; layers = []; sel = null; more.clear(); notes = []; commit(); }; // 可用「復原」救回
$('bSort').onclick = () => { const c = [...new Set(objs.map(o => o.color))]; objs = c.flatMap(k => objs.filter(o => o.color === k)); notes = ['已在各圖層內依顏色重排。若圖形有重疊，請確認上下順序。']; commit(); };
$('vPts').onclick = () => { showPts = !showPts; $('vPts').setAttribute('aria-pressed', showPts); draw(); };
for (const [id, k] of [['zIn', 1.3], ['zOut', 1 / 1.3]]) $(id).onclick = () => { const r = cv.getBoundingClientRect(); zoomAt(k, r.width / 2, r.height / 2); }; $('zFit').onclick = fit;
$('dw').onchange = e => { const b = objs.length && box(), v = lim(+e.target.value, 5, 400); if (b && b.w && e.target.value) { const k = v / b.w, x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; scale(objs, k, x, y); if (ref) { ref.x = x + (ref.x - x) * k; ref.y = y + (ref.y - y) * k; ref.w = lim(ref.w * k, 5, 400); saveRef(); drawRef(); } commit(); fit(); } };
$('ctOn').onchange = $('ctAt').onchange = $('ctBare').onchange = () => { cut = { on: $('ctOn').checked, at: lim(+$('ctAt').value || 3, 1, 20), bare: $('ctBare').checked }; $('ctAt').value = cut.at; commit(); };
let hoopWas = '100×100'; $('hoop').onfocus = () => { hoopWas = $('hoop').value; }; $('hoop').onchange = () => { if ($('hoop').value === 'x') return askHoop(hoopWas); hoopWas = $('hoop').value; commit(); fit(); }; $('bg').onchange = $('name').onchange = commit;
$('fabric').append(...Object.keys(FAB).map(k => new Option(k))); $('fabric').onchange = () => { for (const o of objs) Object.assign(o, fabric(), { underlay: true }); commit(); };
for (const [k, n] of Object.entries(SHAPES)) {
  const line = k === 'spiral' || k === 'wave', b = button('', n, () => { notes = []; fresh(); const c = objs.length ? box() : null, rule = k === 'mandala' ? 'evenodd' : 'nonzero', o = add({ name: n, kind: line ? 'line' : 'fill', rings: S.shape(k, $('sn').value, 20), color: PAL[objs.length % PAL.length], rule, width: 2 }); if (c) mapPts([o], p => [p[0] + (c.x0 + c.x1) / 2, p[1] + (c.y0 + c.y1) / 2]); commit(); if (!c) fit(); });
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '-23 -23 46 46'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', S.shape(k, k === 'spiral' || k === 'wave' ? 3 : k === 'polygon' ? 6 : 5, 20).map(r => 'M' + r.pts.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + (r.closed ? 'Z' : '')).join('')); s.append(p); b.append(s); $('shapes').append(b);
}
let vw = 0, vt = null; new ResizeObserver(() => { const w = cv.clientWidth, t = $('stage').offsetTop; if (vt !== null) oy -= t - vt; vt = t; /* 工具說明列變高時，圖案留在螢幕原位 */ if (Math.abs(w - vw) > 40) fit(true); else draw(); vw = w; }).observe(cv);
let saved = false, late = null; try { const s = kept(KEY); if (typeof s === 'string') { load(s); saved = true; } else if (s) { late = s; saved = true; notes = ['正在讀取上次的設計…']; } } catch (e) { notes = ['上次的進度無法讀取，已開新專案。']; }
if (!saved) { // 首次開啟的示範
  add({ name: '花形', kind: 'fill', rings: S.shape('flower', 6, 36), color: '#c62828' }); add({ name: '花心', kind: 'fill', rings: S.shape('circle', 5, 12), color: '#f4b400' }); add({ name: '外圈', kind: 'line', rings: S.shape('circle', 5, 42), color: '#1565c0', width: 2.5 }); sel = null; demo = true;
}
initFree(); initTools(); initLayers(); initExtra(); initPro(); initGaps(); initBrush(); initTablet(); tidyLayers(); last = snap(); refresh(); fit();
(async () => {
  if (late) try { const s = await late; if (!s) throw 0; if (!past.length && !objs.length) { load(s); notes = []; last = snap(); refresh(); fit(); } } catch (e) { notes = ['上次的進度無法讀取，已開新專案。']; drawStats(); }
  try { const d = JSON.parse(await kept(KEY + '.ref') || 'null'); if (d && !ref) { await setRef(d); last = snap(); fit(); } } catch (e) { /* 沒有底圖 */ }
})();
