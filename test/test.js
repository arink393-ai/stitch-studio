// 用獨立撰寫的解碼器讀回匯出檔，逐針比對。執行：node test/test.js
const S = require('../engine.js'), assert = require('assert');
const base = { color: '#cc0000', type: 'auto', kind: 'fill', rule: 'nonzero', angle: 45, spacing: .4, len: 4, runLen: 2.5, pull: .2, underlay: true, width: 3 };
let id = 0; const obj = (rings, o) => ({ ...base, id: ++id, rings, ...o });
const s8 = v => v > 127 ? v - 256 : v;
function readDST(b) {
  const W = [[1, 0, 0], [9, 0, 2], [3, 1, 0], [27, 1, 2], [81, 2, 2]]; let x = 0, y = 0, out = [], cc = 0, ended = false, n = 0;
  for (let i = 512; i < b.length; i += 3) {
    n++; let dx = 0, dy = 0; const bit = (B, k) => b[i + B] >> k & 1;
    for (const [w, B, k] of W) { dx += w * (bit(B, k) - bit(B, k + 1)); dy += w * (bit(B, 7 - k) - bit(B, 6 - k)); }
    const f = b[i + 2] & 0xC3; if (b[i + 2] === 0xF3) { ended = i + 3 === b.length; break; }
    if (f === 0xC3) { cc++; continue; } x += dx; y -= dy; if (f === 3) out.push([x, y]); }
  const h = Buffer.from(b.slice(0, 512)).toString('latin1');
  assert(ended); assert.equal(+h.match(/ST:\s*(\d+)/)[1], n); assert.equal(+h.match(/CO:\s*(\d+)/)[1], cc); return { out, cc };
}
function readEXP(b) { let x = 0, y = 0, out = [], cc = 0; for (let i = 0; i < b.length;) { if (b[i] === 0x80) { const c = b[i + 1]; if (c === 1) cc++; if (c === 4) { x += s8(b[i + 2]); y -= s8(b[i + 3]); } i += 4; } else { x += s8(b[i]); y -= s8(b[i + 1]); out.push([x, y]); i += 2; } } return { out, cc }; }
function readPES(b) {
  assert.equal(Buffer.from(b.slice(0, 8)).toString(), '#PES0001'); const p = b[8] | b[9] << 8; assert.equal(Buffer.from(b.slice(p, p + 3)).toString(), 'LA:');
  const n = b[p + 48] + 1, q = p + 512, len = b[q + 2] | b[q + 3] << 8 | b[q + 4] << 16; let i = q + 16, x = 0, y = 0, out = [], cc = 0, trims = 0;
  for (;;) {
    if (b[i] === 0xFF) { assert.equal(i + 1, q + len); break; } if (b[i] === 0xFE) { assert.equal(b[i + 1], 0xB0); cc++; i += 3; continue; }
    let j = 0; const rd = () => { if (b[i] & 0x80) { j |= b[i] & 0x30; let v = (b[i] & 15) << 8 | b[i + 1]; i += 2; return v > 2047 ? v - 4096 : v; } const v = b[i++]; return v > 63 ? v - 128 : v; };
    const dx = rd(), dy = rd(); if (j & 0x20) trims++; x += dx; y += dy; if (!j) out.push([x, y]); }
  assert.equal(n, cc + 1); assert.equal(b.length, q + len + 228 * (n + 1)); const w = b[q + 8] | b[q + 9] << 8, h = b[q + 10] | b[q + 11] << 8;
  for (const [a, c] of out) assert(Math.abs(a) <= w / 2 + 1 && Math.abs(c) <= h / 2 + 1, 'PES 未置中'); return { out, cc, trims };
}
function check(name, objs) {
  const p = S.build(objs), U = S.units(p).filter(s => s.c === 0), key = [];
  assert(U.length > 5, name); for (const s of p.cmds) assert(isFinite(s.x) && isFinite(s.y));
  for (const s of U) key.push([s.x, s.y]);
  for (const r of [readDST(S.toDST(p, name)), readEXP(S.toEXP(p)), readPES(S.toPES(p, name))]) { assert.deepEqual(r.out, key, name); assert.equal(r.cc, p.colors.length - 1); if (r.trims !== undefined) assert.equal(r.trims, p.cmds.filter(s => s.c === 2).length - 1, 'PES 剪線數'); }
  let mx = 0; for (let i = 1; i < p.cmds.length; i++) if (p.cmds[i].c === 0) mx = Math.max(mx, Math.hypot(p.cmds[i].x - p.cmds[i - 1].x, p.cmds[i].y - p.cmds[i - 1].y)); assert(mx <= 10.01, name + ' ' + mx);
  console.log('ok', name.padEnd(16), U.length + ' 針', 'trim ' + p.cmds.filter(s => s.c === 2).length, '最長 ' + mx.toFixed(1), p.box.w.toFixed(1) + '×' + p.box.h.toFixed(1)); return p;
}
/** 覆蓋率：圖形內離任何針跡線 <=0.45mm 的比例；外溢：針點落在圖形外 >0.8mm 的數量 */
function coverage(name, o, min) {
  const p = S.build([o]), b = S.bbox(o.rings), segs = []; for (let i = 1; i < p.cmds.length; i++) if (p.cmds[i].c === 0) segs.push([p.cmds[i - 1], p.cmds[i]]);
  const near = (x, y, r) => segs.some(([a, c]) => { const l = (c.x - a.x) ** 2 + (c.y - a.y) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a.x) * (c.x - a.x) + (y - a.y) * (c.y - a.y)) / l)) : 0; return Math.hypot(a.x + t * (c.x - a.x) - x, a.y + t * (c.y - a.y) - y) < r; });
  let n = 0, k = 0, out = 0, m = 0; for (let x = b.x0; x < b.x1; x += .7) for (let y = b.y0; y < b.y1; y += .7) { if (S.inside(o.rings, x, y, o.rule)) { n++; if (near(x, y, .45)) k++; } else if (![0, 1, 2, 3, 4, 5, 6, 7].some(q => S.inside(o.rings, x + Math.cos(q * .785), y + Math.sin(q * .785), o.rule))) { m++; if (near(x, y, .2)) out++; } }
  console.log('   覆蓋', name, (k / n * 100).toFixed(1) + '%', '外溢取樣', out + '/' + m); assert(k / n > min, name); assert(out <= m * .01 + 1, name + ' 外溢');
}
const kinds = ['circle', 'square', 'polygon', 'star', 'heart', 'flower', 'ring', 'moon', 'spiral', 'wave', 'mandala'];
for (const k of kinds) {
  const line = ['spiral', 'wave'].includes(k), r = S.shape(k, 6, 25), rule = k === 'mandala' ? 'evenodd' : 'nonzero';
  check(k, [obj(r, { kind: line ? 'line' : 'fill', rule })]); if (!line) { coverage(k, obj(r, { rule, type: 'tatami' }), .985); for (const type of ['satinfill', 'run', 'bean', 'satinline']) check(k + ' ' + type, [obj(r, { type, rule })]); }
}
check('多色', [obj(S.shape('circle', 5, 40)), obj(S.shape('star', 5, 25), { color: '#ffdd00' }), obj(S.shape('ring', 5, 10), { color: '#0000ff' }), obj(S.shape('heart', 5, 5))]);
const far = (dx, dy, o) => obj(S.shape('star', 5, 30).map(r => ({ ...r, pts: r.pts.map(p => [p[0] + dx, p[1] + dy]) })), o);
check('長跳線', [far(-120, -60), far(120, 60, { color: '#1565c0' }), far(-120, 60)]);
check('寬緞面', [obj(S.shape('wave', 3, 90), { kind: 'line', type: 'satinline', width: 12 })]);
// 路徑解析：相對座標、黏在一起的弧線旗標、平滑曲線
const c = S.parsePath('M10 0a10 10 0 11-20 0 10 10 0 0120 0z'); const bb = S.bbox(c); assert(Math.abs(bb.w - 20) < .05 && Math.abs(bb.h - 20) < .05 && c[0].closed);
assert.equal(S.parsePath('m0 0h10v10h-10z m20,0 l5 5-5 5z').length, 2); assert.deepEqual(S.parsePath('m0 0h10v10h-10z m20,0 l5 5')[1].pts[0], [20, 0]);
S.parsePath('M0 0Q5 10 10 0T20 0C1e1-.5.5.5 3 3S4 4 5 5').forEach(r => r.pts.forEach(p => assert(isFinite(p[0]) && isFinite(p[1]))));
// 花樣：每種效果都要能匯出、裁切在圖形內（蕾絲花邊除外）、顏色數正確
for (const fx of Object.keys(S.FX)) for (const two of [true, false]) for (const [k, n, R] of [['circle', 5, 30], ['star', 5, 35], ['ring', 5, 30], ['heart', 5, 25]]) {
  const o = obj(S.shape(k, n, R), { fx, fxTwo: two, fxColor: '#ffcc00', fxSize: 4, fxGap: 4, fxAngle: 30 }), p = check(fx + (two ? '2 ' : '1 ') + k, [o]); assert.equal(p.colors.length, two ? 2 : 1);
  if (fx !== 'lace') for (const c of p.cmds) if (c.c === 0) assert([0, .5, 1].some(d => Array.from({ length: 12 }, (_, i) => S.inside(o.rings, c.x + d * Math.cos(i * .5236), c.y + d * Math.sin(i * .5236), o.rule)).some(Boolean)), fx + ' 超出圖形');
}
// 自由打版：緞面柱、鋸齒、E 字針、逐針、方向、起針點、剪線方式
{ const rail = (f, n = 40) => ({ closed: false, pts: Array.from({ length: n }, (_, i) => f(i / (n - 1))) }), arc = r => rail(t => [r * Math.cos(t * 2.5), r * Math.sin(t * 2.5)]), col = (a, b, o) => obj([a, b], { kind: 'column', type: 'column', ...o });
  for (const [n, a, b] of [['直柱', rail(t => [t * 40, 0]), rail(t => [t * 40, 3])], ['漸寬', rail(t => [t * 40, 0]), rail(t => [t * 40, t * 11])], ['急彎', arc(4), arc(9)], ['尖端', rail(t => [t * 30, -3 * Math.sin(t * Math.PI)]), rail(t => [t * 30, 3 * Math.sin(t * Math.PI)])]]) {
    const o = col(a, b), p = check('緞面柱 ' + n, [o]), P = [...a.pts, ...b.pts.slice().reverse()], c = { rings: [{ closed: true, pts: P }], rule: 'nonzero' };
    for (const q of p.cmds) if (q.c === 0) assert([0, .15, .3, .45].some(d => Array.from({ length: 36 }, (_, k) => S.inside(c.rings, q.x + d * Math.cos(k * .1745), q.y + d * Math.sin(k * .1745), 'nonzero')).some(Boolean)), '緞面柱超出 ' + n);
    const L = p.cmds.filter(q => q.c === 0), dirs = ['f', 'r'].map(dir => S.objectRuns({ ...o, dir }, [999, 0])[0]), mid = [(a.pts[0][0] + b.pts[0][0]) / 2, (a.pts[0][1] + b.pts[0][1]) / 2], dd = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]); assert(dd(dirs[0][0], mid) < dd(dirs[1][0], mid)); assert(dd(dirs[0][dirs[0].length - 1], mid) > 5, '應停在尾端'); assert(L.length > 100); }
  const w = S.shape('wave', 3, 25), big = S.shape('circle', 5, 20); for (const type of ['zigzag', 'estitch']) { check(type + ' 線', [obj(w, { kind: 'line', type })]); check(type + ' 外框', [obj(big, { type })]); }
  check('逐針', [obj([{ closed: false, pts: [[0, 0], [5, 5], [10, 0], [15, 5], [40, 0]] }, { closed: false, pts: [[0, 20], [5, 25], [9, 20]] }], { kind: 'manual', type: 'raw' })]);
  for (const type of ['tatami', 'run', 'satinline']) { const st = type === 'tatami' ? [3, 4] : big[0].pts[7], p = check('起針點 ' + type, [obj(big, { type, start: st })]); assert(Math.hypot(p.cmds[0].x - st[0], p.cmds[0].y - st[1]) < 1.8, '起針點 ' + type); }
  const line = x => [{ closed: false, pts: [[x, 0], [x + 10, 0]] }], T = trim => { const p = check('剪線 ' + trim, [obj(line(0), { kind: 'line', type: 'run' }), obj(line(25), { kind: 'line', type: 'run', trim })]); return [p.cmds.filter(q => q.c === 2).length, p.cmds.filter(q => q.c === 1).length]; };
  assert.deepEqual(['auto', 'cut', 'keep', 'run'].map(T), [[2, 2], [2, 2], [1, 2], [1, 1]]); const near = S.build([obj(line(0), { kind: 'line', type: 'run' }), obj(line(10.2), { kind: 'line', type: 'run', trim: 'cut' })]); assert.equal(near.cmds.filter(q => q.c === 2).length, 2); }
