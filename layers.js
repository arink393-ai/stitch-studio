/* 圖層：把物件分組，整層顯示、鎖定、排序。layers 由下到上，也就是車縫的先後 */
let layers = [], actL = null, pickL = null, dragL = null; const folded = new Set();
const layerOf = o => layers.find(l => l.id === o.layer), isOff = o => o.hidden || !!(layerOf(o) || {}).hidden, isLocked = o => o.lock || !!(layerOf(o) || {}).lock, inLayer = l => objs.filter(o => o.layer === l.id);
const freeName = n => { if (!layers.some(l => l.name === n)) return n; let i = 2; while (layers.some(l => l.name === `${n} ${i}`)) i++; return `${n} ${i}`; };
function addLayer(name, at, x) { const l = { id: Math.max(0, ...layers.map(l => l.id)) + 1, name: freeName(name), hidden: false, lock: false, ...x }; layers.splice(at ?? layers.length, 0, l); return l; }
/** 新圖形要放的圖層；目前圖層看不到或鎖住時，改用上方可用的圖層 */
function drawLayer() {
  let l = layers.find(l => l.id === actL); if (!l || l.hidden || l.lock) l = layers.slice().reverse().find(l => !l.hidden && !l.lock && !l.auto) || addLayer('圖層'); actL = l.id; return l;
}
/* 手繪自動分層：色塊在下、線條在上、亮點最後繡。使用者自己新增或改過名字的圖層不動，畫在哪層就留在哪層 */
let autoLay = true, layTold = false;
const HAND = { fill: '色塊', line: '輪廓線', shine: '亮點' }, layKind = l => l.auto ? '' : Object.keys(HAND).find(k => new RegExp(`${HAND[k]}( \\d+)?$`).test(l.name)) || (/^(圖層|手繪)$/.test(l.name) ? 'mix' : '');
const mainRing = o => o.rings.reduce((a, r) => { const f = q => { const b = S.bbox([q]); return b.w * b.h; }; return f(r) > f(a) ? r : a; });
/** 色塊外框裡平均分布的點，用來判斷誰在誰裡面 */
function gridIn(o) { const r = mainRing(o), b = S.bbox([r]), P = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const p = [b.x0 + (i + .5) / 12 * b.w, b.y0 + (j + .5) / 12 * b.h]; if (S.inside([r], p[0], p[1], 'evenodd')) P.push(p); } return { P, area: P.length / 144 * b.w * b.h, r }; }
const partIn = (a, b) => a.P.length ? a.P.filter(p => S.inside([b.r], p[0], p[1], 'evenodd')).length / a.P.length : 0, lightOf = c => /^#[0-9a-f]{6}$/i.test(c || '') ? [.3, .59, .11].reduce((s, k, i) => s + k * parseInt(c.substr(1 + i * 2, 2), 16) / 255, 0) : .5;
const underLine = (p, o) => o.kind === 'column' ? partsOf(o).some(([a, b]) => S.inside([S.columnRing(a.pts, b.pts, o.taper)], p[0], p[1], 'nonzero')) : o.kind === 'line' && o.rings.some(r => { const Q = r.closed ? [...r.pts, r.pts[0]] : r.pts; return Q.some((q, i) => i && segDist(p, Q[i - 1], q)[0] < (['satinline', 'zigzag', 'estitch'].includes(S.resolveType(o)) ? o.width / 2 : .2)); });
/** 線條有沒有壓到色塊，包含剛好描在色塊邊上的輪廓線 */
const meets = (o, g) => o.rings.some(r => r.pts.some(p => S.inside([g.r], p[0], p[1], 'evenodd'))) || [...g.P, ...S.resample([...g.r.pts, g.r.pts[0]], .5)].some(p => underLine(p, o));
/** 亮點：深色塊裡的小亮色，或大半壓在線條上的小色塊 */
function isShine(n, g) {
  if (g.area > 40) return false; const L = objs.filter(o => o !== n && !isOff(o)); if (lightOf(n.color) > .7 && L.some(o => { if (o.kind !== 'fill' || lightOf(o.color) > .4) return false; const q = gridIn(o); return q.area > g.area * 1.5 && partIn(g, q) > .9; })) return true;
  const M = L.filter(o => o.kind === 'line' || o.kind === 'column'); return !!g.P.length && g.P.filter(p => M.some(o => underLine(p, o))).length > g.P.length * .5;
}
/** 把剛畫好的物件放到該去的圖層與順序；kind 可直接指定 */
function placeNew(n, kind) {
  const home = layerOf(n); if (!autoLay || !home || !layKind(home)) return; const g = n.kind === 'fill' ? gridIn(n) : null, k = kind || (g ? isShine(n, g) ? 'shine' : 'fill' : 'line'), at0 = objs.indexOf(n), mix = layKind(home) === 'mix' && inLayer(home).length > 1;
  if (!mix) { const ok = l => layKind(l) === k && !l.hidden && !l.lock, idx = f => { const i = layers.findIndex(l => layKind(l) === f); return i < 0 ? layers.length : i; }; let l = layers.find(ok); if (!l) l = addLayer(HAND[k], k === 'shine' ? layers.length : k === 'line' ? idx('shine') : Math.min(idx('line'), idx('shine'))); n.layer = actL = l.id; if (layKind(home) === 'mix' && !inLayer(home).length) layers = layers.filter(q => q !== home); }
  if (k !== 'fill') return; // 線條和亮點照畫的先後，放在該層最上面
  const L = inLayer(layerOf(n)).filter(o => o !== n), to = L.find(o => { if (isOff(o)) return false; if (o.kind === 'line' || o.kind === 'column') return meets(o, g); if (o.kind !== 'fill') return false; const q = gridIn(o); return q.area < g.area * .8 && partIn(q, g) > .85; });
  if (to) { objs.splice(at0, 1); objs.splice(objs.indexOf(to), 0, n); }
  if (!mix && !kind && lightOf(n.color) < .4) { const act = actL; for (const o of L) if (o.kind === 'fill' && !o.lock && !isOff(o) && lightOf(o.color) > .7 && isShine(o, gridIn(o))) placeNew(o, 'shine'); actL = act; } // 先畫亮點、後畫眼睛，亮點也要最後繡
  if (!layTold && (to || objs.some(o => o !== n && (o.kind === 'line' || o.kind === 'column') && !isOff(o) && layers.indexOf(layerOf(o)) > layers.indexOf(layerOf(n)) && meets(o, g)))) { layTold = true; notes.push('色塊已自動放到線條和裡面的小色塊底下。要照畫的先後疊，請取消右側的「畫圖自動分層」。'); }
}
/** 每個物件都有圖層，而且同一層的物件排在一起 */
function tidyLayers() {
  for (const o of objs) if (!layerOf(o)) o.layer = drawLayer().id; if (!layers.length) addLayer('圖層'); if (!layers.some(l => l.id === actL)) actL = layers[layers.length - 1].id;
  const R = new Map(layers.map((l, i) => [l.id, i])); objs = objs.map((o, i) => [o, i]).sort((a, b) => R.get(a[0].layer) - R.get(b[0].layer) || a[1] - b[1]).map(e => e[0]);
}
function readLayers(d) {
  const L = Array.isArray(d.layers) ? d.layers.filter(l => l && Number.isInteger(l.id) && l.id > 0) : []; layers = L.filter((l, i) => L.findIndex(q => q.id === l.id) === i).map(l => ({ id: l.id, name: String(l.name || '圖層').slice(0, 60), hidden: !!l.hidden, lock: !!l.lock, ...(l.auto && { auto: true }) }));
}
const dropEmptyAuto = () => { layers = layers.filter(l => !l.auto || objs.some(o => o.layer === l.id)); };
function pickLayer(l) { actL = l.id; pickL = 'layer'; const L = inLayer(l); sel = null; more.clear(); if (L.length) { select(L[0].id); for (const o of L.slice(1)) more.add(o.id); } redraw(); }
function moveTo(L, id) { for (const o of L) o.layer = id; actL = id; commit(); }
/** 上移／下移：剛點的是圖層就移圖層，否則移選取的物件 */
function shiftL(d) {
  if (pickL !== 'layer' && selected().length) return order(d); const i = layers.findIndex(l => l.id === actL), j = i + d; if (i < 0 || j < 0 || j >= layers.length) return; [layers[i], layers[j]] = [layers[j], layers[i]]; commit();
}
function soloLayer() { const o = layers.filter(l => l.id !== actL), me = layers.find(l => l.id === actL), on = !me.hidden && o.every(l => l.hidden); me.hidden = false; for (const l of o) l.hidden = !on; commit(); }
function mergeDown() { const i = layers.findIndex(l => l.id === actL); if (i < 1) return tell('這已經是最下面的圖層。'); const a = layers[i], b = layers[i - 1]; for (const o of inLayer(a)) o.layer = b.id; layers.splice(i, 1); actL = b.id; commit(); }
function explodeLayer() { // 每個物件（顏色）各自一層
  const i = layers.findIndex(l => l.id === actL), a = layers[i], L = inLayer(a); if (L.length < 2) return tell('這個圖層只有一個物件，不用再拆。'); const { id, name, ...x } = a; layers.splice(i, 1); L.forEach((o, k) => { o.layer = addLayer(o.name, i + k, x).id; actL = o.layer; }); commit();
}
function dropLayer() { const a = layers.find(l => l.id === actL); if (a.lock) return tell('這個圖層已鎖定，請先解鎖再刪除。'); objs = objs.filter(o => o.layer !== a.id); layers = layers.filter(l => l !== a); sel = null; more.clear(); commit(); }
function renameLayer(l) {
  const li = $('list').querySelector(`[data-l="${l.id}"]`), b = li && li.querySelector('.n'); if (!b) return; const e = document.createElement('input'); e.value = l.name; e.maxLength = 60; e.setAttribute('aria-label', '圖層名稱'); e.style.cssText = 'flex:1;min-width:0;min-height:28px'; b.replaceWith(e); e.focus(); e.select();
  let done = false; const end = ok => { if (done) return; done = true; if (ok && e.value.trim()) l.name = e.value.trim(); commit(); }; e.onblur = () => end(true); e.onkeydown = k => { k.stopPropagation(); if (k.isComposing) return; if (k.key === 'Enter') end(true); if (k.key === 'Escape') end(false); };
}
const EYE = 'M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zM10 8a2 2 0 100 4 2 2 0 000-4', LOCK = 'M5 9h10v7H5zM7 9V6.5a3 3 0 016 0V9', OPEN = 'M5 9h10v7H5zM7 9V6.5a3 3 0 015.6-1.5', FOLD = 'M7 4l6 6-6 6', UNFOLD = 'M4 7l6 6 6-6';
function iconBtn(d, t, fn, on) { const b = button('', t, e => { e.stopPropagation(); fn(); }, 's' + (on ? '' : ' dim')), s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); b.append(s); return b; }
const stopClick = e => { e.stopPropagation(); e.preventDefault(); };
function dropAt(t, e, li) { // 拖放：上半部放到上面，下半部放到下面；物件拖到圖層標題則放進該層
  const r = li.getBoundingClientRect(), up = e.clientY < r.top + r.height / 2, d = dragL; dragL = null; if (!d || d.v === t.v) return;
  if (d.k === 'l') { const g = t.k === 'l' ? t.v : layerOf(t.v); if (g === d.v) return; layers = layers.filter(l => l !== d.v); layers.splice(layers.indexOf(g) + (up ? 1 : 0), 0, d.v); }
  else { const M = selected().includes(d.v) ? selected() : [d.v]; if (t.k === 'o' && M.includes(t.v)) return; objs = objs.filter(o => !M.includes(o)); for (const o of M) o.layer = t.k === 'l' ? t.v.id : t.v.layer; if (t.k === 'l') objs.push(...M); else objs.splice(objs.indexOf(t.v) + (up ? 1 : 0), 0, ...M); }
  commit();
}
function drawLayers() {
  const U = $('list'), rows = [], mark = (li, y) => { for (const q of U.children) delete q.dataset.drop; if (li) { const r = li.getBoundingClientRect(); li.dataset.drop = y < r.top + r.height / 2 ? 'up' : 'dn'; } };
  const dnd = (li, t) => { // 按住名稱拖曳；移動超過 5 像素才算拖，否則是點選
    li._t = t; const n = li.querySelector('.n'); n.onpointerdown = e => {
      if (e.button || e.pointerType === 'touch') return; const y0 = e.clientY; let on = false, over = null; const mv = e => { if (!on && Math.abs(e.clientY - y0) < 5) return; on = true; dragL = t; li.classList.add('drag'); const b = U.getBoundingClientRect(); if (e.clientY < b.top + 16) U.scrollTop -= 8; if (e.clientY > b.bottom - 16) U.scrollTop += 8; const q = document.elementFromPoint(e.clientX, e.clientY); over = q && q.closest('#list li'); if (over && !over._t) over = null; mark(over, e.clientY); };
      const up = e => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); li.classList.remove('drag'); if (!on) return; addEventListener('click', stopClick, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stopClick, true), 0); mark(); if (over && e.type === 'pointerup') dropAt(over._t, e, over); dragL = null; };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    };
  };
  for (const l of layers.slice().reverse()) {
    const L = inLayer(l), li = document.createElement('li'), shut = folded.has(l.id), n = button('', '', () => pickLayer(l), 'n'), t = document.createElement('span'), c = document.createElement('small'); li.className = 'layer' + (l.id === actL ? ' act' : ''); li.dataset.l = l.id; t.textContent = l.name; c.textContent = L.length; n.append(t, c); n.title = '點一下選取整層，點兩下改名'; n.ondblclick = () => renameLayer(l); if (l.hidden) n.style.opacity = .5;
    li.append(iconBtn(shut ? FOLD : UNFOLD, shut ? '展開圖層' : '收合圖層', () => { shut ? folded.delete(l.id) : folded.add(l.id); drawList(); }, true), n, iconBtn(EYE, l.hidden ? '顯示並車縫這個圖層' : '隱藏這個圖層（不車縫）', () => { l.hidden = !l.hidden; commit(); }, !l.hidden), iconBtn(l.lock ? LOCK : OPEN, l.lock ? '解除鎖定圖層' : '鎖定圖層', () => { l.lock = !l.lock; commit(); }, l.lock)); dnd(li, { k: 'l', v: l }); rows.push(li);
    if (!shut) for (const o of L.reverse()) {
      const li = document.createElement('li'), n = button('', '', e => { pickL = 'obj'; actL = o.layer; select(o.id, e.shiftKey || e.metaKey || e.ctrlKey); redraw(); }, 'n'), sw = document.createElement('i'), t = document.createElement('span'); li.className = 'ob' + (o.id === sel || sel && more.has(o.id) ? ' on' : ''); sw.style.background = o.color; t.textContent = `${objs.indexOf(o) + 1}. ${o.name}`; n.append(sw, t); if (isOff(o)) n.style.opacity = .5;
      li.append(n, iconBtn(EYE, o.hidden ? '顯示並車縫' : '隱藏（不車縫）', () => { o.hidden = !o.hidden; commit(); }, !o.hidden), iconBtn(o.lock ? LOCK : OPEN, o.lock ? '解除鎖定' : '鎖定', () => { o.lock = !o.lock; commit(); }, o.lock)); dnd(li, { k: 'o', v: o }); rows.push(li);
    }
  }
  if (!objs.length) { const li = document.createElement('li'); li.textContent = '還沒有圖形。用左側的工具開始畫，或加入內建圖形。'; rows.push(li); } U.replaceChildren(...rows);
}
/** 物件設定裡的「圖層」選單 */
function layerSelect(L) { const s = document.createElement('select'), same = L.every(o => o.layer === L[0].layer); if (!same) s.add(new Option('（不同圖層）', '')); for (const l of layers.slice().reverse()) s.add(new Option(l.name, l.id)); s.add(new Option('＋ 新圖層', 'new')); s.value = same ? L[0].layer : ''; s.onchange = () => { if (s.value) moveTo(L, s.value === 'new' ? addLayer('新圖層').id : +s.value); }; return s; }
function initLayers() {
  $('layerBtns').append(button('新增', '新增圖層', () => { const i = layers.findIndex(l => l.id === actL); actL = addLayer('新圖層', i + 1).id; pickL = 'layer'; sel = null; more.clear(); commit(); }), button('上移', '移到上面（較晚車縫）', () => shiftL(1)), button('下移', '移到下面（較早車縫）', () => shiftL(-1)), button('只看這層', '再按一次恢復全部', soloLayer), button('改名', '', () => { const l = layers.find(l => l.id === actL); if (l) renameLayer(l); }), button('往下合併', '併入下面的圖層', mergeDown), button('拆成多層', '圖層裡每個物件各自一層', explodeLayer), button('刪除圖層', '連同裡面的物件一起刪除，可以復原', dropLayer));
  const c = mk('input', { type: 'checkbox', checked: autoLay }), l = mk('label', { title: '畫好的色塊放在下面、線條放在上面、眼睛亮點最後繡。自己新增或改過名字的圖層不受影響' }, c, ' 畫圖自動分層'); l.style.cssText = 'display:flex;gap:6px;align-items:center;min-height:28px'; c.onchange = () => { autoLay = c.checked; keepFree(); }; $('layerBtns').append(l);
}
