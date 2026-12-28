// 產生四個甜點刺繡檔（PES 與可編輯的專案檔）。執行：node tools/make-desserts.js
const S = require('../engine.js'), fs = require('fs'), path = require('path'), out = path.join(__dirname, '../sample/甜點');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), T = read('tools.js'), F = read('free.js'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('找不到 ' + a); return s.slice(i, j); };
// 直接用自由打版的曲線、橢圓、藏線，成品和在畫面上畫的一樣
const { curvePts, ovalNodes, tuckRing, toNodes } = new Function('S', `const hyp = Math.hypot, near = (a, b) => hyp(a[0] - b[0], a[1] - b[1]), lim = (v, a, b) => Math.max(a, Math.min(b, v)); ${cut(T, 'function curvePts(', 'const renode')} ${cut(T, 'function toNodes(', 'function pairNodes(')} ${cut(T, 'function ovalNodes(', '/** 目前的點')} ${cut(F, 'function tuckRing(', 'function tuckLines(')} return { curvePts, ovalNodes, tuckRing, toNodes };`)(S);
const INK = '#43240f', CREAM = '#fff6d2', WHITE = '#ffffff';
const LAY = [{ id: 1, name: '色塊' }, { id: 2, name: '輪廓線' }, { id: 3, name: '亮點' }].map(l => ({ ...l, hidden: false, lock: false }));
let objs = [];
const r3 = v => Math.round(v * 1000) / 1000, ring = (N, closed) => { const nodes = N.map(p => [r3(p[0]), r3(p[1]), p[2] ?? 1, ...p.slice(3).map(r3)]); return { closed, nodes, pts: curvePts(nodes, closed).map(p => [r3(p[0]), r3(p[1])]) }; };
const base = { type: 'auto', kind: 'fill', rule: 'evenodd', angle: 45, angleAuto: true, spacing: .4, len: 4, runLen: 2.5, pull: .2, underlay: true, width: 3, hidden: false };
const put = (layer, o) => { objs.push({ ...base, id: objs.length + 1, layer, ...o }); };
const fill = (name, color, N, o = {}) => put(o.layer || 1, { name, color, rings: (Array.isArray(N[0][0]) ? N : [N]).map(n => ring(n, true)), ...o });
const line = (name, N, w = 1.5, o = {}) => put(o.layer || 2, { name, color: INK, kind: 'line', type: 'satinline', width: w, pull: .12, taper: o.closed ? undefined : 'R', rings: [ring(N, !!o.closed)], ...o, closed: undefined });
const move = (N, x, y, t = 0, k = 1) => { const c = k * Math.cos(t), s = k * Math.sin(t), R = (u, v) => [u * c - v * s, u * s + v * c]; return N.map(p => { const [a, b] = R(p[0], p[1]); return [x + a, y + b, p[2] ?? 1, ...(p.length > 3 ? [...R(p[3], p[4]), ...R(p[5], p[6])] : [])]; }); };
const oval = (x, y, a, b = a, t = 0) => move(ovalNodes(0, 0, a, b), x, y, t);
const flip = N => N.map(p => [-p[0], p[1], p[2] ?? 1, ...(p.length > 3 ? [-p[5], p[6], -p[3], p[4]] : [])]).reverse(), both = H => [...H, ...flip(H).filter(p => Math.abs(p[0]) > .01)]; // 右半邊（由上到下）→ 左右對稱
/** 藏線：名稱以 names 開頭的線，剪掉被 front 蓋住的部分 */
const hide = (front, ...names) => { const f = objs.find(o => o.name === front); objs = objs.flatMap(o => { if (o.kind !== 'line' || !names.some(n => o.name.startsWith(n))) return [o]; const t = tuckRing(o.rings[0], f.rings); if (!t) return [o]; const [a, z] = S.ENDS[o.taper] || ['', '']; return t.map((p, i) => { const e = [p.head ? a : '', p.tail ? z : ''], k = Object.keys(S.ENDS).find(k => S.ENDS[k][0] === e[0] && S.ENDS[k][1] === e[1]); return { ...o, id: o.id + i / 100, taper: k, rings: [ring(p.nodes, false)] }; }); }); };
/** 鏤空下層：back 被 front 蓋住的部分挖掉，邊緣留 lap mm 重疊 */
const raster = (rings, b, k, w, h) => { const a = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const v = (y + .5) / k + b.y0, X = []; for (const { pts: P } of rings) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] > v) !== (q[1] > v)) X.push(p[0] + (v - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } X.sort((m, n) => m - n); for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.ceil((X[i] - b.x0) * k - .5)); x < w && (x + .5) / k + b.x0 < X[i + 1]; x++) a[y * w + x] = 1; } return a; };
const carve = (front, backs, lap = .8) => { const F = objs.filter(o => o.kind === 'fill' && (o.name === front || front.length < 4 && front !== '草莓' && o.name.startsWith(front))); for (const o of objs) {
  if (o.kind !== 'fill' || F.includes(o) || !backs.some(n => n === '草莓' ? o.name === n : o.name.startsWith(n))) continue; const k = 20, c = S.bbox(o.rings), b = { x0: c.x0 - .3, y0: c.y0 - .3 }, w = Math.ceil((c.w + .6) * k), h = Math.ceil((c.h + .6) * k), a = raster(o.rings, b, k, w, h), R = Math.round(lap * k); let hit = 0;
  for (const f of F) { const top = [(f.solid || f.rings)[0]], m = raster(top, b, k, w, h), P = top[0].pts; for (const [x, y] of S.resample([...P, P[0]], .1)) { const u = Math.round((x - b.x0) * k), v = Math.round((y - b.y0) * k); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R && u + i >= 0 && u + i < w && v + j >= 0 && v + j < h) m[(v + j) * w + u + i] = 0; } for (let i = 0; i < a.length; i++) if (m[i] && a[i]) { a[i] = 0; hit++; } }
  if (hit < k * k) continue; o.solid = o.solid || o.rings; o.rings = S.trace(a.map(v => v * 255), w, h, .5).map(P => P.map(p => [(p[0] + .5) / k + b.x0, (p[1] + .5) / k + b.y0])).filter(P => { const e = S.bbox([{ pts: P }]); return Math.min(e.w, e.h) > .8; }).map(pts => ring(toNodes({ pts, closed: true }, .05), true)); o.rule = 'evenodd'; } };