// 描邊：圓環應得到外圈與洞，面積準確；斜接像素不可斷環
{ const N = 200, A = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - 100, y - 100), f = v => Math.max(0, Math.min(1, v + .5)); A[y * N + x] = 255 * f(80 - d) * f(d - 50); }
  const t = S.trace(A, N, N); assert.equal(t.length, 2); assert(Math.abs(S.bbox([{ pts: t[0] }]).w - 160) < 1); const rings = t.map(p => ({ closed: true, pts: p.map(q => [q[0] / 5, q[1] / 5]) }));
  const two = [...rings, ...rings.map(r => ({ closed: true, pts: r.pts.map(p => [p[0] + 40, p[1]]) }))]; assert.equal(S.parts(two).length, 2); check('文字物件', [obj(two, { groups: [2, 2], rule: 'evenodd' })]);
  const D = new Uint8Array(16); D[5] = D[10] = 255; assert(S.trace(D, 4, 4).every(p => p.every(q => q.every(isFinite)))); }
// 照片：合成圖（白底、紅圓、藍方塊、綠細線、單點雜訊）
{ const P = require('../photo.js'), W = 240, H = 180, d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = Math.hypot(x - 70, y - 90) < 45 ? [200, 30, 30] : x > 140 && x < 210 && y > 40 && y < 110 ? [20, 60, 180] : y > 140 && y < 147 && x > 130 ? [30, 140, 60] : (x * 7 + y * 13) % 997 === 0 ? [0, 0, 0] : [250, 250, 250]; d.set([...c, 255], (y * W + x) * 4); }
  const mm = g => g.rings.map(r => ({ closed: true, pts: r.pts.map(p => [p[0] / 4, p[1] / 4]) })), mk = L => L.map((g, i) => obj(mm(g), { groups: g.groups, mixed: true, rule: 'evenodd', color: g.color, angle: i * 30 }));
  const all = P.segment(d, W, H, { colors: 6, radius: 3, minPx: 40 }), no = P.segment(d, W, H, { colors: 6, radius: 3, minPx: 40, removeBg: true }); assert.equal(all.length, 4); assert.equal(no.length, 3); assert(no.every(g => g.groups.length === 1)); check('照片去背', mk(no)); check('照片全圖', mk(all));
  const g = new Uint8ClampedArray(d); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.set([x, x, x].map(v => v * 255 / W).concat(255), (y * W + x) * 4); const L = P.lines(g, W, H, 60, 45, { row: 1.2 }); check('照片線條', [obj(L, { kind: 'photo', type: 'raw' })]);
  const n = f => L.flatMap(r => r.pts).filter(f).length; assert(n(p => p[0] < 15) > 2 * n(p => p[0] > 45), '深處應較密'); }
