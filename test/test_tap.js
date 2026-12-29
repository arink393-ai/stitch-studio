// 點圖、主角放大、短線不相連。執行：node test/test_tap.js
const fs = require('fs'), path = require('path'), assert = require('assert'), S = require('../engine.js'), Photo = require('../photo.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), t = read('tap.js'), cut = (a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); assert(i >= 0 && j > i, a); return t.slice(i, j); };
const sq = (x, y, w, h = w) => ({ closed: true, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] }), ln = (...pts) => ({ closed: false, pts });
{ // 拆零件：每塊、每筆分開；眼睛連同亮點
  const tapParts = new Function('S', cut('function tapParts(', 'function tapReady(') + 'return tapParts;')(S);
  const P = tapParts([{ on: '色塊', name: '色塊 1・主體', kind: 'fill', color: '#ffffff', groups: [2, 1], rings: [sq(0, 0, 20), sq(5, 5, 3), sq(30, 0, 5)] }, { on: '輪廓線', name: '深色塊', edge: true, kind: 'fill', color: '#000000', groups: [2], rings: [sq(10, 10, 4), sq(11, 11, 1)] }, { on: '輪廓線', name: '輪廓線', kind: 'column', color: '#000000', rings: [ln([0, 0], [9, 0]), ln([0, 1], [9, 1])] }, { on: '輪廓線', name: '細線', kind: 'line', color: '#000000', rings: [ln([1, 1], [2, 2]), ln([3, 1], [4, 2])] }, { on: '亮點', name: '眼睛亮點', kind: 'fill', color: '#ffffff', groups: [1], rings: [sq(11, 11, 1)] }]);
  assert.deepEqual(P.map(p => p.name), ['色塊', '色塊', '眼睛', '線條', '線條', '線條', '眼睛亮點']); assert(P[2].kids[0] === P[6] && P[6].body === P[2] && P[0].o.rings.length === 2 && !P[0].o.groups); console.log('ok 拆成零件'); }
{ // 主角範圍：素色背景只取主角，滿版圖不動
  const W = 120, H = 200, d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const x = i % W, y = i / W | 0, on = x < 50 && y >= 60 && y < 160; d.set(on ? [240, 200, 60, 255] : [205, 212, 228, 255], i * 4); }
  const s = Photo.subject(d, W, H); assert(s.bg && s.x0 === 0 && Math.abs(s.x1 - 50 / 120) < .02 && Math.abs(s.y0 - .3) < .02 && Math.abs(s.y1 - .8) < .02, JSON.stringify(s)); for (let i = 0; i < W * H; i++) d.set([i * 7 % 255, i * 13 % 255, i * 29 % 255, 255], i * 4); assert(!Photo.subject(d, W, H).bg); console.log('ok 主角範圍'); }
{ // 分開畫的短線：0.8 mm 也不能有線連過去；真的相接的線照樣連著繡
  const B = { type: 'bean', color: '#000000', width: .4, runLen: .7, spacing: .4, len: 4, pull: 0, rule: 'nonzero', kind: 'line', underlay: false }, bridge = L => { const p = S.build(L, { autoTrim: true, trimAt: 3, bare: true }); let n = 0; p.cmds.forEach((c, i) => { const a = p.cmds[i - 1]; if (a && a.c === 0 && c.c === 0 && Math.abs(a.y - c.y) < 1.6 && Math.floor(a.x / .8 + .5) !== Math.floor(c.x / .8 + .5)) n++; }); return [n, p.cmds.filter(c => c.c === 2).length]; };
  const L = [0, 1, 2, 3].map(i => ({ ...B, id: i + 1, rings: [ln([i * .8, 0], [i * .8, 1.6])] })); assert.deepEqual(bridge(L), [0, 4]); assert.deepEqual(bridge([{ ...B, id: 1, apart: true, rings: L.flatMap(o => o.rings) }]), [0, 4]);
  assert.equal(S.build([{ ...B, id: 1, rings: [ln([0, 0], [10, 0])] }, { ...B, id: 2, rings: [ln([10.2, 0], [20, 0])] }], { autoTrim: true, trimAt: 3, bare: true }).cmds.filter(c => c.c === 2).length, 1); console.log('ok 短線不相連'); }
{ // 圈起來整組加入；直直劃過不算圈
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), [tapLoop, tapIn] = new Function('S', 'near', 'fat', 'zoom', cut('/** 手指繞一圈', 'function tapEnd(') + 'return [tapLoop, tapIn];')(S, near, 1, 8);
  const ring = Array.from({ length: 40 }, (_, i) => [10 * Math.cos(i / 40 * 6.283), 10 * Math.sin(i / 40 * 6.283)]), C = tapLoop({ far: true, P: ring }); assert(C); assert(tapIn({ o: { rings: [sq(-3, -3, 6)] } }, C) && !tapIn({ o: { rings: [sq(20, 0, 6)] } }, C) && !tapIn({ o: { rings: [ln([0, 0], [15, 0], [30, 0], [45, 0])] } }, C));
  assert(!tapLoop({ far: true, P: Array.from({ length: 40 }, (_, i) => [i, 0]) }) && !tapLoop({ far: false, P: ring })); console.log('ok 圈起來加入'); }