/** 臉：腮紅、挖空的眼睛、嘴，最後繡眼睛亮點 */
const face = (x, y, d, k = 1, t = 0) => { const at = N => move(N, x, y, t); return {
  cheeks: c => { for (const s of [-1, 1]) fill('腮紅', c, at(oval(s * (d + 4.6 * k), 2.6 * k, 2.6 * k, 1.7 * k))); },
  ink: () => { for (const s of [-1, 1]) fill('眼睛', INK, [at(oval(s * d, 0, 2.1 * k, 2.5 * k)), at(oval(s * d - .6 * k, -.8 * k, .55 * k, .6 * k))], { layer: 2 }); line('嘴', at([[-2 * k, 1.5 * k], [0, 3 * k], [2 * k, 1.5 * k]]), 1.1); },
  shine: () => { for (const s of [-1, 1]) fill('眼睛亮點', WHITE, at(oval(s * d - .6 * k, -.8 * k, .9 * k, .95 * k)), { layer: 3, underlay: false }); } }; };
const gleam = (name, N, w = 1.4) => line(name, N, w, { layer: 3, color: WHITE });

const D = {};
D['草莓蛋糕'] = () => {
  const A = [-38, -2], B = [26, 8], C = [38, -9], dn = (p, h) => [p[0], p[1] + h], on = (u, h) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u + h], H = 27, S0 = '#f7d58c', P = '#f8a9b9', R = '#e23b4e', G = '#6fb765';
  fill('海綿蛋糕', S0, [[...on(0, 2), 0], [...on(1.01, 2), 0], [...on(1.01, H), 0], [...on(0, H), 0]]);
  fill('草莓夾心', P, [[...on(-.005, 11.5), 0], [...on(1.01, 11.5), 0], [...on(1.01, 16), 0], [...on(-.005, 16), 0]]);
  const f = face(...on(.5, 20.6), 6.2, .92, .155); f.cheeks(P);
  fill('側面鮮奶油', CREAM, [[...B, 0], [...C, 0], [...dn(C, H), 0], [...dn(B, H), 0]], { angle: 75, angleAuto: false });
  const drip = [[.012, 3.4], [.05, 6.5], [.1, 3.6], [.17, 3.4], [.24, 8], [.31, 4], [.4, 3.6], [.47, 6.4], [.54, 3.8], [.64, 3.6], [.71, 8.2], [.78, 4], [.86, 3.8], [.93, 6.6], [.988, 4.2]].map(([u, h]) => on(u, h));
  fill('上層鮮奶油', CREAM, [[...A, 0], [...C, 0], [B[0] + 1, B[1] + 3, 0], on(1, 4), ...drip.slice().reverse(), on(0, 3)], { angle: 10, angleAuto: false });
  const puff = (x, y, k = 1) => move([[-7.5, 2.5], [-6.6, -1], [-3.6, -2.4], [-1.8, -5.6], [.6, -8], [2.6, -5.2], [4, -2.4], [6.8, -1], [7.5, 2.5], [4, 4.2], [0, 4.6], [-4, 4.2]], x, y, 0, k);
  const q = [[-11, -2.6, .9], [22.5, -2.6, .9]]; q.forEach(([x, y, k], i) => fill('奶油花' + i, CREAM, puff(x, y, k)));
  const berry = [[0, -10.5], [6, -10.6], [10, -6], [9, 1], [5, 7.5], [0, 11], [-5, 7.5], [-9, 1], [-10, -6], [-6, -10.6]], b = N => move(N, 7, -16.5, .12);
  const leaf = [[0, -7.6], [3.4, -5, 0], [4.8, -8.4], [9.7, -5.2, 0], [8.6, -10.6], [2, -13], [1.6, -15.6, 0], [-1.2, -15.6, 0], [-1.6, -13], [-8.6, -10.6], [-9.7, -5.2, 0], [-4.8, -8.4], [-3.4, -5, 0]];
  fill('草莓', R, b(berry)); fill('草莓葉', G, b(leaf));
  line('蛋糕外框', [[...A, 0], [...B, 0], [...dn(B, H), 0], [...dn(A, H), 0]], 1.6, { closed: true }); line('蛋糕後緣', [[B[0] + .5, B[1] - .7, 0], [...C, 0], [...dn(C, H), 0], [B[0] + .5, B[1] + H - .7, 0]], 1.6); line('蛋糕上緣', [[A[0] + .8, A[1] - .07, 0], [C[0] - .8, C[1] + .07, 0]], 1.6);
  line('奶油滴邊', drip, 1.2); line('草莓外框', b(berry), 1.5, { closed: true }); line('草莓葉外框', b(leaf), 1.1, { closed: true }); hide('草莓葉', '草莓外框'); hide('草莓', '蛋糕上緣');
  for (const [x, y, k] of q) { line('奶油花外框', puff(x, y, k), 1.2, { closed: true }); line('奶油花紋', move([[-3, .8], [0, 1.6], [3.4, -.2]], x, y, 0, k), 1); }
  hide('奶油花0', '蛋糕上緣'); hide('奶油花1', '蛋糕上緣');
  f.ink(); for (const [x, y] of [[-5, -2.4], [0, -3.4], [5, -2.4], [-2.8, 1.4], [2.8, 1.4], [0, 5.4]]) line('草莓籽', b([[x, y], [x, y + 1.7]]), 1, { color: WHITE, layer: 3 });
  carve('草莓夾心', ['海綿']); carve('草莓', ['上層']); /* 細長的重疊挖了只會多繞針，不挖 */ carve('眼睛', ['海綿'], .7);
  f.shine(); gleam('草莓亮光', b([[-7.6, -4.6], [-7.4, -1.6], [-6.2, 1.2]]), 1.2);
};
D['布丁'] = () => {
  const Y = '#fbd768', K = '#a65a2a', B = '#bfe0ee', R = '#e23b4e', P = '#f7a8a8';
  const plate = oval(0, 29, 39, 8.5), body = both([[0, -14], [18, -14], [20.4, -9], [25.6, 20], [25.2, 26], [17, 30.6, 1, 4.6, -1.2, -5, .9], [0, 32, 1, 7, 0, -7, 0]]);
  const top = [[-19.6, -14], [-12, -18], [0, -19.2], [12, -18], [19.6, -14], [21.4, -6], [19.4, .4], [16.2, -1.6], [14, -5.4], [10.6, -5.6], [8.6, -.4], [5.4, 4], [2, .6], [.2, -5], [-3.6, -6.2], [-7.2, -5.2], [-9.2, -.8], [-12.2, 1.6], [-15, -1.6], [-17, -5.4], [-20.8, -5.6]];
  fill('盤子', B, plate, { angle: 0, angleAuto: false }); fill('布丁', Y, body, { angle: 20, angleAuto: false }); const f = face(0, 14, 8, 1.1); f.cheeks(P);
  fill('焦糖', K, top, { angle: -20, angleAuto: false });
  const cream = both([[0, -30.5], [4.6, -29], [6, -25.4], [10.6, -23.4], [11.4, -18.6], [7, -15.6], [0, -14.8]]), cherry = oval(0, -33, 5.4, 5);
  fill('鮮奶油', CREAM, cream); fill('櫻桃', R, cherry);
  line('盤子外框', plate, 1.6, { closed: true }); 
  line('布丁外框', body, 1.6, { closed: true }); line('焦糖外框', top, 1.4, { closed: true }); line('鮮奶油外框', cream, 1.3, { closed: true }); line('奶油紋', [[-6.4, -24.6], [-1, -23], [4.6, -24.4]], 1.1); line('奶油紋', [[-5, -18.8], [1.4, -18.2], [7.6, -20.6]], 1.1);
  line('櫻桃外框', cherry, 1.3, { closed: true }); line('櫻桃梗', [[.4, -37.6], [2, -42], [7, -45]], 1.3);
  hide('布丁', '盤子外框'); hide('焦糖', '布丁外框'); hide('鮮奶油', '焦糖外框'); hide('櫻桃', '鮮奶油外框');
  f.ink(); carve('櫻桃', ['鮮奶油']); carve('眼睛', ['布丁'], .7);
  f.shine(); gleam('櫻桃亮光', [[-2.6, -34.6], [-1.2, -35.8]], 1.1); gleam('焦糖亮光', [[-15.4, -11.4], [-11, -14], [-6.4, -15]], 1.4);
};
D['馬卡龍'] = () => {
  const L = [['黃', '#f9dc83', 0, 26.5, .03], ['薄荷', '#a9dfc6', -2.5, -.2, -.05], ['粉紅', '#f8b0c3', 2, -27, .06]], X = Array.from({ length: 13 }, (_, i) => 25.5 - i * 4.25), wave = (y, d) => X.map((x, i) => [x, y + (i % 2 ? d : 0), 1]);
  const up = [[-26, -4.6, 0, 0, 0, -1.4, -6.4], [0, -13.6, 1, -14, 0, 14, 0], [26, -4.6, 0, 1.4, -6.4, 0, 0], ...wave(-3.4, 1.5).slice(1, -1)], lo = up.map(p => [p[0], -p[1], p[2], ...(p.length > 3 ? [p[5], -p[6], p[3], -p[4]] : [])]).reverse(), mid = [[-24.4, -5, 0], [24.4, -5, 0], [25, 0], [24.4, 5, 0], [-24.4, 5, 0], [-25, 0]];
  for (const [n, , x, y, t] of L) fill('夾心・' + n, CREAM, move(mid, x, y, t), { angle: 0, angleAuto: false });
  for (const [n, c, x, y, t] of L) { fill('上餅・' + n, c, move(up, x, y, t), { type: 'tatami', angle: 25, angleAuto: false }); fill('下餅・' + n, c, move(lo, x, y, t), { type: 'tatami', angle: 25, angleAuto: false }); }
  const F = L.map(([, , x, y, t]) => face(x - Math.sin(t) * -8, y - 8.6, 6, .82, t)); F.forEach(f => f.cheeks('#f07f97'));
  for (const [n, , x, y, t] of L) { line('夾心邊・' + n, move([[-24.5, -3.3], [-25, 0], [-24.5, 3.3]], x, y, t), 1.2); line('夾心邊・' + n, move([[24.5, -3.3], [25, 0], [24.5, 3.3]], x, y, t), 1.2); line('上餅外框・' + n, move(up, x, y, t), 1.4, { closed: true }); line('下餅外框・' + n, move(lo, x, y, t), 1.4, { closed: true }); }
  hide('上餅・薄荷', '下餅外框・粉紅'); hide('上餅・黃', '下餅外框・薄荷');
  F.forEach(f => f.ink()); carve('上餅・薄荷', ['下餅・粉紅']); carve('上餅・黃', ['下餅・薄荷']); carve('眼睛', ['上餅'], .7);
  F.forEach(f => f.shine()); for (const [n, , x, y, t] of L) gleam('亮光・' + n, move([[-21.4, -8.4], [-17.6, -10.2], [-13.6, -11]], x, y, t), 1.2);
};
D['冰淇淋蘇打'] = () => {
  const G = '#8edba6', I = WHITE, V = '#fff0c2', R = '#e23b4e', P = '#f7a8a8', side = y => 20 - (y + 12) * .125;
  const cup = [[-side(-10), -10, 0], [side(-10), -10, 0], [side(28), 28], [10.5, 34, 1, 4, 0, -3, 0], [-10.5, 34, 1, 3, 0, -4, 0], [-side(28), 28]];
  const foot = both([[0, 33.8, 0], [5, 33.8, 0], [5, 36.4], [8.6, 39.4], [15, 41.6], [15, 44.6, 0], [0, 44.6, 0]]);
  const straw = [[13.3, -24.4, 0], [17, -38.6, 0], [26.6, -42.4, 0], [28.2, -38.6, 0], [20.4, -35.4, 0], [16.3, -19, 0]];
  const ice = (x, y, t) => move([[-4.2, -4.2, 0], [4.2, -4.2, 0], [4.2, 4.2, 0], [-4.2, 4.2, 0]], x, y, t), cubes = [[-10.4, 4, .3], [10.4, 3.4, -.35], [-7.4, 25.6, -.25], [7, 25.4, .4]];
  const scoop = [[-17.4, -9.6], [-17.6, -17], [-14.4, -25.6], [-7, -31.4], [0, -32.6], [7, -31.4], [14.4, -25.6], [17.6, -17], [17.4, -9.6], [14.6, -5.6], [11.4, -8], [8.4, -8.4], [5.6, -4], [2.4, -1.6], [-.8, -5], [-3.8, -8.2], [-7, -7.4], [-9.6, -4], [-12.4, -3.4], [-14.6, -6.8]];
  fill('蘇打', G, cup, { angle: 30, angleAuto: false }); fill('杯腳', I, foot, { angle: 0, angleAuto: false }); for (const c of cubes) fill('冰塊', I, ice(...c));
  const f = face(0, 13.6, 6.6, 1); f.cheeks(P); fill('吸管', P, straw);
  fill('冰淇淋', V, scoop, { angle: -25, angleAuto: false }); const cherry = oval(-4, -36, 5.2, 4.9); fill('櫻桃', R, cherry);
  line('吸管外框', straw, 1.2, { closed: true });
  line('杯腳外框', foot, 1.4, { closed: true }); line('杯子外框', [[-side(-10), -10, 0], [-side(28), 28], [-10.5, 34, 1, -4, 0, 3, 0], [10.5, 34, 1, -3, 0, 4, 0], [side(28), 28], [side(-10), -10, 0]], 1.6);
  line('冰淇淋外框', scoop, 1.5, { closed: true }); for (const c of cubes) line('冰塊外框', ice(...c), 1, { closed: true });
  line('櫻桃外框', cherry, 1.3, { closed: true }); line('櫻桃梗', [[-3.6, -40.6], [-1.6, -44.4], [3, -46.4]], 1.3);
  hide('蘇打', '杯腳外框'); hide('冰淇淋', '杯子外框', '冰塊外框', '吸管外框'); hide('櫻桃', '冰淇淋外框');
  f.ink(); carve('櫻桃', ['冰淇淋']);
  f.shine(); gleam('櫻桃亮光', [[-6.6, -37.4], [-5.2, -38.7]], 1.1); gleam('冰淇淋亮光', [[-13.6, -18], [-11.2, -23.4], [-7.4, -27]], 1.5); for (const [x, y, r] of [[-1.6, 3.4, 1.1], [1.6, 21.2, 1], [13, 12, 1.1], [-13.6, 13, 1]]) fill('氣泡', WHITE, oval(x, y, r), { layer: 3, underlay: false });
};
function make(name) { objs = []; D[name](); objs.sort((a, b) => a.layer - b.layer || a.id - b.id); objs.forEach((o, i) => { o.id = i + 1; delete o.solid; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; }); return { v: 1, name, hoop: '100×100', bg: '#eef0ee', cut: { on: true, at: 3, bare: true }, layers: LAY.filter(l => objs.some(o => o.layer === l.id)), objs }; }
module.exports = { names: Object.keys(D), make };
if (require.main === module) { fs.mkdirSync(out, { recursive: true }); for (const n of Object.keys(D)) { const d = make(n), p = S.build(d.objs, { autoTrim: true, trimAt: 3, bare: true }); fs.writeFileSync(`${out}/${n}.stitch.json`, JSON.stringify(d)); fs.writeFileSync(`${out}/${n}.pes`, S.toPES(p, n)); console.log(n, `${p.box.w.toFixed(1)}×${p.box.h.toFixed(1)} mm`, p.cmds.filter(c => c.c === S.STITCH).length + ' 針', p.colors.length + ' 段線色', p.cmds.filter(c => c.c === S.TRIM).length + ' 次剪線'); } }