// 插畫模式：米色底、黑框白圓、藍色塊、短線、帶反光的黑眼睛
{ const P = require('../photo.js'), W = 400, H = 400, d = new Uint8ClampedArray(W * H * 4), seg = (x, y, a, b, c, e) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2))); return Math.hypot(a + t * (c - a) - x, b + t * (e - b) - y); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = Math.hypot(x - 200, y - 200), e = Math.hypot(x - 160, y - 170), c = Math.abs(r - 120) < 6 || seg(x, y, 200, 260, 260, 250) < 5 || e < 28 && Math.hypot(x - 152, y - 162) > 9 ? [40, 30, 32] : r < 120 ? [254, 250, 252] : x > 340 && y < 80 ? [180, 220, 245] : [250, 244, 228]; d.set([...c, 255], (y * W + x) * 4); }
  const o = { colors: 5, ppm: 10, minMm2: .7, minLen: .6 }, A = P.cartoon(d, W, H, o), B = P.cartoon(d, W, H, { ...o, removeBg: true }), at = (F, x, y) => F.fills.filter(g => S.inside(g.rings, x, y, 'evenodd')).pop(); assert(at(A, 20, 20) && !at(B, 20, 20), '去背'); assert(at(B, 200, 210) && at(B, 200, 83), '色塊要延伸到線下'); assert.equal(A.strokes.length, 1); { const w = A.strokes[0].rails.map(([a]) => { const q = a[a.length >> 1]; return Math.abs(Math.hypot(q[0] - 200, q[1] - 200) - 120) < 12 ? '框' : Math.hypot(q[0] - 160, q[1] - 170) < 32 ? '眼睛細邊' : seg(q[0], q[1], 200, 260, 260, 250) < 9 ? '短線' : '多餘'; }).sort(); assert.deepEqual(w, ['框', '短線'].sort(), '每條線剛好一筆，填滿的眼睛上不再疊線'); }
  const eye = at(A, 175, 180); assert(eye && eye.ink && at(A, 152, 162) !== eye, '眼睛填滿並留反光'); for (const [a, b] of A.strokes[0].rails) assert.equal(a.length, b.length); assert(A.fills[0].bg && !B.fills.some(f => f.bg), '背景獨立成一塊'); { const w = B.fills.find(f => S.inside(f.rings, 200, 210, 'evenodd')); assert.equal(w.rings.length, 1, '白底要完整鋪滿，不因眼睛和短線挖洞'); } const mm = R => R.map(p => ({ closed: true, pts: p.pts.map(q => [q[0] / 10, q[1] / 10]) }));
  const p = check('插畫', [...B.fills.map(g => obj(mm(g.rings), { groups: g.groups, mixed: true, rule: 'evenodd', color: g.color })), ...B.strokes.map(g => obj(g.rails.flat().map(P => ({ closed: false, pts: P.map(q => [q[0] / 10, q[1] / 10]) })), { kind: 'column', type: 'column', color: g.color }))]); assert(p.box.w < 33, '40 mm 寬的底不應車縫，只剩圓和右上藍塊'); }
