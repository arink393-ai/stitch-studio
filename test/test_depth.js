/* 自動轉換的前後層次：誰擋住誰、同色不同塊要分開 */
const assert = require('assert'), P = require('../photo.js'), S = require('../engine.js');
const W = 600, H = 600, d = new Uint8ClampedArray(W * H * 4), K = [20, 20, 20], put = (f, c) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (f(x, y)) { const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } };
const disc = (cx, cy, r, c) => { put((x, y) => Math.hypot(x - cx, y - cy) < r + 4, K); put((x, y) => Math.hypot(x - cx, y - cy) < r - 4, c); }, box = (x0, y0, x1, y1, c) => { put((x, y) => x > x0 - 4 && x < x1 + 4 && y > y0 - 4 && y < y1 + 4, K); put((x, y) => x > x0 + 4 && x < x1 - 4 && y > y0 + 4 && y < y1 - 4, c); };
put(() => true, [255, 255, 255]); disc(150, 260, 70, [240, 140, 70]); disc(450, 260, 70, [240, 140, 70]); disc(300, 300, 170, [250, 225, 160]); box(200, 330, 340, 430, [255, 255, 255]); disc(200, 380, 28, [250, 225, 160]);
const o = { colors: 5, ppm: 8, minMm2: 1, minLen: .6 }, top = (R, x, y) => R.fills.map((f, i) => S.inside(f.rings, x, y, 'evenodd') ? i : -1).filter(i => i >= 0).pop();
for (const removeBg of [false, true]) {
  const R = P.cartoon(d, W, H, { ...o, removeBg }), mane = top(R, 110, 250), face = top(R, 300, 200), card = top(R, 270, 380), paw = top(R, 188, 380), bg = top(R, 20, 20);
  assert(mane < face, '鬃毛在臉後面'); assert(face < card, '名牌在身體前面'); assert(card < paw, '手在名牌前面'); assert.equal(R.fills[face].depth, '主體'); assert.equal(R.fills[mane].depth, '後方');
  if (removeBg) assert.equal(bg, undefined); else { assert.equal(bg, 0); assert(R.fills[0].bg); } assert(!R.fills[card].bg, '白色名牌不是背景');
}
console.log('ok 前後層次');
