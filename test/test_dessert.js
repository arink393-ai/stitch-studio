// 甜點範例、畫半邊、藏線、扁橢圓、色號配對。執行：node test/test_dessert.js
const fs = require('fs'), path = require('path'), assert = require('assert'), S = require('../engine.js'), M = require('../tools/make-desserts.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); }, t = read('tools.js'), f = read('free.js');
const F = new Function('S', `const hyp = Math.hypot, near = (a, b) => hyp(a[0] - b[0], a[1] - b[1]), lim = (v, a, b) => Math.max(a, Math.min(b, v)), zoom = 8;
${cut(t, 'function curvePts(', 'const renode')} ${cut(t, 'function toNodes(', 'function pairNodes(')} ${cut(t, 'function ovalNodes(', '/** 目前的點')} ${cut(f, 'const revNodes', '/* ---------- 接著畫')} ${cut(f, 'function joinArm(', '/* ---------- 畫到一半')} ${cut(f, 'function halfNodes(', '/* ---------- 藏線')} ${cut(f, 'function tuckRing(', 'function tuckLines(')}
return { curvePts, ovalNodes, halfNodes, tuckRing, ownerOf };`)(S);
{ // 扁橢圓：每一點都在橢圓上
  const P = F.curvePts(F.ovalNodes(5, 3, 40, 8), true); assert(P.every(p => Math.abs(Math.hypot((p[0] - 5) / 40, (p[1] - 3) / 8) - 1) < .01), '橢圓不可起伏'); }
for (const ax of [0, 1]) { // 半圓接成整圓，兩邊完全對稱、接頭不折
  const sw = p => ax ? [p[1], p[0], ...p.slice(2)] : p, H = [[.5, -20], [14, -14], [20, 0], [14, 14], [-.4, 20]].map(p => [...sw(p), 1]), R = F.halfNodes(H, ax, 0, 2, false); assert(R && R.closed); const C = F.curvePts(R.P, true);
  assert.equal(R.P.length, 8); for (const p of C) { const q = ax ? [p[0], -p[1]] : [-p[0], p[1]]; assert(Math.min(...C.map(c => Math.hypot(c[0] - q[0], c[1] - q[1]))) < .25, '要對稱'); } assert(C.every(p => Math.abs(Math.hypot(...p) - 20) < 1.2), '接頭不可折'); }
assert.equal(F.halfNodes([[9, 0, 1], [12, 4, 1], [9, 9, 1]], 0, 0, 2, true), null, '離軸線遠就照舊畫兩份'); { const R = F.halfNodes([[0, 0, 1], [5, 3, 1], [9, 0, 1]], 0, 0, 2, true); assert(!R.closed && R.P.length === 5 && R.P[0][0] === -9 && R.P[4][0] === 9); }
{ // 藏線
  const sq = [{ closed: true, pts: [[-5, -5], [5, -5], [5, 5], [-5, 5]] }], ln = (...pts) => ({ closed: false, pts }); const T = F.tuckRing(ln([-12, 0], [12, 0]), sq); assert.equal(T.length, 2); assert(T.every(q => q.pts.every(p => Math.abs(p[0]) > 4.5)) && T[0].head && T[1].tail && !T[0].tail);
  assert.equal(F.tuckRing(ln([-3, 0], [3, 0]), sq), null, '眼睛嘴巴留著'); assert.equal(F.tuckRing(ln([-12, 8], [12, 8]), sq), null, '沒碰到'); assert.equal(F.tuckRing({ closed: true, pts: sq[0].pts }, sq), null, '自己的外框留著'); assert.equal(F.tuckRing({ closed: true, pts: [[0, -3], [12, -3], [12, 3], [0, 3]] }, sq).length, 1, '封閉線只剩一段'); }
{ const c = ['#fffaf0', '#c62828', '#ffffff', '#fffaf0'], x = S.pecIndex(c); assert.equal(S.PEC[x[2] - 1], 'f0f0f0', '白色要是白色'); assert.equal(x[0], x[3]); assert.equal(new Set(x).size, 3); const many = Array.from({ length: 70 }, (_, i) => '#' + (i * 230123 + 4000).toString(16).padStart(6, '0').slice(-6)), y = S.pecIndex(many); assert(y.every(v => v >= 1 && v <= 61)); assert.equal(new Set(S.pecIndex(many.slice(0, 61))).size, 61); }
{ const d = M.make('布丁').objs, L = d.filter(o => o.kind === 'fill'), who = n => (F.ownerOf(d.find(o => o.name === n), L) || {}).name; assert.equal(who('焦糖外框'), '焦糖', '前面圖形的外框要認得'); assert.equal(who('布丁外框'), '布丁'); assert.equal(who('盤子外框'), '盤子'); assert.equal(who('嘴'), undefined); }
for (const n of M.names) { const d = M.make(n), p = S.build(d.objs, { autoTrim: true, trimAt: 3, bare: true }); assert(p.box.w < 98 && p.box.h < 98, n); assert(p.colors.length <= 8, n); assert.equal(S.PEC[S.pecIndex(p.colors)[p.colors.lastIndexOf('#ffffff')] - 1], 'f0f0f0'); assert.equal(p.colors.at(-1), '#ffffff', '亮點最後繡'); assert(p.cmds.every(c => Number.isFinite(c.x + c.y))); console.log('ok', n, p.cmds.length); }
console.log('甜點與新工具：全部通過');