// 走線不可斜壓在已繡好的針列上：中間有洞、上寬下窄、會分成好幾區的色塊
{ const R = [{ closed: true, pts: [[0, 0], [60, 0], [60, 40], [40, 40], [40, 25], [20, 25], [20, 50], [0, 50]] }, { closed: true, pts: [[10, 8], [10, 16], [18, 16], [18, 8]] }, { closed: true, pts: [[45, 10], [45, 30], [52, 30], [52, 10]] }];
  for (const angle of [0, 45, -20, 70, 90, 10, -70]) { const o = obj(R, { type: 'tatami', angle, rule: 'evenodd' }), th = -angle * Math.PI / 180, C = S.build([o]).cmds, y = p => (p.x * Math.sin(th) + p.y * Math.cos(th)) / o.spacing - .5, x = p => p.x * Math.cos(th) - p.y * Math.sin(th), seg = []; for (let i = 1; i < C.length; i++) if (C[i].c === 0 && C[i - 1].c === 0) seg.push([C[i - 1], C[i]]);
    const row = ([a, b]) => Math.abs(y(a) - Math.round(y(a))) < .03 && Math.abs(y(a) - y(b)) < .03, rows = new Map(); let bad = 0; seg.forEach(([a, b], i) => { if (row([a, b])) { const k = Math.round(y(a)); if (!rows.has(k)) rows.set(k, []); rows.get(k).push([i, Math.min(x(a), x(b)), Math.max(x(a), x(b))]); } });
    seg.forEach(([a, b], i) => { const l = Math.hypot(a.x - b.x, a.y - b.y); if (l < 1 || row([a, b]) || l < 3.2 && Math.abs(y(a) - y(b)) < 1.05) return; const n = Math.ceil(l / .2); for (let k = 1; k < n; k++) { const q = { x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }, e = Math.round(y(q)), X = x(q), hit = (e, late) => (rows.get(e) || []).some(r => X > r[1] && X < r[2] && (late ? r[0] > i : r[0] < i)); if (Math.abs(y(q) - e) < .35 && hit(e) && ![e - 1, e, e + 1].some(z => hit(z, true))) bad += l / n; } }); assert(bad < 1.5, `角度 ${angle} 有 ${bad.toFixed(1)} mm 走線露在外面`); } }
