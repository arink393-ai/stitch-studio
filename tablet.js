'use strict';
/* 平板作畫：觸控筆畫、手指移動畫面。雙指縮放平移，雙指點一下復原，三指點一下重做 */
const tab = { lens: true, on: false, penOnly: false, seen: false, right: false }, touch = { P: new Map(), G: null, own: null, penAt: -1e4, bad: new Set(), was: null, hold: 0, at: null, flip: null };
const keepTab = () => putLS('tablet', { on: tab.on, penOnly: tab.penOnly, seen: tab.seen, right: tab.right, lens: tab.lens });
/** 下筆前先記住，手勢或誤觸時才能完全還原 */
const markDown = () => ({ pen: pen && pen.map(p => p.slice()), resume, sel, more: [...more], picked: [...picked], wsel, wtint, parts: new Map([...wparts].map(([k, v]) => [k, new Set(v)])) });
function dropStroke() {
  if (drag && drag.m !== 'pan') stopDrag(); drag = null; const w = touch.was; if (w) { if (pen) { pen = w.pen || []; resume = w.resume; } if (!w.sel || objs.some(o => o.id === w.sel)) sel = w.sel; more = new Set(w.more); picked = new Set(w.picked); wsel = w.wsel; wtint = w.wtint; wparts = w.parts; } touch.was = null; mouse = null; snapMark = null; lineUp = []; clearTimeout(touch.hold); redraw();
}
/** 筆停住約 0.6 秒：拉直或變圓 */
function armHold(e) { const p = [e.clientX, e.clientY]; if (touch.at && near(p, touch.at) < 4) return; touch.at = p; clearTimeout(touch.hold); const still = e.pointerType === 'touch'; touch.hold = setTimeout(() => { if (still && drag && (drag.P ? runLenOf(drag.P) : near(inv({ clientX: p[0], clientY: p[1] }), inv(touch.from))) * zoom < 8) { const c = touch.from; if (canPick()) { dropStroke(); touch.own = null; touch.G = { n: 9, t: 0, far: 99, last: spread() }; pickAt(c); } } else holdTidy(); }, 600); }
/** 手指按住不動：吸取那裡的線色或底圖顏色 */
const canPick = () => ['brush', 'fill', 'line'].includes(tool);
function pickAt(e) {
  const p = inv(e), o = objs.length && !demo ? hit(p) : null; let c = o && o.color; if (!c && ref && ref.show) { const q = refAt(p); if (q) c = '#' + q.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); } if (!/^#[0-9a-f]{6}$/i.test(c || '')) return;
  tabInk(c); const d = $('tbPick'); d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; d.style.borderColor = c; d.hidden = false; clearTimeout(d.t); d.t = setTimeout(() => { d.hidden = true; }, 700);
}
function startStroke(e) { touch.from = { clientX: e.clientX, clientY: e.clientY }; touch.own = e.pointerId; touch.was = markDown(); touch.at = null; pointerDown(e); armHold(e); }
function spread() { const L = [...touch.P.values()].slice(0, 2), a = L[0], b = L[1] || a; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: L[1] ? Math.max(20, hyp(a.x - b.x, a.y - b.y)) : 0 }; }
function gesture(e) { const G = touch.G || (touch.G = { n: 0, t: e.timeStamp, far: 0 }); G.n = Math.max(G.n, touch.P.size); G.last = spread(); clearTimeout(touch.hold); if (G.n === 1 && canPick()) { const at = { clientX: e.clientX, clientY: e.clientY }; touch.hold = setTimeout(() => { if (touch.G === G && G.n === 1 && G.far < 10) { G.far = 99; pickAt(at); } }, 500); } }
function tabDown(e) {
  if (e.pointerType === 'mouse') { fat = 1; return pointerDown(e); }
  if (e.pointerType === 'pen') {
    fat = 1.4; touch.penAt = e.timeStamp; if (!tab.seen) { tab.seen = tab.penOnly = true; keepTab(); tabBar(); tell('偵測到觸控筆：現在由筆來畫，手指只移動畫面，手掌放在螢幕上也不會畫到。'); }
    if (touch.own !== null) dropStroke(); for (const id of touch.P.keys()) touch.bad.add(id); touch.P.clear(); touch.G = null; // 手掌先碰到螢幕
    if (e.button === 5 && tool !== 'erase') { touch.flip = tool; setTool('erase'); } return startStroke(e);
  }
  e.preventDefault(); fat = 2; if (touch.own !== null && !touch.P.has(touch.own) || e.timeStamp - touch.penAt < 80 || tab.penOnly && Math.max(e.width, e.height) > 70) { touch.bad.add(e.pointerId); return; }
  try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 已離開螢幕 */ } touch.P.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  if (touch.P.size === 1 && !tab.penOnly) return startStroke(e);
  if (touch.own !== null) { const s = touch.t0 ? e.timeStamp - touch.t0 : 0, long = drag && (drag.P ? runLenOf(drag.P) : drag.m === 'free' && pen ? runLenOf(pen.slice(drag.n - 1)) : 0) * zoom; if (s > 400 && long > 40 || drag && drag.moved) { touch.P.delete(e.pointerId); touch.bad.add(e.pointerId); return; } /* 已經在畫了，多碰到的手指不算 */ dropStroke(); touch.own = null; }
  gesture(e);
}
function tabMove(e) {
  if (e.pointerType === 'mouse') { if (!drag) fat = 1; return pointerMove(e); }
  if (e.pointerType === 'pen') { if (e.buttons) touch.penAt = e.timeStamp; if (touch.own === null || touch.own === e.pointerId) { pointerMove(e); if (touch.own !== null) armHold(e); } return; }
  if (touch.bad.has(e.pointerId)) return; const q = touch.P.get(e.pointerId); if (!q) return; const G = touch.G; if (G) { const was = G.far; G.far = Math.max(G.far, hyp(e.clientX - q.x0, e.clientY - q.y0)); if (was < 12 && G.far >= 12) { q.x = e.clientX; q.y = e.clientY; G.last = spread(); return; } } /* 超過 12 px 才算移動，從那一刻接起，畫面不會跳 */ q.x = e.clientX; q.y = e.clientY;
  if (!G) { if (touch.own === e.pointerId) { pointerMove(e); armHold(e); } return; } if (G.far < 12) return;
  const s = spread(), l = G.last, r = cv.getBoundingClientRect(); if (l.d && s.d) zoomAt(s.d / l.d, l.x - r.left, l.y - r.top); ox += s.x - l.x; oy += s.y - l.y; G.last = s; draw();
}
function tabUp(e, lost) {
  if (e.pointerType === 'mouse') return pointerUp(e); if (e.pointerType === 'pen') touch.penAt = e.timeStamp; if (touch.bad.delete(e.pointerId)) return; const G = touch.G; touch.P.delete(e.pointerId);
  if (touch.own === e.pointerId) { clearTimeout(touch.hold); touch.own = null; if (lost) dropStroke(); else { pointerUp(e); mouse = null; draw(); } touch.was = null; if (touch.flip) { setTool(touch.flip); touch.flip = null; } return; }
  if (!G) return; if (touch.P.size) { G.last = spread(); return; } touch.G = null; if (!lost && G.far < 12 && e.timeStamp - G.t < 450) { if (G.n === 2) undo(); else if (G.n === 3) redo(); }
}
/* ---------- 作畫畫面 ---------- */
const TABTOOLS = [['line', '畫筆', 'brush'], ['area', '塗色', 'brush'], ['fur', '毛流筆', 'brush'], ['', '圈色塊', 'fill'], ['', '描線', 'line'], ['', '點圖', 'tap'], ['', '橡皮擦', 'erase'], ['', '挖洞', 'hole'], ['', '修線', 'fix'], ['', '選取', 'select']];
const FURI = 'M3 16c2-5 4-8 7-11M7 17c1-5 4-9 7-12M12 17c0-4 2-8 5-10';
const AREA = 'M4 13l7-9 5 4-7 9zM2.5 17.5h15M7 9l5 4';
/** 目前工具的粗細：畫筆、塗色、橡皮擦、描線各記各的 */
function sizeNow() { if (tool === 'brush') { const [a, z] = PAINT[paintAs]; return { a, z, v: brushW(), set: v => { paintW[paintAs] = v; keepPaint(); } }; } if (tool === 'erase') return { a: .5, z: 20, v: brush, set: v => { brush = v; } }; if (tool === 'line') return { a: .8, z: 10, v: lineW, set: v => { lineW = v; autoW = false; keepFree(); } }; return null; }
function tabPick(t, as) { if (as) { paintAs = as; keepPaint(); } setTool(t); if (t === 'erase' && objs.length && !demo) { workOn = 'sew'; } if (t !== 'select' && t !== 'fix') { sel = null; more.clear(); } redraw(); tabBar(); }
function tabInk(c) { ink = c; autoInk = false; if (tool === 'select' && sel) { for (const o of selected()) if (!isLocked(o)) o.color = c; commit(); } toolOpts(); tabBar(); draw(); }
function tabBar() {
  if (!tab.on) return; const B = $('tbTools'); for (const b of B.children) b.setAttribute('aria-pressed', b.dataset.t === tool && (!b.dataset.as || b.dataset.as === paintAs));
  const s = sizeNow(), r = $('tbSize'), n = $('tbDot'); $('tbW').hidden = !s; if (s) { r.min = s.a; r.max = s.z; r.step = .1; r.value = s.v; $('tbMm').textContent = (+s.v).toFixed(1) + ' mm'; const d = Math.min(34, Math.max(3, s.v * zoom)); n.style.width = n.style.height = d + 'px'; n.style.background = tool === 'erase' ? '#fff' : ink; }
  const used = [...new Set(objs.filter(o => !demo && !isOff(o) && /^#[0-9a-f]{6}$/i.test(o.color)).map(o => o.color))].slice(-7), L = [...used, ...['#c62828', '#ef6c00', '#f4b400', '#2e7d32', '#1565c0', '#6a1b9a', '#f48fb1', '#6d4c41', '#1c1c1c', '#ffffff'].filter(c => !used.includes(c))].slice(0, 13); if (!L.includes(ink)) L[L.length - 1] = ink;
  const k = L.join() + ink; if ($('tbInks').dataset.k !== k) { $('tbInks').dataset.k = k; $('tbInks').replaceChildren(...L.map(c => { const b = button('', '線色 ' + c, () => tabInk(c)); b.style.background = c; b.setAttribute('aria-pressed', c === ink); return b; })); } $('tbAny').value = ink;
  $('tbFinger').checked = !tab.penOnly; $('tbUndo').disabled = $('bUndo').disabled; $('tbRedo').disabled = $('bRedo').disabled; $('tbSel').hidden = !(tool === 'select' && sel); $('tbDone').hidden = !(pen && pen.length > 1); $('tbSide').setAttribute('aria-pressed', document.body.classList.contains('side')); $('tbSend').hidden = !tab.home; $('tbOut').disabled = $('bExport').disabled;
}
function setTablet(on, keep = true) {
  tab.on = on; document.body.classList.toggle('tab', on); document.body.classList.remove('side'); $('tbMenu').hidden = true; if (keep) keepTab(); if (on) { tabPick('brush', paintAs); } else { setTool('select'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } requestAnimationFrame(() => fit(true));
}
/** 平板上存檔：開分享選單，可以直接 AirDrop 到電腦或存到「檔案」；不支援時回傳 false，改用下載 */
function shareFile(data, name, type) {
  let f; try { f = new File([data], name, { type }); if (!navigator.canShare || !navigator.canShare({ files: [f] })) return false; } catch (e) { return false; }
  navigator.share({ files: [f] }).catch(e => { if (e.name !== 'AbortError') { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }); return true;
}
if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
/** 把專案存回電腦：只有從「平板連線」開啟時才有 */
async function sendHome() { const b = $('tbSend'); b.disabled = true; try { const r = await fetch('/save?name=' + encodeURIComponent($('name').value || 'design'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...JSON.parse(snap()), ref: refData() }), signal: AbortSignal.timeout(20000) }), d = await r.json(); if (!r.ok) throw new Error(d.error); tell(`已存到電腦的「平板作品」資料夾：${d.file}`); } catch (e) { tell('沒有傳到電腦，設計還在平板上。請確認電腦的「平板連線」視窗還開著。'); } b.disabled = false; }
/** 放大鏡：用手指畫的時候，被手指蓋住的地方放大顯示在上方角落，十字就是下筆的位置 */
function drawLens(w, dpr) {
  const q = touch.P.get(touch.own); if (!tab.on || !tab.lens || !q || !drag || drag.m === 'pan') return; const r = cv.getBoundingClientRect(), x = q.x - r.left, y = q.y - r.top, R = Math.min(78, w * .16), k = 2.4, left = document.body.classList.contains('swap') ? 0 : 74, cx = x < w / 2 && y < R * 3.4 ? w - R - 14 - (left ? 0 : 74) : left + R + 14, cy = R + 74, s = R / k;
  if (!drawLens.c) drawLens.c = document.createElement('canvas'); const c = drawLens.c, n = Math.max(2, Math.round(s * 2 * dpr)); if (c.width !== n) c.width = c.height = n; const b = c.getContext('2d'); b.fillStyle = '#dfe5e7'; b.fillRect(0, 0, n, n); b.drawImage(cv, -Math.round((x - s) * dpr), -Math.round((y - s) * dpr));
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.save(); g.shadowColor = '#0006'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.fill(); g.restore(); g.clip(); g.drawImage(c, cx - R, cy - R, R * 2, R * 2); g.beginPath(); g.moveTo(cx - 9, cy); g.lineTo(cx + 9, cy); g.moveTo(cx, cy - 9); g.lineTo(cx, cy + 9); g.lineWidth = 3; g.strokeStyle = '#ffffffc0'; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#d3128f'; g.stroke(); g.restore(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.lineWidth = 2; g.strokeStyle = '#0b6b72'; g.stroke();
}
function initTablet() {
  const s = LS('tablet') || {}; tab.penOnly = !!s.penOnly; tab.right = !!s.right; tab.lens = s.lens !== false; document.body.classList.toggle('swap', tab.right); tab.seen = !!s.seen; const el = (t, id, ...k) => mk(t, { id }, ...k), icon = d => { const v = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); v.setAttribute('viewBox', '0 0 20 20'); v.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); v.append(p); return v; };
  const T = el('div', 'tbTools'); T.setAttribute('role', 'toolbar'); T.setAttribute('aria-label', '作畫工具'); for (const [as, n, t] of TABTOOLS) { const b = button('', n, () => tabPick(t, as)); b.append(icon(as === 'area' ? AREA : as === 'fur' ? FURI : TOOLS[t][2]), mk('span', { textContent: n })); b.dataset.t = t; b.dataset.as = as; T.append(b); }
  const id = (b, i) => { b.id = i; return b; }, size = el('input', 'tbSize'); size.type = 'range'; size.setAttribute('aria-label', '粗細'); size.oninput = () => { const s = sizeNow(); if (s) s.set(+size.value); toolOpts(); tabBar(); draw(); const v = $('tbPrev'), d = size.value * zoom, r = cv.getBoundingClientRect(); v.style.width = v.style.height = d + 'px'; v.style.left = r.left + r.width / 2 + 'px'; v.style.top = r.top + r.height / 2 + 'px'; v.style.background = tool === 'erase' ? '#fff' : ink; v.hidden = false; clearTimeout(v.t); v.t = setTimeout(() => { v.hidden = true; }, 800); };
  const any = el('input', 'tbAny'); any.type = 'color'; any.title = '其他顏色'; any.setAttribute('aria-label', '其他顏色'); any.onchange = () => tabInk(any.value); const fin = el('input', 'tbFinger'); fin.type = 'checkbox'; fin.onchange = () => { tab.penOnly = !fin.checked; keepTab(); }; const side = el('input', 'tbRight'); side.type = 'checkbox'; side.checked = tab.right; side.onchange = () => { tab.right = side.checked; document.body.classList.toggle('swap', tab.right); keepTab(); fit(true); };
  const lens = el('input', 'tbLens'); lens.type = 'checkbox'; lens.checked = tab.lens; lens.onchange = () => { tab.lens = lens.checked; keepTab(); };
  const force = mk('select'); for (const [v, t] of [[.45, '輕輕畫就會粗'], [.65, '標準'], [.9, '用力才會粗']]) force.add(new Option(t, v)); force.value = touchy; force.onchange = () => { touchy = +force.value; keepPaint(); };
  const menu = el('div', 'tbMenu', mk('label', {}, fin, '手指也可以畫'), mk('label', {}, side, '工具放右邊'), mk('label', {}, lens, '手指下方放大顯示'), mk('label', {}, '筆壓', force), button('符合畫面', '', () => { fit(true); menu.hidden = true; }), button('全螢幕', '', () => { const d = document.documentElement; menu.hidden = true; if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().catch(() => tell('這個瀏覽器不能切換全螢幕。')); else tell('請用瀏覽器的「加入主畫面」，再從主畫面開啟，就是全螢幕。'); }), button('載入底圖', '', () => { menu.hidden = true; $('rLoad').click(); }), button('只留主角', '去掉底圖的背景', () => { menu.hidden = true; $('rFig').click(); }), button('還原底圖', '把去掉的背景補回', () => { menu.hidden = true; $('rBack').click(); }), button('看向量圖', '看圖片描成的向量圖；再按一次看原圖', () => { menu.hidden = true; $('cVec').click(); }), button('存成 SVG', '把向量圖存成 SVG', () => { menu.hidden = true; $('cSvg').click(); }), button('開啟專案', '', () => { menu.hidden = true; $('bOpen').click(); }), button('儲存專案', '', () => { menu.hidden = true; $('bSave').click(); }), button('手勢說明', '', () => { menu.hidden = true; tell('兩指：縮放、移動畫面｜兩指點一下：復原｜三指點一下：重做｜手指按住不動：吸取顏色｜畫完停住不動：線變直、圈變圓'); }), button('回完整功能', '', () => setTablet(false))); menu.hidden = true;
  const top = el('div', 'tbTop', id(button('', '復原', undo), 'tbUndo'), id(button('', '重做', redo), 'tbRedo'), el('div', 'tbW', mk('span', { className: 'dot' }, el('i', 'tbDot')), size, el('span', 'tbMm')), id(button('完成', '完成這個圖形', () => { finish(false); tabBar(); }), 'tbDone'), el('div', 'tbSel', button('刪除', '', del), button('複製', '', dup), button('往下層', '', () => order(-1)), button('往上層', '', () => order(1)), button('改節點', '', () => { setTool('node'); tabBar(); })), mk('span', { className: 'sp' }), id(button('傳回電腦', '存到電腦的「平板作品」資料夾', sendHome), 'tbSend'), id(button('匯出 PES', '', () => { $('fmt').value = 'PES'; $('bExport').click(); }), 'tbOut'), id(button('圖層與設定', '', () => { document.body.classList.toggle('side'); tabBar(); }), 'tbSide'), id(button('更多', '', () => { menu.hidden = !menu.hidden; }), 'tbMore'));
  document.body.append(top, T, el('div', 'tbInk', el('div', 'tbInks'), any), menu, Object.assign(el('div', 'tbPick'), { hidden: true }), Object.assign(el('div', 'tbPrev'), { hidden: true })); for (const [a, b] of [['tbUndo', 'bUndo'], ['tbRedo', 'bRedo']]) $(a).append(...[...$(b).childNodes].map(n => n.cloneNode(true)));
  $('tbGo').onclick = () => setTablet(true); cv.onpointerdown = e => { menu.hidden = true; if (e.pointerType !== 'mouse') touch.t0 = touch.P.size ? touch.t0 : e.timeStamp; tabDown(e); tabBar(); }; cv.onpointermove = tabMove; cv.onpointerup = e => { tabUp(e, false); tabBar(); }; cv.onpointercancel = e => { tabUp(e, true); tabBar(); };
  for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, e => e.preventDefault(), { passive: false }); cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // iPad：不讓網頁自己縮放，也不跳出放大鏡
  const stats = drawStats; drawStats = () => { stats(); tabBar(); };
  if (location.port === '4180') fetch('/tablet', { signal: AbortSignal.timeout(3000) }).then(r => r.ok ? r.json() : null).then(d => { tab.home = !!(d && d.tablet); tabBar(); }).catch(() => {});
  if (s.on ?? (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches)) setTablet(true, false);
}
