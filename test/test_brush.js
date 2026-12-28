// 畫筆：停筆整形與筆壓粗細。執行：node test/test_brush.js
const fs = require('fs'), path = require('path'), assert = require('assert'), S = require('../engine.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); }, t = read('tools.js'), f = read('free.js'), b = read('brush.js');
const F = new Function('S', `const hyp = Math.hypot, near = (a, b) => hyp(a[0] - b[0], a[1] - b[1]), lim = (v, a, b) => Math.max(a, Math.min(b, v)); let pressOn = true, touchy = .65;
${cut(t, 'function curvePts(', 'const renode')} ${cut(t, 'function toNodes(', 'function pairNodes(')} ${cut(f, 'const runLenOf', 'function smoothOpt(')} ${cut(f, 'function fitStroke(', '/** 照底圖描線、')} ${cut(f, 'function broadPair(', '/** 粗線的顏色')} ${cut(f, 'function fitPair(', '\n}\n')}\n}
${cut(b, 'const pressOf', '/** 塗色塗得太快')} return { curvePts, tidyShape, pressPair, hasPress, pressOf, fitStroke };`)(S);
let seed = 5; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * .6, px = 7;
{ const r = F.tidyShape(Array.from({ length: 50 }, (_, i) => [i, 10 + rnd()]), px); assert(r.line && r.pts.length === 2); }
for (const [a, c, rot] of [[20, 20, 0], [24, 12, .6], [24, 12, -1.1]]) for (const dir of [1, -1]) { // 橢圓：大小、角度、方向都要對
  const at = u => { const x = a * Math.cos(u), y = c * Math.sin(u); return [30 + x * Math.cos(rot) - y * Math.sin(rot), 40 + x * Math.sin(rot) + y * Math.cos(rot)]; }, r = F.tidyShape(Array.from({ length: 120 }, (_, i) => at(dir * i / 119 * 6.2).map(v => v + rnd() * .5)), px); assert(r && r.oval, `橢圓 ${a} ${c}`);
  for (let i = 0; i < 24; i++) { const p = at(i / 24 * 6.283); assert(Math.min(...r.pts.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 2, '橢圓位置'); } }
for (const K of [[[0, 0], [30, 1], [29, 25], [1, 24]], [[0, 0], [30, 2], [14, 26]]]) { const P = []; K.forEach((k, i) => { const z = K[(i + 1) % K.length]; for (let j = 0; j < 25; j++) P.push([k[0] + (z[0] - k[0]) * j / 25, k[1] + (z[1] - k[1]) * j / 25]); }); const r = F.tidyShape(P, px); assert(r && r.corner && r.pts.length === K.length + 1, '直邊形'); }
assert.equal(F.tidyShape(Array.from({ length: 60 }, (_, i) => [20 * Math.cos(i / 20), 20 * Math.sin(i / 20)]), px), null, '弧線不動'); console.log('ok 停筆整形');
for (const [n, shape] of [['彎線', i => [i * .5, 8 * Math.sin(i / 12)]], ['小圈', i => [10 * Math.cos(i / 22), 10 * Math.sin(i / 22)]], ['轉角', i => i < 50 ? [i * .5, 0] : [25, (i - 50) * .5]]]) {
  const P = Array.from({ length: 100 }, (_, i) => [...shape(i), .05 + .6 * Math.sin(i / 99 * Math.PI)]); assert(F.hasPress(P)); const { sides: [A, B], W } = F.pressPair(P, F.fitStroke(P, px, 3, false), 4); assert.equal(A.length, B.length); const a = F.curvePts(A, false, true), z = F.curvePts(B, false, true), w = a.map((p, i) => Math.hypot(p[0] - z[i][0], p[1] - z[i][1]));
  assert(w.every(Number.isFinite) && W[0] < 2.2 && Math.max(...W) > 3.4 && Math.min(...W) >= .8, `${n} 粗細 ${W[0].toFixed(1)} ${Math.max(...W).toFixed(1)}`); assert(w[w.length >> 1] > w[0] * 1.4 && Math.max(...w) < 4 * 1.7, `${n} 兩邊`); }
assert(!F.hasPress([[0, 0, .5], [1, 0, .5]]) && F.pressOf(.65) === 1); console.log('ok 筆壓粗細');