// 自動轉換的短跳線：露在外面就剪，藏在自己的色塊裡就不剪
{ const two = g => [{ closed: true, pts: [[0, 0], [10, 0], [10, 1.5], [0, 1.5]] }, { closed: true, pts: [[10 + g, 0], [20 + g, 0], [20 + g, 1.5], [10 + g, 1.5]] }], n = x => S.build([obj(two(2), { groups: [1, 1], mixed: true, type: 'tatami', angle: 90, rule: 'evenodd', ...x })]).cmds.filter(c => c.c === 2).length; assert.equal(n({ auto: true }), 2); assert.equal(n({}), 1); }
// 眼睛：緞面填色被反光分成好幾區，交界不可漏縫
{ const cir = (x, y, a, b = a, n = 60) => ({ closed: true, pts: Array.from({ length: n }, (_, i) => [x + a * Math.cos(i / n * 2 * Math.PI), y + b * Math.sin(i / n * 2 * Math.PI)]) }), R = [cir(0, 0, 4.3), cir(.6, -1.6, 2.2, 1.5), cir(-2.3, .9, .7, .9), cir(.5, 2.3, .7, .5)];
  for (const edge of [false, true]) for (const angle of [0, 90, 30, -50]) { const C = S.build([obj(R, { type: 'satinfill', angle, angleAuto: false, rule: 'evenodd', underlay: false, pull: .1, ...(edge && { edge }) })]).cmds, seg = []; for (let i = 1; i < C.length; i++) if (C[i].c === 0 && C[i - 1].c < 2) seg.push([C[i - 1], C[i]]); let miss = 0; const dr = (p, r) => { let d = Infinity; for (const g of r) for (let i = 0; i < g.pts.length; i++) d = Math.min(d, Math.hypot(g.pts[i][0] - p[0], g.pts[i][1] - p[1])); return d; };
    for (let y = -4.3; y < 4.3; y += .1) for (let x = -4.3; x < 4.3; x += .1) { if (!S.inside(R, x, y, 'evenodd') || dr([x, y], R) < .3) continue; if (!seg.some(([a, b]) => { const u = b.x - a.x, v = b.y - a.y, l = u * u + v * v, t = l ? Math.max(0, Math.min(1, ((x - a.x) * u + (y - a.y) * v) / l)) : 0; return Math.hypot(a.x + t * u - x, a.y + t * v - y) < .22; })) miss++; } assert(miss <= 1, `眼睛 ${angle}° 漏 ${(miss / 100).toFixed(2)} mm²`); } }
// 眼睛轉換：身體在眼睛下鏤空、深色留洞、亮點獨立；星形嘴巴不算眼睛
{ const P = require('../photo.js'), W = 400, H = 300, D = new Uint8ClampedArray(W * H * 4), c = (x, y, X, Y, r) => (x - X) ** 2 + (y - Y) ** 2 < r * r; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = [240, 225, 190]; if (c(x, y, 200, 150, 130)) q = [30, 25, 25]; if (c(x, y, 200, 150, 122)) q = [255, 255, 255]; if (c(x, y, 150, 130, 42)) q = [30, 25, 25]; if (c(x, y, 142, 118, 15)) q = [255, 255, 255]; const i = (y * W + x) * 4; D.set([...q, 255], i); }
  const o = { colors: 4, ppm: 10, minMm2: .7, minLen: .6 }, at = (f, x, y) => S.inside(f.rings, x, y, 'evenodd'), a = P.cartoon(D, W, H, { ...o, eyes: true }), b = P.cartoon(D, W, H, o), ink = R => R.fills.find(f => f.ink), under = R => R.fills.filter(f => !f.ink && !f.bg);
  assert(a.light && at(a.light, 142, 118) && !at(a.light, 175, 150), '亮點獨立'); assert(!at(ink(a), 142, 118) && at(ink(a), 175, 150), '反光挖空'); assert(!a.fills.some(f => !f.ink && at(f, 150, 140)), '眼睛底下鏤空'); assert(under(a).some(f => at(f, 230, 180)), '身體仍完整'); assert(!b.light && under(b).some(f => at(f, 150, 140)), '關閉時維持原樣'); }
// 分開的亮點之間要剪線，不可拉線橫過深色
{ const q = (x, y) => ({ closed: true, pts: [[x, y], [x + 2, y], [x + 2, y + 2], [x, y + 2]] }), f = apart => S.build([obj([q(0, 0), q(2.9, 0)], { pull: .15, auto: true, apart })]).cmds, cross = C => C.some((c, i) => i && c.c === 0 && C[i - 1].c < 2 && (c.x - 2.45) * (C[i - 1].x - 2.45) < 0); assert(!cross(f(true)), '亮點之間沒有拉線'); assert(f(true).filter(c => c.c === 2).length === 2, '亮點之間剪線'); }
// 自動剪線設定
{ const q = (x, w = 2) => ({ closed: true, pts: [[x, 0], [x + w, 0], [x + w, w], [x, w]] }), L = [obj([q(0)], { id: 1 }), obj([q(4)], { id: 2 }), obj([q(16)], { id: 3 })], n = (opt, O = L) => S.build(O, opt).cmds.filter(c => c.c === 2).length;
  assert.equal(n({ autoTrim: false }), 1, '關閉時只剪結尾'); assert.equal(n({ trimAt: 20 }), 1, '長度門檻'); assert.equal(n({ trimAt: 5 }), 2, '只剪遠的'); assert.equal(n({ trimAt: 20, bare: true }), 3, '露出的短跳線也剪'); assert.equal(n({ autoTrim: false }, [L[0], { ...L[1], trim: 'cut' }]), 2, '個別指定一定剪'); assert.equal(n({ bare: true }, [L[0], { ...L[1], trim: 'keep' }]), 1, '個別指定不剪'); }
