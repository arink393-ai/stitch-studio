'use strict';
/* Skitch PP1 的針跡轉換與封包。不連藍牙。執行：node test/test_skitch.js */
const assert = require('assert'), fs = require('fs'), K = require('../skitch.js'), S = require('../engine.js');
const st = (x, y, color = 0, move = false, trim = false) => ({ x, y, color, move, trim }), rec = L => K.encode(L).records, times = (n, ...r) => Array.from({ length: n }, () => r).flat();
// 期望值取自 ZigZag／Skitcho 測試中手算的序列
assert.deepEqual(rec([st(0, 0), st(10, 0), st(20, 0), st(20, 10, 1)]), [[0, 0, 0, 0], ...times(3, [7, 0, 0, 0], [0, 0, 0, 0]), [10, 0, 0, 0], [20, 0, 0, 0], [13, 0, 0, 0], [20, 0, 0, 0], [13, 0, 0, 0], [20, 0, 3, 0], [20, 10, 0, 1], ...times(3, [25, 15, 0, 0], [20, 10, 0, 0]), [20, 10, 0, 0], [20, 3, 0, 0], [20, 10, 5, 0]]);
{ const G = rec([st(0, 0), st(10, 0), st(100, 0, 0, true), st(110, 0), st(120, 0, 0, true, true), st(130, 0), st(190, 0, 0, true, true), st(200, 0)]); // 長跳線剪線；短的只帶線
  assert.deepEqual(G.filter(r => r[3] & 2), [[100, 0, 0, 3], [190, 0, 0, 3]]); assert(G.some(r => r.join() === '120,0,0,1')); assert.equal(G.length, 40); assert.deepEqual(G[39], [200, 0, 5, 0]); }
{ const G = rec([st(0, 0), st(10, 0), st(100, 0, 1, true), st(110, 0, 1)]), k = G.findIndex(r => r[2] === 3); assert.deepEqual(G[k], [10, 0, 3, 0]); assert.deepEqual(G[k + 1], [100, 0, 0, 3]); }
// 已有兩次來回固定針：起針只補一次，結尾不再補
{ const t = [st(7, 0), st(0, 0), st(7, 0), st(0, 0)], e = [st(43, 0), st(50, 0), st(43, 0), st(50, 0)], G = rec([st(0, 0), ...t, st(25, 0), st(50, 0), ...e]); assert.equal(G.length, 11 + 2); assert.deepEqual(G[12], [50, 0, 5, 0]); }
// 真實設計：解碼回來的座標、外框、旗標
const d = JSON.parse(fs.readFileSync(`${__dirname}/../sample/SAMPLE50.stitch.json`)), plan = S.build(d.objs), L = K.flatten(plan), p = K.encode(L), v = new DataView(p.bytes.buffer);
p.records.forEach((r, i) => { const x = v.getInt16(i * 4, true), y = v.getInt16(i * 4 + 2, true); assert.deepEqual([x >> 3, y >> 3, x & 7, y & 7], r); });
assert(Math.abs(p.box[2] - p.box[0] - plan.box.w * 10) <= 1 && Math.abs(p.box[3] - p.box[1] - plan.box.h * 10) <= 1);
assert.equal(p.records.filter(r => r[2] === 3).length, plan.colors.length - 1); assert.equal(p.records.filter(r => r[2] === 5).length, 1); assert.equal(p.records[p.records.length - 1][2], 5);
{ let k = 0; for (const s of L) { while (k < p.records.length && !(p.records[k][0] === s.x && p.records[k][1] === s.y && (!s.move || p.records[k][3] & 1))) k++; assert(k < p.records.length, '每一針都要依序出現'); k++; } }
let far = 0; p.records.forEach((r, i) => { if (i && !(r[3] & 1)) far = Math.max(far, Math.hypot(r[0] - p.records[i - 1][0], r[1] - p.records[i - 1][1])); }); assert(far <= 102, '單針太長 ' + far);
// 封包
const B = Uint8Array.from({ length: 1203 }, (_, i) => i * 7 & 255), Q = K.chunks(B); assert.deepEqual(Q.map(c => c.length), [505, 505, 208]); assert.deepEqual([...Q[2].slice(0, 4)], [0xe8, 3, 0, 0]); assert.deepEqual(Buffer.concat(Q.map(c => c.slice(4, -1))), Buffer.from(B)); for (const c of Q) assert.equal(c[c.length - 1], c.slice(4, -1).reduce((a, b) => a + b, 0) % 256);
const h = K.sizeInfo(B), sum = B.reduce((a, b) => a + b, 0) % 65536; assert.deepEqual([...h], [3, 1203 & 255, 1203 >> 8, 0, 0, sum & 255, sum >> 8]); assert.deepEqual([...K.frame(0x1201, [9])], [0x12, 1, 9]);
const lv = b => { const o = K.layout(b), w = new DataView(o.buffer); return [w.getInt16(0, true), w.getInt16(2, true), w.getInt16(4, true), w.getInt16(6, true), w.getInt16(8, true), o[10], o[11], ...[12, 14, 16, 18, 20, 22].map(i => w.getInt16(i, true))]; };
assert.deepEqual(lv([-250, -200, 250, 200]).map(x => x + 0), [0, 0, 100, 100, 0, 0, 0, -250, -200, 250, 200, 0, 0]); assert.equal(lv([-351, 0, 351, 10])[6], 1); assert.deepEqual(lv([0, 0, 100, 200]).slice(0, 2), [-50, -100]);
console.log('小樣', plan.cmds.filter(c => !c.c).length, '針 → 傳送', p.records.length, '筆，剪線', p.records.filter(r => r[3] & 2).length, '，最長', far / 10, 'mm'); console.log('Skitch：全部通過');