// 鋼筆曲線：控制桿、加點不變形
{ const src = require('fs').readFileSync(require('path').join(__dirname, '../tools.js'), 'utf8'), cutOut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b)), T = new Function(`const hyp = Math.hypot, near = (a, b) => hyp(a[0] - b[0], a[1] - b[1]), lim = (v, a, b) => Math.max(a, Math.min(b, v)); ${cutOut('function curvePts(', 'const renode')} ${cutOut('function splitSeg(', 'function addNode(')} return { curvePts, splitSeg, armsOf, pullArm };`)();
  const k = 5.523, C = [[10, 0, 1, 0, -k, 0, k], [0, 10, 1, k, 0, -k, 0], [-10, 0, 1, 0, k, 0, -k], [0, -10, 1, -k, 0, k, 0]], off = P => Math.max(...P.map(p => Math.abs(Math.hypot(p[0], p[1]) - 10))); assert(off(T.curvePts(C, true)) < .01, '控制桿畫出正圓');
  T.splitSeg(C, true, { i: 3, j: 82, t: .5 }); T.splitSeg(C, true, { i: 0, j: 7, t: .2 }); assert(C.length === 6 && off(T.curvePts(C, true)) < .01, '加點後仍是正圓');
  const q = [0, 0, 1, -4, 0, 4, 0]; T.pullArm(q, 1, [0, 6], false); assert(Math.abs(q[3]) < 1e-9 && Math.abs(q[4] + 4) < 1e-9, '平滑點兩側同一直線'); T.pullArm(q, 1, [5, 5], true); assert(q[2] === 0 && Math.abs(q[4] + 4) < 1e-9, '轉折點各自獨立'); }
// 特殊填色：針點留在圖形內、曲線填色要蓋滿；刺繡檔讀寫來回一致
for (const t of Object.keys(S.FILLS)) for (const k of ['heart', 'ring']) { const o = obj(S.shape(k, 5, 25), { type: t, cell: 3, motif: 'star', underlay: false, pull: 0, fringe: 0 }), st = S.build([o]).cmds.filter(c => c.c === 0), big = S.offset(o.rings, 'nonzero', t === 'crossfill' ? 3 : .3); assert(st.length > 60 && st.every(c => S.inside(big, c.x, c.y, 'evenodd')), `${t} ${k} 不可超出圖形`); }
for (const t of Object.keys(S.LINES)) assert(S.build([obj(S.shape('wave', 5, 25), { kind: 'line', type: t, cell: 3 })]).cmds.length > 60, t);
{ const p = S.build([obj(S.shape('heart', 5, 20)), obj(S.shape('star', 5, 28), { color: '#0000ff' })]), n = q => S.units(q).map(c => c.c === 0 ? [c.x, c.y].join() : c.c).filter(c => typeof c === 'string');
  for (const f of ['PES', 'DST', 'EXP']) { const B = S.readStitches(S['to' + f](p, 'x'), f.toLowerCase()), q = S.build(B.map(b => obj(b.runs.map(r => ({ pts: r })), { kind: 'manual', type: 'raw', seq: true, color: b.color }))); assert.deepStrictEqual(n(q), n(p), f + ' 讀寫來回一致'); } assert.throws(() => S.readStitches(new Uint8Array(20), 'pes')); }
{ const b = S.bbox(S.offset(S.shape('square', 4, 10), 'nonzero', 2)); assert(Math.abs(b.w - (S.bbox(S.shape('square', 4, 10)).w + 4)) < .15, '平移外框 2 mm'); }
{ // 大圖分框：每框放得進去、拼起來不漏針
  const p = S.build([obj(S.shape('flower', 6, 90)), obj(S.shape('circle', 5, 30), { color: '#0000ff' })]), q = S.splitPlan(p, 100, 100), seen = new Set(); assert(q.nx > 1 && q.ny > 1);
  for (const t of q.tiles) { const z = S.build(t.blocks.map(b => obj(b.runs.map(r => ({ pts: r })), { kind: 'manual', type: 'raw', seq: true, color: b.color }))); assert(z.box.w <= 100 && z.box.h <= 100, '分框要放得進繡框'); assert(t.blocks.some(b => b.mark), '每框都有對位記號'); for (const b of t.blocks) for (const r of b.runs) for (const c of r) seen.add(Math.round(c[0] * 10) + ',' + Math.round(c[1] * 10)); }
  assert(p.cmds.filter(c => c.c === 0).every(c => seen.has(Math.round(c.x * 10) + ',' + Math.round(c.y * 10))), '分框不可漏針'); }
{ const p = S.build([obj(S.shape('heart', 5, 20)), obj(S.shape('star', 5, 28), { color: '#0000ff' })]), n = q => S.units(q).filter(c => c.c === 0).map(c => [c.x, c.y].join()), B = S.readStitches(S.toJEF(p), 'jef'); assert.deepStrictEqual(n(S.build(B.map(b => obj(b.runs.map(r => ({ pts: r })), { kind: 'manual', type: 'raw', seq: true, color: b.color })))), n(p), 'JEF 讀寫來回一致'); }
{ const m = S.motifFrom(S.shape('heart', 5, 10)); assert(m[0][0] === 0 && m[m.length - 1][0] === 1 && m.every(q => q[0] >= -.01 && q[0] <= 1.01), '自製圖案由左到右一筆'); }
{ // 彎曲針向：針跡不超出圖形、針不過長、跟著弧線轉向
  const G = Array.from({ length: 21 }, (_, i) => { const t = (i / 20 - .5) * Math.PI / 2; return [25 * Math.sin(t), 25 * Math.cos(t) - 25]; }), R = S.shape('circle', 5, 20), p = S.build([obj(R, { type: 'tatami', guide: G, underlay: false })]), st = p.cmds.filter(c => c.c === 0);
  assert(st.every(c => Math.hypot(c.x, c.y) < 21.2), '彎曲針向不可超出圖形'); let L = [], mx = 0; st.forEach((c, i) => { if (!i) return; const q = st[i - 1], l = Math.hypot(c.x - q.x, c.y - q.y); mx = Math.max(mx, l); if (l > 1.2 && c.x < -8 && q.x < -8) L.push(Math.abs(Math.atan((c.y - q.y) / (c.x - q.x || 1e-9))) * 180 / Math.PI); }); assert(mx < 9, '彎曲針向針長'); L.sort((a, b) => a - b); assert(L[L.length >> 1] > 12, '左側的針要跟著弧線傾斜'); }
/* PE-Design 可編輯物件：真實檔案（來源見 test/pes/README.md），重產的針跡外框要和原檔相符 */
{ const P = require('../pes.js'), fs = require('fs'), D = { ...base, runLen: 2, cell: 3, trim: 'auto', fx: '' }, bx = R => { const b = S.bbox(R.map(pts => ({ pts }))); return [b.w, b.h]; };
  for (const [f, n, kinds] of [['a01-rect-applique', 5, 'fill,line,line,line,line'], ['hole-sewing-pentagon-star', 4, 'fill,fill,fill'], ['m11-curve-4', 1, 'column'], ['r15-rect-text', 2, 'fill,line,fill']]) {
    const B = new Uint8Array(fs.readFileSync(`${__dirname}/pes/${f}.pes`)), d = P.parse(B); assert.equal(d.left, ''); assert.equal(d.list.length, n); assert.equal(d.ver, 11);
    const c = P.convert(d, { text: t => ({ t, rings: S.shape('square', 4, t.size / 2), groups: [1], note: '' }) }); assert.equal(c.objs.map(o => o.kind).join(), kinds);
    if (f !== 'r15-rect-text') { const q = S.build(c.objs.map((o, i) => ({ ...D, ...o, id: i + 1 }))).box, e = bx(S.readStitches(B, 'pes').flatMap(b => b.runs)); assert(Math.abs(q.w - e[0]) < .6 && Math.abs(q.h - e[1]) < .6, `${f} ${q.w}×${q.h} 原檔 ${e}`); } else { const t = c.objs[2].text; assert.equal(t.s + t.font + t.size, 'ALato10'); }
    for (const cut of [B.slice(0, B.length >> 1), B.slice(0, 700)]) try { P.parse(cut); } catch (e) { assert(!/RangeError|TypeError/.test(e.name), `${f} 截斷檔 ${e}`); }
    console.log('ok PES 物件', f, c.objs.length, '個'); }
  assert.equal(P.parse(new Uint8Array(S.toPES(S.build([obj(S.shape('circle', 5, 20))]), 'X'))), null); }
{ // 有洞的色塊會分區繡，區與區之間不可留下長針
  const box = { closed: true, pts: [[-20, -20], [20, -20], [20, 20], [-20, 20]] }, holes = [[[-8, -8], [8, -8], [0, 8]], [[-10, -3], [10, -3], [10, 3], [-10, 3]], [[-12, 0], [0, -12], [12, 0], [0, 12]]];
  for (const h of holes) for (const angle of [0, 30, 45, 90, -45]) { const C = S.build([obj([box, { closed: true, pts: h }], { rule: 'evenodd', angle })]).cmds; let m = 0; C.forEach((s, i) => { const p = C[i - 1]; if (p && p.c === S.STITCH && s.c === S.STITCH) m = Math.max(m, Math.hypot(s.x - p.x, s.y - p.y)); }); assert(m < 6.5, `角度 ${angle} 有 ${m.toFixed(1)} mm 的長針`); }
}
{ // 頭尾漸細：尖端變窄、中間是原本的寬度；車縫方向相反時，尖的還是同一頭
  const line = { closed: false, pts: [[-20, 0], [20, 0]] }, at = (o, x) => { const Y = S.build([obj([line], { kind: 'line', type: 'satinline', width: 2, pull: 0, ...o })]).cmds.filter(c => c.c === S.STITCH && Math.abs(c.x - x) < .5).map(c => c.y); return Math.max(...Y) - Math.min(...Y); };
  for (const dir of ['', 'f', 'r']) for (const [taper, a, b] of [['b', 1, 1], ['s', 1, 0], ['e', 0, 1], [undefined, 0, 0]]) { const [l, m, r] = [-19.6, 0, 19.6].map(x => at({ taper, dir }, x)); assert(Math.abs(m - 2) < .05, '中間寬度'); assert(a ? l < 1 : l > 1.9, `開頭 ${taper} ${dir}`); assert(b ? r < 1 : r > 1.9, `結尾 ${taper} ${dir}`); }
  const sharp = { closed: false, pts: [[0, 0], [15, 0], [15, 15]] }, C = S.build([obj([sharp], { kind: 'line', type: 'satinline', width: 2, taper: 'b' })]).cmds; assert(C.every(c => isFinite(c.x) && isFinite(c.y))); console.log('ok 頭尾漸細');
  // 圓頭：靠近盡頭才收窄，離開半個線寬就是原本寬度；和尖頭、平頭可以混用
  for (const dir of ['', 'f', 'r']) for (const [k, [a, z]] of Object.entries(S.ENDS)) for (const [x, e] of [[-1, a], [1, z]]) { const near = at({ width: 3, taper: k, dir }, x * 19.9), mid = at({ width: 3, taper: k, dir }, x * 18); if (e === 'r') assert(near < 2.8 && mid > 2.85, `圓頭 ${k} ${dir} ${near.toFixed(2)} ${mid.toFixed(2)}`); if (e === 't') assert(mid < 2.6, `尖頭 ${k}`); if (!e) assert(near > 2.9, `平頭 ${k}`); }
  const R = S.taperRing([[0, 0], [20, 0]], 'R', 4).pts, h = x => Math.max(...R.filter(p => Math.abs(p[0] - x) < .25).map(p => p[1])); assert(h(.2) < 1.5 && h(1) > 1.4 && h(1) < 1.95 && h(2.2) > 1.95, '圓頭外形要接近半圓');
  for (const taper of ['R', 'x', 'y', 'S', 'E']) for (const l of [.8, 1.5, 3]) { const C = S.build([obj([{ closed: false, pts: [[0, 0], [l, 0]] }], { kind: 'line', type: 'satinline', width: 1.2, taper })]).cmds; assert(C.length > 3 && C.every(c => isFinite(c.x) && isFinite(c.y) && c.x > -.6 && c.x < l + .6), `很短的圓頭線 ${taper} ${l}`); }
  { const C = S.build([obj([line], { kind: 'line', type: 'satinline', width: 3, taper: 'R', underlay: true })]).cmds, m = C.filter(c => c.c === S.STITCH && Math.abs(c.y) < .05).map(c => Math.abs(c.x)); assert(m.length && Math.max(...m) < 19.95, `底層針不可露到圓頭外 ${Math.max(...m)}`); } console.log('ok 圓弧頭尾');
}
{ // 大色塊挖了洞，不可反而變厚：打底與走線不能在同一列來回疊好幾趟（鏤空下層靠這個才會真的變薄）
  const el = (x, y, r) => ({ closed: true, pts: Array.from({ length: 40 }, (_, i) => [x + r * Math.cos(i * Math.PI / 20), y + r * Math.sin(i * Math.PI / 20)]) }), run = rings => { const M = new Map(); let L = 0, p = null; for (const c of S.build([obj(rings, { type: 'tatami', rule: 'evenodd', angle: 45 })]).cmds) { if (p && p.c === S.STITCH && c.c === S.STITCH) { const l = Math.hypot(c.x - p.x, c.y - p.y), n = Math.max(1, Math.ceil(l / .25)); L += l; for (let i = 0; i < n; i++) { const u = (i + .5) / n, k = Math.floor(p.x + (c.x - p.x) * u) + ',' + Math.floor(p.y + (c.y - p.y) * u); M.set(k, (M.get(k) || 0) + l / n * .4); } } p = c; } return { L, thick: [...M.values()].filter(v => v >= 2.6).length }; };
  const holes = [el(-10, -8, 5), el(10, -4, 5), el(0, 14, 4), el(-14, 8, 3)], a = run([el(0, 0, 30)]), b = run([el(0, 0, 30), ...holes]); assert(b.L < a.L * 1.02, `挖洞後線不可明顯變多 ${a.L | 0} → ${b.L | 0}`); assert(b.thick <= a.thick + 25, `挖洞後多出 ${b.thick - a.thick} 格厚點`); console.log('ok 挖洞不變厚', a.thick, b.thick);
}
{ // 緞面柱頭尾：圓頭、尖頭只收窄該端；反方向車縫時樣式仍在同一端；兩端寬度不同也可以
  const rail = (y, k) => ({ closed: false, pts: Array.from({ length: 41 }, (_, i) => [i - 20, y * (1 + k * i / 40)]) }), at = (o, x, k = 0) => { const Y = S.build([obj([rail(-2, k), rail(2, k)], { kind: 'column', type: 'column', pull: 0, ...o })]).cmds.filter(c => c.c === S.STITCH && Math.abs(c.x - x) < .45).map(c => c.y); return Math.max(...Y) - Math.min(...Y); };
  for (const k of [0, .6]) for (const underlay of [true, false]) for (const dir of ['', 'f', 'r']) for (const [t, [a, z]] of Object.entries(S.ENDS)) for (const [x, e, w] of [[-1, a, 4], [1, z, 4 * (1 + k)]]) { const near = at({ taper: t, dir, underlay }, x * 19.9, k) / w, mid = at({ taper: t, dir, underlay }, x * 16.4, k) / w; if (e === 'r') assert(near < .87 && mid > .85, `柱圓頭 ${t} ${dir} ${near.toFixed(2)} ${mid.toFixed(2)}`); if (e === 't') assert(near < .55 && mid < .85, `柱尖頭 ${t} ${dir} ${near.toFixed(2)} ${mid.toFixed(2)}`); if (!e) assert(near > .93, `柱平頭 ${t} ${dir} ${near.toFixed(2)}`); }
  const loop = f => ({ closed: false, pts: Array.from({ length: 61 }, (_, i) => [f * Math.cos(i * Math.PI / 30), f * Math.sin(i * Math.PI / 30)]) }), cmds = o => JSON.stringify(S.build([obj([loop(10), loop(13)], { kind: 'column', type: 'column', ...o })]).cmds.map(c => [c.c, c.x, c.y])); assert.equal(cmds({}), cmds({ taper: 'R' }), '頭尾相接的環不可收窄出缺口');
  for (const l of [.5, 1.2, 3]) for (const taper of Object.keys(S.ENDS)) { const r = y => ({ closed: false, pts: [[0, y], [l, y]] }), C = S.build([obj([r(0), r(2)], { kind: 'column', type: 'column', taper })]).cmds; assert(C.length > 2 && C.every(c => isFinite(c.x) && isFinite(c.y) && c.y > -.5 && c.y < 2.5), `很短的緞面柱 ${taper} ${l}`); }
  const R = S.columnRing(rail(-2, 0).pts, rail(2, 0).pts, 'R').pts, area = Math.abs(R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); assert(area < 159.5 && area > 155, `圓頭外形面積 ${area.toFixed(1)}`); console.log('ok 緞面柱頭尾');
}
console.log('全部通過');
