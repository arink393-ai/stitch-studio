/* 刺繡針跡引擎：單位 mm，y 向下。無相依套件，瀏覽器與 Node 皆可用。 */
(function (root) {
'use strict';
const hyp = Math.hypot;
const dist = (a, b) => hyp(a[0] - b[0], a[1] - b[1]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const rot = (p, c, s) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];

/* ---------- SVG path → 折線 ---------- */
function parsePath(d) {
  const tok = [], re = /([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;
  // 弧線旗標可能黏在一起（如 a1 1 0 01.5.5），所以按指令逐段讀
  const segs = d.match(/[MmLlHhVvCcSsQqTtAaZz][^MmLlHhVvCcSsQqTtAaZz]*/g) || [];
  for (const s of segs) {
    const cmd = s[0]; let rest = s.slice(1), a = [];
    if (cmd === 'A' || cmd === 'a') {
      const num = /^[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/, flag = /^[\s,]*([01])/;
      for (let i = 0; ; i++) {
        const m = rest.match(i % 7 === 3 || i % 7 === 4 ? flag : num);
        if (!m) break;
        a.push(+m[1]); rest = rest.slice(m[0].length);
      }
    } else a = (rest.match(re) || []).map(Number);
    tok.push([cmd, a]);
  }
  const rings = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = '';
  const ensure = () => { if (!cur) { cur = { pts: [[x, y]], closed: false }; rings.push(cur); } };
  const to = (nx, ny) => { ensure(); cur.pts.push([nx, ny]); x = nx; y = ny; };
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    ensure(); const x0 = x, y0 = y, N = 24;
    for (let i = 1; i <= N; i++) {
      const t = i / N, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t;
      cur.pts.push([A * x0 + B * x1 + C * x2 + D * x3, A * y0 + B * y1 + C * y2 + D * y3]);
    }
    x = x3; y = y3;
  };
  const arc = (rx, ry, phi, fa, fs, x2, y2) => {
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry || (x === x2 && y === y2)) return to(x2, y2);
    phi *= Math.PI / 180; const c = Math.cos(phi), s = Math.sin(phi);
    const dx = (x - x2) / 2, dy = (y - y2) / 2, a = c * dx + s * dy, b = -s * dx + c * dy;
    const l = a * a / (rx * rx) + b * b / (ry * ry);
    if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const den = rx * rx * b * b + ry * ry * a * a;
    const k = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
    const cx_ = k * rx * b / ry, cy_ = -k * ry * a / rx;
    const cx = c * cx_ - s * cy_ + (x + x2) / 2, cy = s * cx_ + c * cy_ + (y + y2) / 2;
    const t1 = Math.atan2((b - cy_) / ry, (a - cx_) / rx), t2 = Math.atan2((-b - cy_) / ry, (-a - cx_) / rx);
    let dt = t2 - t1; if (fs && dt < 0) dt += 2 * Math.PI; if (!fs && dt > 0) dt -= 2 * Math.PI;
    const n = Math.max(2, Math.ceil(Math.abs(dt) / (Math.PI / 48))); ensure();
    for (let i = 1; i < n; i++) {
      const t = t1 + dt * i / n, u = rx * Math.cos(t), v = ry * Math.sin(t);
      cur.pts.push([c * u - s * v + cx, s * u + c * v + cy]);
    }
    to(x2, y2);
  };
  const need = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };
  for (const [cmd, a] of tok) {
    const U = cmd.toUpperCase(), rel = cmd !== U;
    if (U === 'Z') { if (cur) cur.closed = true; cur = null; x = sx; y = sy; last = 'Z'; continue; }
    const n = need[U];
    for (let i = 0; i + n <= a.length; i += n) {
      const v = a.slice(i, i + n), ox = rel ? x : 0, oy = rel ? y : 0;
      if (U === 'M') {
        if (i === 0) { x = sx = ox + v[0]; y = sy = oy + v[1]; cur = null; } else to(ox + v[0], oy + v[1]);
      } else if (U === 'L') to(ox + v[0], oy + v[1]);
      else if (U === 'H') to(ox + v[0], y);
      else if (U === 'V') to(x, oy + v[0]);
      else if (U === 'C') { px = ox + v[2]; py = oy + v[3]; cubic(ox + v[0], oy + v[1], px, py, ox + v[4], oy + v[5]); }
      else if (U === 'S') {
        const c1 = 'CS'.includes(last) && last ? [2 * x - px, 2 * y - py] : [x, y];
        px = ox + v[0]; py = oy + v[1]; cubic(c1[0], c1[1], px, py, ox + v[2], oy + v[3]);
      } else if (U === 'Q' || U === 'T') {
        let ex, ey;
        if (U === 'Q') { px = ox + v[0]; py = oy + v[1]; ex = ox + v[2]; ey = oy + v[3]; }
        else { const r = 'QT'.includes(last) && last; px = r ? 2 * x - px : x; py = r ? 2 * y - py : y; ex = ox + v[0]; ey = oy + v[1]; }
        cubic(x + 2 / 3 * (px - x), y + 2 / 3 * (py - y), ex + 2 / 3 * (px - ex), ey + 2 / 3 * (py - ey), ex, ey);
      } else if (U === 'A') arc(v[0], v[1], v[2], v[3], v[4], ox + v[5], oy + v[6]);
      last = U;
    }
  }
  return rings.filter(r => r.pts.length > 1);
}

/* ---------- 幾何工具 ---------- */
function clean(pts, closed) {
  const o = [];
  for (const p of pts) if (!o.length || dist(p, o[o.length - 1]) > 0.02) o.push(p);
  if (closed) while (o.length > 1 && dist(o[0], o[o.length - 1]) <= 0.02) o.pop();
  return o;
}
function bbox(rings) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of rings) for (const p of r.pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
  return { x0: a, y0: b, x1: c, y1: d, w: c - a, h: d - b };
}
function inside(rings, x, y, rule) {
  let w = 0, n = 0;
  for (const r of rings) {
    const P = r.pts;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[j], b = P[i];
      if ((a[1] <= y) !== (b[1] <= y) && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) { n++; w += b[1] > a[1] ? 1 : -1; }
    }
  }
  return rule === 'evenodd' ? n % 2 === 1 : w !== 0;
}
function areaPerim(rings) {
  let A = 0, L = 0;
  for (const r of rings) { const P = r.pts; let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; L += dist(P[j], P[i]); } A += s / 2; }
  return [Math.abs(A), L];
}
/** 長軸方向（度），緞面填充要垂直於它 */
function mainAxis(rings) {
  let sx = 0, sy = 0, W = 0; const S = [];
  for (const r of rings) for (let i = 0, j = r.pts.length - 1; i < r.pts.length; j = i++) {
    const l = dist(r.pts[j], r.pts[i]), m = lerp(r.pts[j], r.pts[i], .5); S.push([m, l]); sx += m[0] * l; sy += m[1] * l; W += l;
  }
  sx /= W; sy /= W; let a = 0, b = 0, c = 0;
  for (const [m, l] of S) { const x = m[0] - sx, y = m[1] - sy; a += l * x * x; b += l * x * y; c += l * y * y; }
  return Math.atan2(2 * b, a - c) / 2 * 180 / Math.PI;
}

/* ---------- 填充 ---------- */
function rowSpans(rings, spacing, rule) {
  const rows = new Map(), out = new Map();
  for (const r of rings) {
    const P = r.pts;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[j], b = P[i]; if (a[1] === b[1]) continue;
      const up = b[1] > a[1], lo = up ? a : b, hi = up ? b : a;
      for (let k = Math.ceil(lo[1] / spacing - .5); (k + .5) * spacing < hi[1]; k++) {
        const y = (k + .5) * spacing; if (y < lo[1]) continue;
        if (!rows.has(k)) rows.set(k, []);
        rows.get(k).push([lo[0] + (y - lo[1]) / (hi[1] - lo[1]) * (hi[0] - lo[0]), up ? 1 : -1]);
      }
    }
  }
  for (const k of rows.keys()) {
    const X = rows.get(k).sort((a, b) => a[0] - b[0]), raw = []; let w = 0, st = 0;
    for (const [x, d] of X) {
      const was = rule === 'evenodd' ? w % 2 !== 0 : w !== 0; w += rule === 'evenodd' ? 1 : d;
      const is = rule === 'evenodd' ? w % 2 !== 0 : w !== 0;
      if (!was && is) st = x; else if (was && !is) { if (raw.length && st - raw[raw.length - 1][1] < .05) raw[raw.length - 1][1] = x; else raw.push([st, x]); }
    }
    out.set(k, raw);
  }
  return out;
}
const cross = (A, B) => { const o = []; for (const a of A) for (const b of B) { const x = Math.max(a[0], b[0]), y = Math.min(a[1], b[1]); if (y > x) o.push([x, y]); } return o.sort((a, b) => a[0] - b[0]); };
/** clip:{rings,rule} 只保留同時落在裁切範圍內的部分 */
function sections(rings, spacing, rule, pull, clip) {
  const rows = rowSpans(rings, spacing, rule), C = clip && rowSpans(clip.rings, spacing, clip.rule), done = []; let active = [], pk = null;
  for (const k of [...rows.keys()].sort((a, b) => a - b)) {
    const raw = C ? cross(rows.get(k), C.get(k) || []) : rows.get(k); if (!raw.length) continue;
    const spans = raw.map((s, i) => {
      const gl = i ? s[0] - raw[i - 1][1] : 1e9, gr = i < raw.length - 1 ? raw[i + 1][0] - s[1] : 1e9;
      return [s[0] - Math.min(pull, Math.max(0, gl / 2 - .1)), s[1] + Math.min(pull, Math.max(0, gr / 2 - .1))];
    }).filter(s => s[1] - s[0] > .15);
    if (pk !== k - 1) active = [];
    const ov = (a, b) => a[0] < b[1] && b[0] < a[1], next = [];
    for (const s of spans) {
      const hit = active.filter(sec => ov(sec.rows[sec.rows.length - 1].s, s));
      let sec = null;
      if (hit.length === 1) { const L = hit[0].rows[hit[0].rows.length - 1].s; if (spans.filter(q => ov(q, L)).length === 1) sec = hit[0]; }
      if (!sec) { // 新段：記下與上一列各段的接點，之後可從接點走線過去
        sec = { rows: [], links: [] }; done.push(sec);
        for (const h of hit) { const L = h.rows[h.rows.length - 1].s, x = (Math.max(L[0], s[0]) + Math.min(L[1], s[1])) / 2; h.links.push({ to: sec, end: -1, x }); sec.links.push({ to: h, end: 1, x }); }
      }
      sec.rows.push({ k, y: (k + .5) * spacing, s }); next.push(sec);
    }
    active = next; pk = k;
  }
  return done;
}
const PHASE = [0, .5, .25, .75];
function rowPts(r, dir, len, satin) {
  const [a, b] = r.s, o = [[a, r.y]]; let L = len;
  if (satin) L = b - a > 7 ? 4 : 0;
  if (L) { const ph = PHASE[((r.k % 4) + 4) % 4] * L; for (let x = Math.ceil((a - ph) / L) * L + ph; x < b; x += L) if (x - a > L * .25 && b - x > L * .25) o.push([x, r.y]); }
  o.push([b, r.y]); return dir > 0 ? o : o.reverse();
}
/** 回傳多段連續針跡 runs；段與段之間需要跳針 */
function fillRuns(rings, o, cur) {
  const th = o.angle * Math.PI / 180, c = Math.cos(-th), s = Math.sin(-th);
  const R = rings.map(r => ({ pts: r.pts.map(p => rot(p, c, s)) }));
  const K = o.clip && { rule: o.clip.rule, rings: o.clip.rings.map(r => ({ pts: r.pts.map(p => rot(p, c, s)) })) };
  let at = rot(cur, c, s), rest = sections(R, o.spacing, o.rule, o.pull, K); const runs = []; let run = null;
  if (o.lead) { run = [at]; runs.push(run); } // 打底結束後，從原地走到表面針起點，會被表面針蓋住
  const done = new Map(); // 已繡好的列；走線不可明顯壓在上面
  const covered = p => (done.get(Math.floor(p[1] / o.spacing)) || []).some(q => p[0] > q[0] && p[0] < q[1]);
  const canWalk = (a, b) => { const n = Math.ceil(dist(a, b) / .4); let c = 0; for (let i = 1; i < n; i++) { const p = lerp(a, b, i / n); if (!inside(R, p[0], p[1], o.rule) || K && !inside(K.rings, p[0], p[1], K.rule) || !o.under && covered(p) && ++c > 4) return false; } return true; };
  // 每段先沿中線走到遠端、處理完遠端相連的段，再一路繡回來，走線因此全被蓋住
  const seen = new Set(), row = (q, e) => q.rows[e > 0 ? 0 : q.rows.length - 1]; if (o.keep) for (const q of rest) { q.rows = q.rows.slice(); while (q.rows.length && !o.keep(q.rows[0].k)) q.rows.shift(); while (q.rows.length && !o.keep(q.rows[q.rows.length - 1].k)) q.rows.pop(); if (!q.rows.length) seen.add(q); } // 漸層針疏，藏不住走線，頭尾空列先去掉； e：1 為首列端，-1 為末列端
  const go = p => { const d = dist(at, p), n = Math.ceil(d / 2.5); for (let i = 1; i <= n; i++) run.push(lerp(at, p, i / n)); if (d) at = p; };
  const sew = (q, from) => {
    const base = from > 0 ? q.rows : q.rows.slice().reverse(); let rs = base;
    if (o.satin && !o.keep) { // 緞面分區的交界會留下楔形細縫：往相鄰的區多繡兩列，互相重疊
      const more = e => { const L = q.links.filter(l => l.end === e); if (L.length !== 1) return []; const m = row(q, e).s, R = L[0].to.rows; return (e > 0 ? R.slice(-2).reverse() : R.slice(0, 2)).map(w => ({ ...w, s: [Math.max(w.s[0], m[0]), Math.min(w.s[1], m[1])] })).filter(w => w.s[1] - w.s[0] > .3); };
      rs = [...more(from).reverse(), ...base, ...more(-from)];
    }
    let d = Math.abs(at[0] - rs[0].s[0]) <= Math.abs(at[0] - rs[0].s[1]) ? 1 : -1;
    go([rs[0].s[d > 0 ? 0 : 1], rs[0].y]); /* 從接點走到第一列起點也要切成短針，否則會留下容易勾到的長針 */
    let skip = 0; for (const w of rs) { if (o.keep && !o.keep(w.k)) { if (++skip % 3 === 0) run.push([d > 0 ? Math.min(w.s[0] + .3, w.s[1]) : Math.max(w.s[1] - .3, w.s[0]), w.y]); continue; } skip = 0; const P = rowPts(w, d, o.len, o.satin), z = run[run.length - 1]; if (w !== rs[0] && !o.keep && Math.abs(P[0][0] - z[0]) > 3) { /* 邊界突然變寬或變窄：沿著列走，不要斜跨過去 */ const m = rs[rs.indexOf(w) - 1].s, back = P[0][0] > m[0] - .5 && P[0][0] < m[1] + .5; at = z; go([back ? P[0][0] : z[0], back ? z[1] : w.y]); go(P[0]); } run.push(...P); d = -d; } at = run[run.length - 1];
    for (const w of base) { if (!done.has(w.k)) done.set(w.k, []); done.get(w.k).push(w.s); }
  };
  const kids = (q, e) => { for (let l; l = q.links.filter(l => l.end === e && !seen.has(l.to)).sort((a, b) => Math.abs(a.x - at[0]) - Math.abs(b.x - at[0]))[0];) { go([l.x, row(q, e).y]); go([l.x, row(l.to, -e).y]); visit(l.to, -e, false); const w = row(q, e), x = Math.max(w.s[0], Math.min(w.s[1], at[0])); go([x, at[1]]); go([x, w.y]); } }; // 回到這一段就好，不必再走回接點，免得同一列來回疊好幾趟
  const visit = (q, e, top) => {
    seen.add(q); kids(q, e);
    if (top && !q.links.some(l => l.end === -e && !seen.has(l.to))) return sew(q, e);
    const rs = e > 0 ? q.rows : q.rows.slice().reverse(), st = Math.max(1, Math.round(2 / o.spacing)); for (let i = st; i < rs.length; i += st) go([(rs[i].s[0] + rs[i].s[1]) / 2, rs[i].y]);
    kids(q, -e); sew(q, -e);
  };
  while ((rest = rest.filter(q => !seen.has(q))).length) {
    let best = null; const C = [];
    for (const q of rest) for (const e of [1, -1]) for (const x of row(q, e).s) { const p = [x, row(q, e).y]; C.push({ q, e, p, d: dist(at, p) }); }
    C.sort((a, b) => a.d - b.d); if (run) best = C.find(c => c.d < 1.2 || (!o.keep || c.d < 3) && canWalk(at, c.p));
    if (best) go(best.p); else { best = C[0]; run = [best.p]; runs.push(run); at = best.p; }
    if (o.keep) { seen.add(best.q); sew(best.q, best.e); } else visit(best.q, best.e, true);
  }
  return runs.filter(q => q.length > 1).map(r => r.map(p => rot(p, c, -s)));
}

/* ---------- 線條 ---------- */
function turnAt(P, i, closed) {
  const n = P.length; if (!closed && (i === 0 || i === n - 1)) return 0;
  const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n];
  let t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  t = Math.abs(t); return t > Math.PI ? 2 * Math.PI - t : t;
}
function resample(P, step) {
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + dist(P[i - 1], P[i]));
  const L = cum[cum.length - 1], n = Math.max(1, Math.round(L / step)), o = []; let j = 0;
  for (let i = 0; i <= n; i++) { const t = L * i / n; while (j < P.length - 2 && cum[j + 1] < t) j++; const d = cum[j + 1] - cum[j]; o.push(d ? lerp(P[j], P[j + 1], (t - cum[j]) / d) : P[j].slice()); }
  return o;
}
function split(P, deg) { // 在尖角處切段；P 為已展開（封閉者首尾同點）的折線
  const out = []; let s = 0;
  for (let i = 1; i < P.length - 1; i++) if (turnAt(P, i, false) > deg * Math.PI / 180) { out.push(P.slice(s, i + 1)); s = i; }
  out.push(P.slice(s)); return out;
}
function orient(r, cur, dir, exact) { // dir：'f' 照畫的方向、'r' 反向、空白為就近；exact：從離 cur 最近的點開始，不限尖角
  let P = clean(r.pts, r.closed); if (P.length < 2) return null;
  const closed = r.closed && P.length > 2;
  if (closed) {
    if (dir === 'r') P = P.slice().reverse(); let idx = P.map((_, i) => i).filter(i => turnAt(P, i, true) > 50 * Math.PI / 180); if (exact || !idx.length) idx = P.map((_, i) => i);
    const b = dir && !exact ? 0 : idx.reduce((m, i) => dist(P[i], cur) < dist(P[m], cur) ? i : m, idx[0]);
    P = P.slice(b).concat(P.slice(0, b)); P.push(P[0].slice());
  } else if (dir ? dir === 'r' : dist(P[P.length - 1], cur) < dist(P[0], cur)) P = P.slice().reverse();
  return { P, closed };
}
function runPts(P, len) { const o = [P[0]]; for (const s of split(P, 25)) o.push(...resample(s, len).slice(1)); return o; }
/** 線的頭尾樣式 → [開頭, 結尾]；t 尖、r 圓、空白為平頭 */
const ENDS = { b: ['t', 't'], s: ['t', ''], e: ['', 't'], R: ['r', 'r'], S: ['r', ''], E: ['', 'r'], x: ['r', 't'], y: ['t', 'r'] };
/** 方向反過來時的頭尾樣式 */
const turned = k => ({ s: 'e', e: 's', S: 'E', E: 'S', x: 'y', y: 'x' })[k] || k;
/** 離盡頭 d 處寬度的比例；k 為 t 尖、r 圓，w 為線寬，both 表示兩頭都有收窄 */
function endAt(k, d, L, w, both) {
  if (k === 't') { const reach = Math.max(.01, Math.min(L * (both ? .5 : .8), w * 8)), tip = Math.min(1, Math.max(.25, .4 / w)); return tip + (1 - tip) * Math.sin(Math.max(0, Math.min(1, d / reach)) * Math.PI / 2); }
  const r = Math.max(.01, Math.min(w / 2, L / 2)); if (k !== 'r' || d >= r) return 1;
  return Math.max(Math.min(1, Math.max(.2, .35 / w)), Math.sqrt(1 - (1 - (Math.max(0, d) + .16) / (r + .16)) ** 2)); // .16：繡線有粗細，第一針不能太短，才不會凸出一點
}
/** s 為離起點的距離，回傳該處寬度的比例 */
function taperAt(kind, s, L, w) { const [a, z] = ENDS[kind] || ['', ''], both = !!(a && z); return Math.min(endAt(a, s, L, w, both), endAt(z, L - s, L, w, both)); }
/** 緞面柱的頭尾：回傳每一對點的寬度比例 f(j, u)，在第 j 與 j+1 對之間 u 處；沒有設定或頭尾相接時回傳 null */
function columnSlim(A, B, kind) {
  const E = ENDS[kind], n = Math.min(A.length, B.length); if (!E || n < 2) return null; const M = Array.from({ length: n }, (_, i) => lerp(A[i], B[i], .5)), S = [0]; if (dist(M[0], M[n - 1]) < .05) return null; let area = 0;
  for (let i = 1; i < n; i++) { const d = dist(M[i - 1], M[i]); S.push(S[i - 1] + d); area += d * (dist(A[i], B[i]) + dist(A[i - 1], B[i - 1])) / 2; } const L = S[n - 1]; if (L < .1) return null;
  const both = !!(E[0] && E[1]), wide = i => Math.max(.3, E[i ? 1 : 0] === 't' ? Math.max(area / L, dist(A[i], B[i])) : dist(A[i], B[i])), a = wide(0), z = wide(n - 1);
  return (j, u) => { const s = S[j] + (S[j + 1] - S[j]) * u; return Math.min(endAt(E[0], s, L, a, both), endAt(E[1], L - s, L, z, both)); };
}
/** 緞面柱實際蓋住的外形（封閉輪廓） */
function columnRing(A, B, kind) {
  const f = columnSlim(A, B, kind); if (!f) return { closed: true, pts: [...A, ...B.slice().reverse()] }; const P = [], Q = [], n = Math.min(A.length, B.length);
  for (let j = 0; j < n - 1; j++) { const m = Math.max(1, Math.min(60, Math.ceil(Math.max(dist(A[j], A[j + 1]), dist(B[j], B[j + 1])) / .15))); for (let k = j ? 1 : 0; k <= m; k++) { const u = k / m, a = lerp(A[j], A[j + 1], u), b = lerp(B[j], B[j + 1], u), h = f(j, u) / 2; P.push(lerp(a, b, .5 - h)); Q.push(lerp(a, b, .5 + h)); } }
  return { closed: true, pts: [...P, ...Q.reverse()] };
}
/** 漸細線實際蓋住的外形 */
function taperRing(P, kind, w) {
  const Q = resample(P, Math.min(.5, w / (/[RSExy]/.test(kind) ? 10 : 2))), n = Q.length, A = [], B = []; let L = 0; for (let i = 1; i < n; i++) L += dist(Q[i - 1], Q[i]);
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(n - 1, i + 1)], l = dist(a, b) || 1, h = w / 2 * taperAt(kind, L * i / (n - 1), L, w), x = -(b[1] - a[1]) / l * h, y = (b[0] - a[0]) / l * h; A.push([q[0] + x, q[1] + y]); B.push([q[0] - x, q[1] - y]); });
  return { closed: true, pts: [...A, ...B.reverse()] };
}
/** 兩端各縮短 d（太短的線不縮），底層針才不會從線的頭尾露出來 */
function inset(P, d) { const cut = P => { let l = d; for (let i = 1; i < P.length; i++) { const m = dist(P[i - 1], P[i]); if (m > l) return [lerp(P[i - 1], P[i], l / m), ...P.slice(i)]; l -= m; } return P; }, L = P.reduce((s, p, i) => i ? s + dist(P[i - 1], p) : 0, 0); return L < d * 4 ? P : cut(cut(P).reverse()).reverse(); }
function lineRuns(r, o, cur) {
  const q = orient(r, cur, o.type === 'hair' ? o.dir || 'f' : o.dir, o.exact); /* 毛順著畫線的方向長 */ if (!q) return []; let { P, closed } = q;
  if (o.type === 'estitch') return [estitch(P, o)]; if (o.type === 'hair') return [hairLine(P, o)]; if (LINES[o.type]) return [fancyLine(o.type, P, o)];
  if (o.type === 'zigzag') o = { ...o, type: 'satinline', spacing: o.len, underlay: false };
  if (o.type !== 'satinline') {
    const R = runPts(P, o.len); if (o.type === 'run') return [R];
    const B = [R[0]]; for (let i = 1; i < R.length; i++) B.push(R[i], R[i - 1], R[i]); return [B];
  }
  const w = o.width + 2 * o.pull, out = [], first = clean(r.pts, r.closed)[0];
  if (o.underlay && o.width >= 1.5) { const U = closed ? P : inset(P, .6); out.push(...runPts(U, 2)); if (!closed) { if (o.dir) out.push(...runPts(U.slice().reverse(), 2).slice(1)); else P = P.slice().reverse(); } }
  const segs = split(P, 50), total = P.reduce((s, p, i) => i ? s + dist(P[i - 1], p) : 0, 0), flip = !closed && dist(P[0], first) > 1e-9, slim = o.taper && !closed ? s => taperAt(o.taper, flip ? total - s : s, total, o.width) : null; let side = 1, gone = 0;
  const smooth = closed && segs.length === 1 && turnAt(P.slice(0, -1), 0, true) <= 50 * Math.PI / 180;
  segs.forEach((S, si) => {
    let next = segs[si + 1]; if (!next && closed && !smooth) next = segs[0];
    if (next) {
      const a = S[S.length - 2], b = S[S.length - 1], c = next[1], t = turnAt([a, b, c], 1, false), e = w / 2 * Math.min(1, Math.tan(Math.min(t, 3) / 2)), l = dist(a, b);
      S = S.concat([[b[0] + (b[0] - a[0]) / l * e, b[1] + (b[1] - a[1]) / l * e]]);
    }
    const from = gone, long = S.reduce((s, p, i) => i ? s + dist(S[i - 1], p) : 0, 0); gone += segs[si].reduce((s, p, i, A) => i ? s + dist(A[i - 1], p) : 0, 0);
    const Q = resample(S, o.spacing / 2), n = Q.length, k = Math.max(1, Math.round(w / 4 / (o.spacing / 2)));
    for (let i = 0; i < n; i++) {
      const A = smooth ? Q[(i - k + n - 1) % (n - 1)] : Q[Math.max(0, i - k)], B = smooth ? Q[(i + k) % (n - 1)] : Q[Math.min(n - 1, i + k)];
      const l = (dist(A, B) || 1) / (slim ? slim(Math.min(total, from + long * i / (n - 1 || 1))) : 1), nx = -(B[1] - A[1]) / l * w / 2 * side, ny = (B[0] - A[0]) / l * w / 2 * side, p = [Q[i][0] + nx, Q[i][1] + ny];
      if (w > 7 && out.length && i) { const m = Math.ceil(w / 5), z = out[out.length - 1]; for (let j = 1; j < m; j++) out.push(lerp(z, p, (j + (i % 2 ? .15 : -.15)) / m)); }
      out.push(p); side = -side;
    }
  });
  return [out];
}

/** E 字針（毛邊縫）：沿線走，每一針往一側伸出再回來 */
function estitch(P, o) {
  const Q = runPts(P, o.len), out = [Q[0]], n = Q.length;
  for (let i = 1; i < n; i++) { const a = Q[i - 1], b = Q[Math.min(n - 1, i + 1)], l = dist(a, b) || 1, w = o.width; out.push(Q[i], [Q[i][0] - (b[1] - a[1]) / l * w, Q[i][1] + (b[0] - a[0]) / l * w], Q[i]); }
  return out;
}
/** 緞面柱：兩條邊線的點數相同，第 i 點互相對應，針跡在兩邊之間來回 */
function columnRuns(o, cur) {
  let A = o.rings[0].pts, B = o.rings[1].pts; const n = Math.min(A.length, B.length); if (n < 2) return [];
  let flip = false; const mid = i => lerp(A[i], B[i], .5); A = A.slice(0, n); B = B.slice(0, n);
  if (o.dir ? o.dir === 'r' : dist(mid(n - 1), cur) < dist(mid(0), cur)) { A = A.reverse(); B = B.reverse(); flip = true; }
  const cum = [0]; let wide = 0; for (let i = 1; i < n; i++) { const a = dist(A[i - 1], A[i]), b = dist(B[i - 1], B[i]), d = Math.max(a, b); cum.push(cum[i - 1] + d); wide += d * (dist(A[i], B[i]) + dist(A[i - 1], B[i - 1])) / 2; }
  const T = cum[n - 1]; if (T < .1) return []; wide /= T;
  const slim = columnSlim(A, B, flip ? turned(o.taper) : o.taper), pad = slim && T >= 2.4 ? .6 : 0; // 打底針不可露到圓頭、尖頭外
  const walk = (step, f, pad = 0) => { const N = Math.max(1, Math.round((T - pad * 2) / step)); let j = 0; for (let k = 0; k <= N; k++) { const t = pad + (T - pad * 2) * k / N; while (j < n - 2 && cum[j + 1] < t) j++; const d = cum[j + 1] - cum[j], u = d ? (t - cum[j]) / d : 0; f(lerp(A[j], A[j + 1], u), lerp(B[j], B[j + 1], u), j, k, slim ? slim(j, u) : 1); } };
  const out = [];
  if (o.underlay && wide >= .9) {
    const m = wide >= 2.5 ? .28 : .5, go = [], back = []; walk(2, (a, b, j, k, h) => { const v = .5 - (.5 - m) * h; go.push(lerp(a, b, v)); back.push(lerp(a, b, 1 - v)); }, pad); out.push(...go);
    if (wide >= 5) { const z = []; walk(1.2, (a, b, j, k, h) => z.push(lerp(a, b, .5 + (k % 2 ? -.3 : .3) * h)), pad); out.push(...z.reverse(), go[0]); } else out.push(...back.reverse());
  }
  let last = null; walk(o.spacing / 2, (a, b, j, k, h) => {
    const w = dist(a, b), s = k % 2, da = dist(A[j], A[j + 1]), db = dist(B[j], B[j + 1]), e = w > .05 ? o.pull / w : 0; let t = s ? 1 + e : -e;
    if (w > 2 && (s ? db < da * .5 : da < db * .5) && (k >> 1) % 2) t = s ? .78 : .22; // 急彎內側改短針，避免針點擠在一起
    if (h < 1) t = .5 + (t - .5) * h; const p = lerp(a, b, t); if (last && dist(last, p) > 7) { const m = Math.ceil(dist(last, p) / 5); for (let i = 1; i < m; i++) out.push(lerp(last, p, (i + (s ? .15 : -.15)) / m)); }
    out.push(p); last = p;
  });
  return [out];
}

/* ---------- 點陣描邊（文字用） ---------- */
/** 透明度陣列 → 封閉折線（marching squares，邊界內插到次像素） */
function trace(A, w, h, tol = .35) {
  const T = 127.5, v = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : A[y * w + x], next = new Map(), pt = new Map();
  const H = (x, y) => { const k = ((y + 1) * (w + 2) + x + 1) * 2; if (!pt.has(k)) { const a = v(x, y), b = v(x + 1, y); pt.set(k, [x + (T - a) / (b - a), y]); } return k; };
  const V = (x, y) => { const k = ((y + 1) * (w + 2) + x + 1) * 2 + 1; if (!pt.has(k)) { const a = v(x, y), b = v(x, y + 1); pt.set(k, [x, y + (T - a) / (b - a)]); } return k; };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const c = (v(x, y) > T ? 1 : 0) | (v(x + 1, y) > T ? 2 : 0) | (v(x + 1, y + 1) > T ? 4 : 0) | (v(x, y + 1) > T ? 8 : 0); if (!c || c === 15) continue;
    const E = [() => H(x, y), () => V(x + 1, y), () => H(x, y + 1), () => V(x, y)], go = (a, b) => next.set(E[a](), E[b]()); // 0上 1右 2下 3左；墨在行進方向右側
    ({ 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] })[c].forEach(q => go(q[0], q[1]));
  }
  const out = [];
  while (next.size) { let k = next.keys().next().value; const P = []; while (next.has(k)) { P.push(pt.get(k)); const n = next.get(k); next.delete(k); k = n; } let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; if (Math.abs(s) > 12) out.push(simplify(P, tol)); }
  return out;
}
function simplify(P, tol) { // 封閉環的 Douglas–Peucker
  let far = 0, m = 0; P.forEach((p, i) => { const d = dist(p, P[0]); if (d > m) { m = d; far = i; } }); const Q = P.concat([P[0]]), keep = new Set([0, far]), st = [[0, far], [far, P.length]];
  while (st.length) { const [a, b] = st.pop(), p = Q[a], q = Q[b], l = dist(p, q) || 1; let k = 0, d = tol; for (let i = a + 1; i < b; i++) { const e = Math.abs((q[0] - p[0]) * (Q[i][1] - p[1]) - (q[1] - p[1]) * (Q[i][0] - p[0])) / l; if (e > d) { d = e; k = i; } } if (k) { keep.add(k); st.push([a, k], [k, b]); } }
  return [...keep].sort((a, b) => a - b).map(i => P[i]);
}
/** 把一個字拆成互不相連的筆畫塊，各自帶著自己的洞 */
function parts(rings) {
  const inn = (a, b) => a !== b && inside([b], a.pts[0][0], a.pts[0][1], 'evenodd'), depth = rings.map(r => rings.filter(q => inn(r, q)).length), out = [];
  rings.forEach((r, i) => { if (depth[i] % 2 === 0) out.push({ r, d: depth[i], rings: [r] }); });
  rings.forEach((r, i) => { if (depth[i] % 2) { const o = out.find(q => q.d === depth[i] - 1 && inn(r, q.r)); if (o) o.rings.push(r); } });
  return out.map(o => o.rings);
}
/** 緞面最適角度：線段短、分段少，也就是盡量橫跨筆畫 */
function bestAngle(rings) {
  let best = 0, bs = Infinity;
  for (let a = 0; a < 180; a += 15) {
    const t = -a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), S = sections(rings.map(r => ({ pts: r.pts.map(p => rot(p, c, s)) })), .4, 'evenodd', 0); let n = 0, q = 0;
    for (const e of S) for (const r of e.rows) { const l = r.s[1] - r.s[0]; n += l; q += l * l; } const k = q / (n || 1) * (1 + .04 * S.length); if (k < bs - 1e-6) { bs = k; best = a; }
  }
  return best;
}
const strokeWidth = rings => { const [A, L] = areaPerim(rings); return L ? 2 * A / L : 0; };

/* ---------- 特殊填色與花樣線 ---------- */
const FILLS = { contour: '同形內縮', circle: '同心圓', spiralfill: '螺旋', radial: '放射狀', crossfill: '十字繡', stipple: '迂迴線（壓線）', motif: '花樣填滿', fur: '毛流（順著毛的長短針）' };
const LINES = { motifline: '花樣線', stem: '斜針（莖幹繡）', candle: '結粒', hair: '毛邊（耳脊、尾巴的毛）' };
const circ = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * 2 * Math.PI));
/** 毛邊：沿著線一根一根繡毛，繡到毛尖就退回接下一根的毛根，中間不用剪線 */
function hairLine(P, o) {
  let s = (Math.imul(o.seed || 1, 2654435761) ^ 0x5bd1e995) >>> 0; const R = (a, b) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return a + (b - a) * s / 4294967296; }, len = o.fringe || 2.5, gap = Math.max(.5, o.spacing), lean = (o.lean ?? -15) * Math.PI / 180, wide = Math.min(.8, len * .25), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist(P[i - 1], P[i]));
  const T = S[S.length - 1], out = [], at = d => { d = Math.max(0, Math.min(T, d)); let i = 1; while (i < P.length - 1 && S[i] < d) i++; const a = P[i - 1], b = P[i], l = dist(a, b) || 1, f = (d - S[i - 1]) / l; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const put = p => { const z = out[out.length - 1]; if (!z || dist(z, p) > .25) out.push(p); };
  let w = 0, last = null; for (let d = 0; d <= T + 1e-6; d += gap * R(.75, 1.25)) { // 從原來那根毛退回去，只在毛根旁跨一小步，才看不出連接的線
    w = Math.max(-wide, Math.min(wide, w + R(-.65, .65))); const [x, y, t] = at(d), b = [x - Math.sin(t) * w, y + Math.cos(t) * w], g = t + lean + R(-.17, .17), l = len * R(.65, 1.1), c = Math.cos(g), z = Math.sin(g), n = Math.ceil(l / 3.8);
    if (last) { const m = Math.max(0, Math.min(last.l, (b[0] - last.b[0]) * last.c + (b[1] - last.b[1]) * last.z + Math.min(1.1, len * .35) * Math.cos(lean) ** 4)); if (last.l - m > 3.8) put([last.b[0] + last.c * (last.l + m) / 2, last.b[1] + last.z * (last.l + m) / 2]); put([last.b[0] + last.c * m, last.b[1] + last.z * m]); }
    put(b); for (let i = 1; i <= n; i++) put([b[0] + c * l * i / n, b[1] + z * l * i / n]); last = { b, c, z, l };
  }
  return out;
}
/** 單位花樣：從 (0,0) 一筆畫到 (1,0) */
const MOTIFS = {
  flower: ['小花', [[0, 0], ...circ(60, t => { const r = .4 * Math.abs(Math.sin(2.5 * t)); return [.5 + r * Math.cos(t), r * Math.sin(t)]; }), [1, 0]]],
  heart: ['愛心', [[0, 0], [.5, 0], ...circ(28, t => [.5 + .36 * Math.sin(t + Math.PI) ** 3, -.02 - .36 / 16 * (13 * Math.cos(t + Math.PI) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * (t + Math.PI)) - Math.cos(4 * t) + 17)]), [.5, 0], [1, 0]]],
  star: ['星星', [[0, 0], ...Array.from({ length: 16 }, (_, i) => { const a = Math.PI + i * Math.PI / 5, r = i % 2 ? .17 : .4; return [.5 + r * Math.cos(a), r * Math.sin(a)]; }), [1, 0]]],
  diamond: ['菱形', [[0, 0], [.5, -.38], [1, 0], [.5, .38], [0, 0], [.5, -.38], [1, 0]]],
  loop: ['圈圈', Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [t - .34 * Math.sin(2 * Math.PI * t), -.34 * (1 - Math.cos(2 * Math.PI * t))]; })],
  wave: ['波浪', Array.from({ length: 17 }, (_, i) => [i / 16, .25 * Math.sin(i / 8 * Math.PI)])],
  leaf: ['葉子', [[0, 0], [.35, 0], [.45, -.22], [.7, -.38], [.62, -.12], [.35, 0], [.45, .22], [.7, .38], [.62, .12], [.35, 0], [1, 0]]]
};
/** 到邊界的距離場（圖形內為正，單位 mm） */
function field(rings, rule, pad) {
  const b = bbox(rings), k = Math.min(12, 1100 / Math.max(b.w + 2 * pad, b.h + 2 * pad, 1)), W = Math.ceil((b.w + 2 * pad) * k) + 4, H = Math.ceil((b.h + 2 * pad) * k) + 4, x0 = b.x0 - pad - 2 / k, y0 = b.y0 - pad - 2 / k, M = new Uint8Array(W * H);
  for (const [r, sp] of rowSpans(rings.map(r => ({ pts: r.pts.map(p => [(p[0] - x0) * k, (p[1] - y0) * k]) })), 1, rule)) if (r >= 0 && r < H) for (const [a, z] of sp) for (let x = Math.max(0, Math.ceil(a - .5)); x + .5 < z && x < W; x++) M[r * W + x] = 1;
  const pass = t => { const INF = 1e12, D = Float64Array.from(M, v => v === t ? 0 : INF), n = Math.max(W, H), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const line = (o, s, m) => { for (let i = 0; i < m; i++) f[i] = D[o + i * s]; let q = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let i = 1; i < m; i++) { let s1; do { const p = v[q]; s1 = (f[i] + i * i - f[p] - p * p) / (2 * i - 2 * p); } while (s1 <= z[q] && --q > -1); q++; v[q] = i; z[q] = s1; z[q + 1] = INF; } q = 0; for (let i = 0; i < m; i++) { while (z[q + 1] < i) q++; D[o + i * s] = (i - v[q]) ** 2 + f[v[q]]; } };
    for (let x = 0; x < W; x++) line(x, W, H); for (let y = 0; y < H; y++) line(y * W, 1, W); return D; };
  const I = pass(0), O = pass(1), F = new Float32Array(W * H); let max = 0; for (let i = 0; i < F.length; i++) { F[i] = (M[i] ? Math.sqrt(I[i]) - .5 : .5 - Math.sqrt(O[i])) / k; max = Math.max(max, F[i]); }
  return { max, k, level(d) { const A = new Float32Array(F.length); for (let i = 0; i < A.length; i++) A[i] = Math.max(0, Math.min(255, 127.5 + (F[i] - d) * k * 60)); return trace(A, W, H, .3).filter(p => p.length > 2).map(p => ({ closed: true, pts: p.map(q => [(q[0] + .5) / k + x0, (q[1] + .5) / k + y0]) })); } };
}
/** 平移外框：d > 0 往外、d < 0 往內（mm），結果用奇偶規則 */
const offset = (rings, rule, d) => field(rings, rule, Math.max(0, d) + 1).level(-d);
function clear(rings, rule, a, b) { const n = Math.ceil(dist(a, b) / .3); for (let i = 1; i < n; i++) { const p = lerp(a, b, i / n); if (!inside(rings, p[0], p[1], rule)) return false; } return true; }
/** 就近串接多條線段；相距很近且中間在圖形內就直接連過去 */
function chain(L, cur, gap, rings, rule, flip = true) {
  const out = []; let run = null; L = L.slice();
  while (L.length) {
    let b = 0, bd = Infinity, rev = false; for (let i = 0; i < L.length; i++) { const l = L[i], d = dist(l[0], cur), e = flip ? dist(l[l.length - 1], cur) : Infinity; if (Math.min(d, e) < bd) { bd = Math.min(d, e); b = i; rev = e < d; } }
    const l = L.splice(b, 1)[0]; if (rev) l.reverse(); if (run && bd <= gap && clear(rings, rule, cur, l[0])) run.push(...(bd < .05 ? l.slice(1) : l)); else { run = l; out.push(run); } cur = l[l.length - 1];
  }
  return out;
}
/** 把折線裁切在圖形內 */
function clipLine(P, rings, rule) {
  const out = []; let c = null, was = false; const edge = (a, b, ia) => { for (let i = 0; i < 9; i++) { const m = lerp(a, b, .5); if (inside(rings, m[0], m[1], rule) === ia) a = m; else b = m; } return a; };
  P.forEach((p, i) => { const is = inside(rings, p[0], p[1], rule); if (is && !was) { c = i ? [edge(p, P[i - 1], true)] : []; out.push(c); } if (is) c.push(p); else if (was) c.push(edge(P[i - 1], p, true)); was = is; });
  return out.filter(l => l.length > 1 && l.reduce((s, p, i) => i ? s + dist(l[i - 1], p) : 0, 0) > .5);
}
/** 等距落針，每圈錯開起點，避免針孔排成一直線 */
function stagger(P, len, ph) { let L = 0; const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(L += dist(P[i - 1], P[i])); if (L < len * 1.4) return resample(P, len); const o = [P[0]]; let j = 0; for (let t = len * (.35 + ph * .65); t < L - len * .3; t += len) { while (cum[j + 1] < t) j++; o.push(lerp(P[j], P[j + 1], (t - cum[j]) / (cum[j + 1] - cum[j] || 1))); } o.push(P[P.length - 1]); return o; }
/** 沿曲線落針：直的地方用最長針，彎的地方自動縮短，偏離曲線不超過 tol */
function follow(P, len, ph, tol = .06) {
  const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const n = Math.ceil(dist(P[i - 1], P[i]) / .25); for (let k = 1; k <= n; k++) Q.push(lerp(P[i - 1], P[i], k / n)); }
  const o = [Q[0]]; let a = 0, lim = len * (.35 + ph * .65); while (a < Q.length - 1) { let b = a + 1; while (b + 1 < Q.length && dist(Q[a], Q[b + 1]) <= lim) { const p = Q[a], q = Q[b + 1], l = dist(p, q) || 1; let bad = false; for (let i = a + 1; i <= b && !bad; i++) bad = Math.abs((q[0] - p[0]) * (Q[i][1] - p[1]) - (q[1] - p[1]) * (Q[i][0] - p[0])) / l > tol; if (bad && dist(p, Q[b]) >= .7) break; b++; } o.push(Q[b]); a = b; lim = len; }
  if (o.length > 2 && dist(o[o.length - 1], o[o.length - 2]) < .5) o.splice(o.length - 2, 1); return o;
}
function specialRuns(type, rings, o, cur) {
  const rule = o.rule, b = bbox(rings), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, R = hyp(b.w, b.h) / 2 + .1, sp = Math.max(.3, o.spacing), cell = Math.max(1, o.cell || 3);
  if (type === 'contour') {
    const f = field(rings, rule, 1), pool = [], D = []; for (let d = sp / 2; d < f.max; d += sp) D.push(d); if (f.max - (D[D.length - 1] || 0) > sp * .5) D.push(f.max - .08); D.forEach((d, i) => { for (const r of f.level(d)) pool.push({ p: r.pts, i }); }); const out = []; let run = null;
    while (pool.length) { let q = 0, k = 0, bd = Infinity; pool.forEach((e, j) => { for (let m = 0; m < e.p.length; m += 3) { const d = dist(e.p[m], cur) + e.i * 1e-4; if (d < bd) { bd = d; q = j; k = m; } } }); const { p, i } = pool.splice(q, 1)[0], l = split([...p.slice(k), ...p.slice(0, k + 1)], 40).flatMap((s, n) => follow(s, o.len, PHASE[i % 4]).slice(n ? 1 : 0)); if (run && bd < sp * 3 && clear(rings, rule, cur, l[0])) run.push(...l); else { run = l; out.push(run); } cur = l[l.length - 1]; } return out;
  }
  if (type === 'circle' || type === 'radial' || type === 'spiralfill') {
    const L = [], arc = (r, a, z) => { const n = Math.max(8, Math.ceil(Math.abs(z - a) * Math.max(r, .2) / .5)); return Array.from({ length: n + 1 }, (_, i) => { const t = a + (z - a) * i / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }); }; let far = 0; for (const r of rings) for (const p of r.pts) far = Math.max(far, hyp(p[0] - cx, p[1] - cy)); let i = 0;
    if (type === 'circle') for (let r = sp / 2; r < far; r += sp) for (const l of clipLine(arc(r, 0, 2 * Math.PI), rings, rule)) L.push(follow(l, o.len, PHASE[i++ % 4]));
    else if (type === 'spiralfill') { const P = []; for (let t = 0; t * sp / 2 / Math.PI < far + sp; t += .5 / Math.max(.5, t * sp / 2 / Math.PI)) { const r = t * sp / 2 / Math.PI; P.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } for (const l of clipLine(P, rings, rule)) L.push(follow(l, o.len * .93, 1)); }
    else { const n = 2 ** Math.ceil(Math.log2(Math.max(8, 2 * Math.PI * far / (sp * 1.5)))); for (let k = 0; k < n; k++) { let z = n, r0 = far; while (k % z) { z /= 2; } r0 = Math.max(.4, z >= n ? .4 : sp * .75 * (n / z) / Math.PI / 2 * 1); const t = k / n * 2 * Math.PI, m = Math.max(2, Math.ceil((far - r0) / .4)); if (r0 >= far) continue; for (const l of clipLine(Array.from({ length: m + 1 }, (_, i) => { const r = r0 + (far + .2 - r0) * i / m; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }), rings, rule)) L.push(stagger(l, o.len, PHASE[k % 4])); } }
    return chain(L, cur, sp * 5, rings, rule);
  }
  if (type === 'crossfill') { // 去程繡 /\/\，回程繡 \/\/，每格剛好一個十字
    const L = []; for (let j = Math.floor(b.y0 / cell); j <= b.y1 / cell; j++) { let s = null; for (let i = Math.floor(b.x0 / cell); i <= b.x1 / cell + 1; i++) { const on = inside(rings, (i + .5) * cell, (j + .5) * cell, rule); if (on && s === null) s = i; if (!on && s !== null) { L.push([s, i, j]); s = null; } } }
    const out = []; let run = null; while (L.length) { let q = 0, bd = Infinity, rv = 0, lo = 0; L.forEach(([a, z, j], i) => { for (const r of [0, 1]) for (const l of [0, 1]) { const d = dist([(r ? z : a) * cell, (j + l) * cell], cur); if (d < bd) { bd = d; q = i; rv = r; lo = l; } } }); const [a, z, j] = L.splice(q, 1)[0], n = z - a, X = i => (rv ? z - i : a + i) * cell, Y = l => (j + l) * cell, P = []; for (let i = 0; i <= n; i++) P.push([X(i), Y((i + lo) % 2)]); for (let i = n; i >= 0; i--) P.push([X(i), Y((i + lo + 1) % 2)]); if (run && bd < cell * 1.05) run.push(...(bd < .05 ? P.slice(1) : P)); else { run = P; out.push(run); } cur = run[run.length - 1]; } return out;
  }
  if (type === 'stipple') { // 沿著隨機樹走一圈：一筆到底、不交叉
    const c = cell * .75, key = (i, j) => i + ',' + j, on = new Map(), inn = (x, y) => inside(rings, x, y, rule), at = (i, j, u, v) => [b.x0 + (2 * i + .5 + u) * c, b.y0 + (2 * j + .5 + v) * c]; let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let j = 0; j * 2 * c < b.h; j++) for (let i = 0; i * 2 * c < b.w; i++) if ([[0, 0], [1, 0], [1, 1], [0, 1], [.5, .5], [-.15, -.15], [1.15, -.15], [1.15, 1.15], [-.15, 1.15]].every(([u, v]) => inn(...at(i, j, u, v)))) on.set(key(i, j), [0, 0, 0, 0]);
    const D = [[0, -1], [1, 0], [0, 1], [-1, 0]], seen = new Set(), L = []; for (const k0 of on.keys()) { if (seen.has(k0)) continue; seen.add(k0); const st = [k0.split(',').map(Number)]; while (st.length) { const [i, j] = st[st.length - 1], N = [0, 1, 2, 3].filter(d => { const k = key(i + D[d][0], j + D[d][1]); return on.has(k) && !seen.has(k); }); if (!N.length) { st.pop(); continue; } const d = N[Math.floor(rnd() * N.length)], n = [i + D[d][0], j + D[d][1]]; on.get(key(i, j))[d] = 1; on.get(key(...n))[(d + 2) % 4] = 1; seen.add(key(...n)); st.push(n); }
      let [i, j] = k0.split(',').map(Number), q = 0; const Q = [[0, 0], [1, 0], [1, 1], [0, 1]], P = [], s = i + ',' + j; do { P.push(at(i, j, ...Q[q])); if (on.get(key(i, j))[q]) { i += D[q][0]; j += D[q][1]; q = (q + 3) % 4; } else q = (q + 1) % 4; } while (!(key(i, j) === s && q === 0) && P.length < 4 * on.size + 4);
      let C = P; for (let t = 0; t < 2; t++) C = C.flatMap((p, i) => { const n = C[(i + 1) % C.length]; return [lerp(p, n, .25), lerp(p, n, .75)]; }); L.push(C); }
    return L.sort((p, q) => dist(p[0], cur) - dist(q[0], cur)).map(C => { let k = 0; C.forEach((p, i) => { if (dist(p, cur) < dist(C[k], cur)) k = i; }); const r = resample([...C.slice(k), ...C.slice(0, k + 1)], Math.min(o.runLen || 2, c * .7)); cur = r[0]; return r; });
  }
  const M = (MOTIFS[o.motif] || MOTIFS.flower)[1], a = o.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), n = Math.ceil(R / cell) + 1, L = []; // 花樣填滿：奇數列錯開半格
  for (let j = -n; j <= n; j++) { const P = []; for (let i = -n; i <= n; i++) for (const m of M.slice(P.length ? 1 : 0)) { const x = (i + m[0] + (j & 1 ? .5 : 0)) * cell, y = (j + m[1]) * cell * .95; P.push([cx + x * ca - y * sa, cy + x * sa + y * ca]); } const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const k = Math.ceil(dist(P[i - 1], P[i]) / .6); for (let t = 1; t <= k; t++) Q.push(lerp(P[i - 1], P[i], t / k)); } for (const l of clipLine(Q, rings, rule)) L.push(runPts(simple(l, .05), Math.min(2.2, cell * .4))); }
  return chain(L, cur, cell * 1.6, rings, rule);
}
const simple = (P, tol) => { const keep = new Set([0, P.length - 1]), st = [[0, P.length - 1]]; while (st.length) { const [a, b] = st.pop(), p = P[a], q = P[b], l = dist(p, q); let k = 0, d = tol; for (let i = a + 1; i < b; i++) { const e = l > .01 ? Math.abs((q[0] - p[0]) * (P[i][1] - p[1]) - (q[1] - p[1]) * (P[i][0] - p[0])) / l : dist(P[i], p); if (e > d) { d = e; k = i; } } if (k) { keep.add(k); st.push([a, k], [k, b]); } } return [...keep].sort((a, b) => a - b).map(i => P[i]); };
/** 沿著線排列的花樣線、斜針、結粒 */
function fancyLine(type, P, o) {
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + dist(P[i - 1], P[i])); const L = cum[cum.length - 1], cell = Math.max(1, o.cell || 3), at = (s, v) => { s = Math.max(0, Math.min(L, s)); let lo = 0, hi = cum.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= s) lo = m; else hi = m - 1; } const l = cum[lo + 1] - cum[lo] || 1, t = (s - cum[lo]) / l, p = lerp(P[lo], P[lo + 1], t), ux = (P[lo + 1][0] - P[lo][0]) / l, uy = (P[lo + 1][1] - P[lo][1]) / l; return [p[0] - uy * v, p[1] + ux * v]; }, out = [];
  if (type === 'motifline') { const M = (MOTIFS[o.motif] || MOTIFS.flower)[1], n = Math.max(1, Math.round(L / cell)), st = L / n; for (let i = 0; i < n; i++) for (const m of M.slice(i ? 1 : 0)) out.push(at((i + m[0]) * st, m[1] * cell)); return runPts(out, 2); }
  if (type === 'stem') { const w = Math.max(.4, o.width) / 2, n = Math.max(1, Math.round(L / .9)), st = L / n, l = Math.max(2, w * 3); for (let i = 0; i <= n; i++) out.push(at(i * st - l / 2, w), at(i * st + l / 2, -w)); return out; }
  const n = Math.max(1, Math.round(L / cell)), r = Math.min(.8, cell * .25); for (let i = 0; i <= n; i++) { const c = at(i / n * L, 0); if (i) out.push(...resample([out[out.length - 1], c], 2).slice(1)); else out.push(c); for (let t = 0; t < 2; t++) for (let k = 0; k < 8; k++) { const a = k * Math.PI * .75; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } out.push(c); } return out;
}

/* ---------- 物件 → 針跡 ---------- */
function resolveType(o) {
  if (o.kind === 'column') return 'column'; if (o.kind === 'manual') return 'raw';
  if (o.type !== 'auto') return o.type;
  if (o.kind === 'line') return o.width < 1 ? 'bean' : 'satinline';
  const [A, L] = areaPerim(o.rings); return L && 2 * A / L < 3 ? 'satinfill' : 'tatami';
}
/** 彎曲針向：把引導線拉直的座標轉換。先在拉直的空間裡平填，再彎回去，每一列就會順著引導線走 */
function warp(G) {
  const a = G[0], z = G[G.length - 1], th = Math.atan2(z[1] - a[1], z[0] - a[0]), c = Math.cos(th), s = Math.sin(th), X = [0], Y = [0];
  const into = p => rot([p[0] - a[0], p[1] - a[1]], c, -s); let ly = 0;
  for (const p of G.slice(1)) { const q = into(p), dx = q[0] - X[X.length - 1]; if (dx < .3) continue; const m = Math.max(-1.2, Math.min(1.2, (q[1] - ly) / dx)); ly = q[1]; X.push(q[0]); Y.push(Y[Y.length - 1] + m * dx); }
  const n = X.length; if (n < 2) return null; // 斜率最多 50 度，避免局部過密
  const f = x => { let i = 1; while (i < n - 1 && X[i] < x) i++; return Y[i - 1] + (Y[i] - Y[i - 1]) / (X[i] - X[i - 1]) * (x - X[i - 1]); };
  let bend = 0; for (let i = 0; i + 2 < n; i++) for (let j = i + 2; j < n; j++) if (X[j] - X[i] >= 3) { const m = (Y[i + 1] - Y[i]) / (X[i + 1] - X[i]), k = (Y[j] - Y[j - 1]) / (X[j] - X[j - 1]); bend = Math.max(bend, Math.abs(Math.atan(k) - Math.atan(m)) / (X[j] - X[i])); break; }
  return { len: Math.max(1.6, Math.sqrt(.24 / Math.max(bend, 1e-6))), fwd: /* 彎得越急針越短，針跡才貼著弧線、不露縫 */ p => { const q = into(p); return [q[0], q[1] - f(q[0])]; }, back: q => { const p = rot([q[0], q[1] + f(q[0])], c, s); return [p[0] + a[0], p[1] + a[1]]; } };
}
const dense = (P, step) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(dist(p, q) / step)); return Array.from({ length: n }, (_, j) => lerp(p, q, j / n)); });
function objectRuns(o, cur) {
  if (o.start) { // 指定起針點：從該點開始，色塊則先在圖形內走到第一針
    const s = o.start, R = objectRuns({ ...o, start: null, exact: true }, s), t = resolveType(o); if (!R.length || !['tatami', 'satinfill'].includes(t) || o.items) return R;
    const e = R[0][0], n = Math.ceil(dist(s, e) / 2); for (let i = 0, m = n * 4; i <= m; i++) { const p = lerp(s, e, m ? i / m : 0); if (i < m - 1 && !inside(o.rings, p[0], p[1], o.rule)) return R; }
    if (n) R[0] = [...Array.from({ length: n }, (_, i) => lerp(s, e, i / n)), ...R[0]]; return R;
  }
  if (o.apart && o.kind === 'fill' && !o.groups && !o.fx) { const G = parts(o.rings.map(r => ({ ...r, closed: true }))); if (G.length > 1) o = { ...o, type: resolveType(o), rings: G.flat(), groups: G.map(g => g.length) }; } /* 分開的小塊各自車縫 */
  const type = resolveType(o), runs = []; const push = R => { for (const r of R) if (r.length > 1) { runs.push(r); cur = r[r.length - 1]; } };
  if (o.items) { // 花樣：逐個元素就近車縫，並裁切在圖形範圍內
    const pool = o.items.map(q => ({ q, b: bbox(q.rings) })), clip = { rings: o.rings, rule: o.rule };
    while (pool.length) {
      let b = 0, bd = Infinity; pool.forEach((e, j) => { const d = hyp(Math.max(e.b.x0 - cur[0], 0, cur[0] - e.b.x1), Math.max(e.b.y0 - cur[1], 0, cur[1] - e.b.y1)); if (d < bd) { bd = d; b = j; } }); const { q } = pool.splice(b, 1)[0];
      push(objectRuns({ ...o, items: null, groups: null, mixed: false, rule: 'nonzero', clip: q.free ? null : clip, ...q }, cur));
    }
  } else if (type === 'column') {
    const rest = []; for (let i = 0; i + 1 < o.rings.length; i += 2) if (o.rings[i].pts.length > 1) rest.push([o.rings[i], o.rings[i + 1]]);
    while (rest.length) { let b = 0, bd = Infinity; rest.forEach(([A, B], i) => { const n = Math.min(A.pts.length, B.pts.length) - 1; for (const k of o.dir === 'f' ? [0] : o.dir === 'r' ? [n] : [0, n]) { const d = dist(lerp(A.pts[k], B.pts[k], .5), cur); if (d < bd) { bd = d; b = i; } } }); push(columnRuns({ ...o, rings: rest.splice(b, 1)[0] }, cur)); }
  } else if (type === 'net') {
    push(netRuns(o.rings, o.rule, o.angle, o.spacing, cur, o.org));
  } else if (type === 'raw') { // 照片線條：每個點就是一針
    for (const q of o.rings) push([q.pts]);
  } else if (o.groups && o.mixed && (type === 'tatami' || type === 'satinfill')) { // 照片色塊：就近車縫，每塊各自決定針法
    let i = 0; const pool = o.groups.map(n => { const q = o.rings.slice(i, i + n); i += n; return { q, b: bbox(q) }; });
    while (pool.length) {
      let b = 0, bd = Infinity; pool.forEach((e, j) => { const d = hyp(Math.max(e.b.x0 - cur[0], 0, cur[0] - e.b.x1), Math.max(e.b.y0 - cur[1], 0, cur[1] - e.b.y1)); if (d < bd) { bd = d; b = j; } }); const { q } = pool.splice(b, 1)[0], sw = strokeWidth(q), t = o.type === 'auto' ? (sw < 2 ? 'satinfill' : 'tatami') : type;
      push(objectRuns({ ...o, groups: null, mixed: false, rings: q, type: t, rule: 'evenodd', angleAuto: false, angle: t === 'satinfill' && o.angleAuto !== false ? bestAngle(q) : o.angle, underlay: o.underlay && sw >= 1.5 }, cur));
    }
  } else if (o.groups && (type === 'tatami' || type === 'satinfill')) { // 文字：逐字、逐筆畫塊車縫
    let i = 0;
    for (const n of o.groups) {
      let rest = parts(o.rings.slice(i, i + n)); i += n;
      while (rest.length) {
        let b = 0, bd = Infinity; rest.forEach((q, j) => { for (const p of q[0].pts) { const d = dist(p, cur); if (d < bd) { bd = d; b = j; } } }); const q = rest.splice(b, 1)[0];
        const auto = type === 'satinfill' && o.angleAuto !== false;
        push(objectRuns({ ...o, groups: null, rings: q, type, rule: 'evenodd', angleAuto: false, angle: auto ? bestAngle(q) : o.angle, underlay: o.underlay && strokeWidth(q) >= 1.5 }, cur));
      }
    }
  } else if (type === 'fur') { // 毛流：順著梳毛的線排長短不一的針，邊緣像毛一樣參差
    const F = root && root.Fur || typeof require === 'function' && require('./fur.js'), R = o.rings.map(r => ({ pts: clean(r.pts, true) })).filter(r => r.pts.length > 2); if (!F || !R.length) return runs; const raster = (W, H, k, x0, y0) => { const M = new Uint8Array(W * H); for (const [r, sp] of rowSpans(R.map(r => ({ pts: r.pts.map(p => [(p[0] - x0) * k, (p[1] - y0) * k]) })), 1, o.groups ? 'evenodd' : o.rule)) if (r >= 0 && r < H) for (const [a, z] of sp) for (let x = Math.max(0, Math.ceil(a - .5)); x + .5 < z && x < W; x++) M[r * W + x] = 1; return M; };
    push(F.block(R, raster, bbox(R), { comb: o.comb || (o.guide ? [o.guide] : []), angle: o.angle, spacing: o.spacing, len: o.len, fringe: o.fringe ?? 1, sparse: o.sparse || 0, seed: o.seed || 1, underlay: !!o.underlay }, cur));
  } else if (FILLS[type]) {
    const rings = o.rings.map(r => ({ pts: clean(r.pts, true) })).filter(r => r.pts.length > 2), q = o.groups ? { ...o, rule: 'evenodd' } : o; if (!rings.length) return runs;
    if (o.underlay && ['contour', 'circle', 'spiralfill', 'radial'].includes(type)) push(fillRuns(rings, { angle: 45, spacing: 2.2, rule: q.rule, pull: -.6, len: 3.5, under: true }, cur)); push(specialRuns(type, rings, q, cur));
  } else if (type === 'tatami' || type === 'satinfill') {
    const rings = o.rings.map(r => ({ pts: clean(r.pts, true) })).filter(r => r.pts.length > 2); if (!rings.length) return runs;
    const satin = type === 'satinfill', angle = satin && o.angleAuto !== false ? mainAxis(rings) + 90 : o.angle;
    const W = o.guide && o.guide.length > 1 && !o.clip && !o.keep && warp(o.guide), V = W && rings.map(r => ({ pts: dense(r.pts, .5).map(W.fwd) }));
    const lay = q => W ? fillRuns(V, { ...q, angle: q.angle - angle, ...(!q.under && { len: Math.min(q.len, W.len) }) }, W.fwd(cur)).map(r => r.map(W.back)) : fillRuns(rings, q, cur);
    if (o.underlay) {
      if (satin) push(lay({ angle: angle + 90, spacing: 1.6, rule: o.rule, pull: -.5, len: 2.5, under: true, clip: o.clip }));
      else push(lay({ angle: angle + 90, spacing: 2.2, rule: o.rule, pull: -.6, len: 3.5, under: true, clip: o.clip }));
    }
    push(lay({ angle, spacing: satin ? o.spacing / 2 : o.spacing, rule: o.rule, pull: o.edge ? -.1 : o.pull, len: o.len, satin, lead: runs.length > 0, clip: o.clip, keep: o.keep }));
    if (o.edge && !o.clip) { // 收邊線：沿著邊緣走一圈，蓋住參差的針腳
      const rest = rings.map(r => { const P = r.pts, n = P.length, I = P.map((p, i) => { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], l = dist(a, b) || 1; return [-(b[1] - a[1]) / l * .1, (b[0] - a[0]) / l * .1]; }); let v = 0; P.forEach((p, i) => { v += inside(rings, p[0] + I[i][0], p[1] + I[i][1], o.rule) ? 1 : -1; }); const g = v < 0 ? -1 : 1; return P.map((p, i) => [p[0] + I[i][0] * g, p[1] + I[i][1] * g]); });
      while (rest.length) { let b = 0, k = 0, bd = Infinity; rest.forEach((P, i) => P.forEach((p, j) => { const d = dist(p, cur); if (d < bd) { bd = d; b = i; k = j; } })); const P = rest.splice(b, 1)[0], L = [...P.slice(k), ...P.slice(0, k + 1)]; push([resample([...L, ...L.slice(1, 3)], 1.1)]); }
    }
  } else {
    let rest = o.rings.slice();
    while (rest.length) {
      let b = 0, bd = Infinity;
      rest.forEach((r, i) => { const E = r.closed ? r.pts : [r.pts[0], r.pts[r.pts.length - 1]]; for (const p of E) { const d = dist(p, cur); if (d < bd) { bd = d; b = i; } } });
      push(lineRuns(rest.splice(b, 1)[0], { type, len: o.runLen, cell: o.cell, motif: o.motif, spacing: o.spacing, width: o.width, taper: o.taper, pull: o.pull, underlay: o.underlay, dir: o.dir, exact: o.exact, fringe: o.fringe, lean: o.lean, seed: o.seed }, cur));
    }
  }
  return runs;
}

/* ---------- 花樣效果 ---------- */
/** 蕾絲網底：平行線裁切在圖形內，沿邊緣串成少數幾條連續線 */
function netRuns(rings, rule, angle, gap, cur, org) {
  const th = angle * Math.PI / 180, c = Math.cos(-th), s = Math.sin(-th), L = [], oy = rot(org, c, s)[1] + gap / 2; // 讓網格交點落在圖形中心
  for (const [k, sp] of rowSpans(rings.map(r => ({ pts: r.pts.map(p => { const q = rot(p, c, s); return [q[0], q[1] - oy]; }) })), gap, rule)) for (const q of sp) if (q[1] - q[0] > .8) L.push([[q[0], (k + .5) * gap + oy], [q[1], (k + .5) * gap + oy]].map(p => rot(p, c, -s)));
  const out = []; let run = null;
  while (L.length) {
    let b = 0, bd = Infinity, rev = false; L.forEach((l, i) => { const d = dist(l[0], cur), e = dist(l[1], cur); if (Math.min(d, e) < bd) { bd = Math.min(d, e); b = i; rev = e < d; } });
    const l = L.splice(b, 1)[0]; if (rev) l.reverse(); if (run && bd < gap * 2.2) run.push(...resample([cur, l[0]], 2).slice(1), ...resample(l, 2).slice(1)); else { run = resample(l, 2); out.push(run); } cur = l[1];
  }
  return out;
}
const FX = { gradient: '漸層', dots: '波點', stripe: '條紋', check: '格紋', lace: '蕾絲' };
/** 把帶效果的物件展開成一到多個單色物件；花樣以圖形中心為基準，會跟著圖形移動 */
function expand(o) {
  if (o.kind !== 'fill' || !FX[o.fx]) return [o];
  const b = bbox(o.rings), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, R = hyp(b.w, b.h) / 2 + 1, base = { ...o, fx: '', type: 'tatami', angleAuto: false, guide: null }, two = o.fxTwo ? o.fxColor : o.color;
  const a = o.fxAngle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), P = (x, y) => [cx + x * ca - y * sa, cy + x * sa + y * ca], box = (x, y, w, h) => [{ closed: true, pts: [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)] }];
  const layer = (color, items) => ({ ...base, groups: null, color, items }), inn = (x, y) => inside(o.rings, x, y, o.rule);
  if (o.fx === 'gradient') { // 同一組針列分給兩色，比例沿方向漸變，兩色交錯而不重疊
    const g = o.fxAngle - 90, t = -g * Math.PI / 180, ys = o.rings.flatMap(r => r.pts.map(p => p[0] * Math.sin(t) + p[1] * Math.cos(t))); let y0 = Infinity, y1 = -Infinity; for (const y of ys) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const A = new Set(), B = new Set(); let e = .5; for (let k = Math.floor(y0 / o.spacing) - 1; k <= y1 / o.spacing + 1; k++) { let u = ((k + .5) * o.spacing - y0) / (y1 - y0 || 1); u = Math.max(0, Math.min(1, (u - .12) / .76)); if (!o.fxTwo) u = Math.min(.9, u * .95); e += u; if (e >= 1) { e -= 1; B.add(k); } else A.add(k); }
    const L = [{ ...base, angle: g, keep: k => A.has(k), underlay: o.underlay && o.fxTwo }]; if (o.fxTwo) L.push({ ...base, angle: g, color: two, underlay: false, keep: k => B.has(k) }); return L;
  }
  const size = Math.max(.8, o.fxSize), gap = Math.max(.8, o.fxGap);
  if (o.fx === 'dots') {
    let p = Math.max(size + .8, size + gap); while ((2 * R / p) ** 2 * 1.15 > 1500) p *= 1.15; const items = [], n = Math.ceil(R / p) + 1, rh = p * .866, D = Array.from({ length: 36 }, (_, i) => [size / 2 * Math.cos(i / 18 * Math.PI), size / 2 * Math.sin(i / 18 * Math.PI)]);
    for (let j = -n - 1; j <= n + 1; j++) for (let i = -n; i <= n; i++) { const q = P((i + (j & 1 ? .5 : 0)) * p, j * rh); let h = inn(q[0], q[1]) ? 1 : 0; for (let k = 0; k < 12; k++) if (inn(q[0] + D[k * 3][0] * .85, q[1] + D[k * 3][1] * .85)) h++; if (h >= 6) items.push({ rings: [{ closed: true, pts: D.map(d => [q[0] + d[0], q[1] + d[1]]) }], type: size <= 7 ? 'satinfill' : 'tatami', angle: 0, underlay: o.underlay && size >= 3 }); }
    return o.fxTwo ? [{ ...base, angle: 45 }, layer(two, items)] : [layer(o.color, items)];
  }
  if (o.fx === 'stripe' || o.fx === 'check') {
    let k = 1; while (2 * R / ((size + gap) * k) > 200) k *= 1.2; const w = size * k, g = gap * k, n = Math.ceil(R / (w + g)) + 1;
    if (o.fx === 'stripe') { const S = (w0, off) => { const I = []; for (let i = -n; i <= n; i++) I.push({ rings: box(-R, i * (w + g) + off, 2 * R, w0), type: w0 <= 7 ? 'satinfill' : 'tatami', angle: o.fxAngle + (w0 <= 7 ? 90 : 0) }); return I; }; const L = [layer(o.color, S(w, -w / 2))]; if (o.fxTwo) L.push(layer(two, S(g, w / 2))); return L; }
    const H = [], V = []; for (let i = -n; i <= n; i++) { const p = i * (w + g) - w / 2; H.push({ rings: box(-R, p, 2 * R, w), angle: o.fxAngle }); V.push({ rings: box(p, -R, w, 2 * R), angle: o.fxAngle + 90 }); } // 半透的疏針，交叉處自然變深
    return [layer(o.color, H), layer(two, V)].map(l => ({ ...l, spacing: o.spacing * 1.7, underlay: false }));
  }
  // 蕾絲：網底 → 緞面邊 → 扇形花邊 → 小花
  const L = [{ ...base, groups: null, type: 'net', org: [cx, cy], angle: o.fxAngle + 45, spacing: size }, { ...base, groups: null, type: 'net', org: [cx, cy], angle: o.fxAngle - 45, spacing: size }], fl = [], n = Math.ceil(R / size) + 2, r = size * 1.05, q45 = Math.SQRT1_2;
  if ((2 * n / 3) ** 2 < 3000) for (let i = -Math.ceil(n / 3); i <= n / 3; i++) for (let j = -Math.ceil(n / 3); j <= n / 3; j++) { const u = i * 3 * size, v = j * 3 * size, q = P((u - v) * q45, (u + v) * q45), ok = Array.from({ length: 12 }, (_, m) => inn(q[0] + r * 1.35 * Math.cos(m * .5236), q[1] + r * 1.35 * Math.sin(m * .5236))).every(Boolean); if (!ok) continue; const F = Array.from({ length: 60 }, (_, m) => { const t = m / 30 * Math.PI, z = r * (.68 + .32 * Math.cos(5 * t)); return [q[0] + z * Math.sin(t), q[1] - z * Math.cos(t)]; }); fl.push({ rings: [{ closed: true, pts: F }], type: 'satinfill', angle: 0, free: true, underlay: false }); }
  const bw = Math.max(1, Math.min(2.2, size * .5, strokeWidth(o.rings) * .25)), edge = []; L.push({ ...base, groups: null, type: 'satinline', width: bw, underlay: true });
  for (const q of parts(o.rings.map(r => ({ closed: true, pts: clean(r.pts, true) })).filter(r => r.pts.length > 2))) {
    const E = bbox(q), pts = q[0].pts; if (Math.min(E.w, E.h) < size * 4 || strokeWidth(q) < size * 2) continue; /* 太窄的部位加花邊會糊掉 */ const Q = pts.concat([pts[0]]); let len = 0; for (let i = 1; i < Q.length; i++) len += dist(Q[i - 1], Q[i]);
    const m = Math.max(6, Math.round(len / (size * 1.5))), N = resample(Q, len / m), sc = []; for (let i = 0; i < N.length - 1; i++) { const a = N[i], z = N[i + 1], d = dist(a, z) || 1, mx = (a[0] + z[0]) / 2, my = (a[1] + z[1]) / 2; let nx = (z[1] - a[1]) / d, ny = -(z[0] - a[0]) / d; if (inside([q[0]], mx + nx * .3, my + ny * .3, 'evenodd')) { nx = -nx; ny = -ny; } for (let t = 0; t < 12; t++) { const f = t / 12, h = Math.sin(f * Math.PI) * d * .55; sc.push([a[0] + (z[0] - a[0]) * f + nx * h, a[1] + (z[1] - a[1]) * f + ny * h]); } }
    edge.push({ closed: true, pts: sc });
  }
  if (edge.length) L.push({ ...base, groups: null, type: 'satinline', width: Math.max(1, bw * .7), rings: edge, underlay: false, pull: .1 }); if (fl.length) L.push(layer(two, fl)); return L;
}

const STITCH = 0, JUMP = 1, TRIM = 2, COLOR = 3;
/** 回傳 {cmds:[{x,y,c,o}], colors:[hex]}；座標以設計中心為原點 */
/** 兩點之間是否都在同一個物件的範圍內（留一小段線也看不出來） */
function within(o, a, b) { const P = o.kind === 'column' ? o.rings.filter((_, i) => i % 2 === 0).map((r, i) => [columnRing(r.pts, o.rings[i * 2 + 1].pts, o.taper)]) : [o.rings], n = Math.ceil(dist(a, b) / .3); for (let i = 1; i < n; i++) { const p = lerp(a, b, i / n); if (!P.some(g => inside(g, p[0], p[1], o.kind === 'column' ? 'nonzero' : o.rule))) return false; } return true; }
function build(objs, opt) {
  /* trimAt：超過幾 mm 剪線；autoTrim：總開關；bare：所有物件露在外面的短跳線也剪 */ opt = Object.assign({ trimAt: 3, autoTrim: true, bare: false }, opt); const cmds = [], colors = []; let cur = [0, 0], down = false;
  const st = (p, o) => { cmds.push({ x: p[0], y: p[1], c: STITCH, o }); cur = p; };
  const tie = (p, q, o) => { const d = dist(p, q); if (d < .1) return; const e = lerp(p, q, Math.min(1, .7 / d)); st(e, o); st(p, o); st(e, o); st(p, o); };
  let prev = null, po = null, src = null, was = null; const slim = o => (o.kind === 'line' || o.kind === 'column') && !o.seq; // 分開畫的短線（腮紅、眉毛）靠得再近，中間也不留線
  const touch = (o, a, b) => { const w = Math.max(.4, o.kind === 'line' ? o.width : 0) / 2; return o.kind === 'column' ? within(o, a, b) : [.25, .5, .75].every(t => { const p = lerp(a, b, t); return o.rings.some(r => r.pts.some((q, i) => { if (!i) return false; const z = r.pts[i - 1], dx = q[0] - z[0], dy = q[1] - z[1], u = Math.max(0, Math.min(1, ((p[0] - z[0]) * dx + (p[1] - z[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - z[0] - u * dx, p[1] - z[1] - u * dy) <= w + .15; })); }); };
  let raw = false; const off = () => { if (down && prev && !raw) tie(cur, prev, po); down = false; };
  for (const o of objs.flatMap(o => o.hidden ? [] : expand(o))) {
    const runs = objectRuns(o, cur); if (!runs.length) continue;
    if (colors[colors.length - 1] !== o.color) { if (colors.length) { off(); cmds.push({ x: cur[0], y: cur[1], c: TRIM, o: po }, { x: cur[0], y: cur[1], c: COLOR, o: po }); } colors.push(o.color); }
    for (const r of runs) {
      const first = r === runs[0] && src !== o.id, mode = first && o.trim || 'auto'; src = o.id; // 接到這個物件的方式
      if (mode === 'run' && down && dist(cur, r[0]) >= 1) { const a = cur, m = Math.ceil(dist(a, r[0]) / 2.5); for (let j = 1; j < m; j++) { prev = cur; st(lerp(a, r[0], j / m), o.id); } prev = cur; st(r[0], o.id); }
      const d = dist(cur, r[0]), gap = opt.autoTrim && d >= .6 && (o.apart && !first && !within(o, cur, r[0]) || opt.bare && first && mode === 'auto' && was && slim(o) && slim(was) && !touch(o, cur, r[0]) && !touch(was, cur, r[0])), next = r.find(p => dist(p, r[0]) > .3) || r[1];
      if (!(down && d < (o.seq ? .05 : 1) && mode !== 'cut' && !gap)) { /* 讀入的檔案照原本的跳線 */
        const long = down && (mode === 'cut' || gap || opt.autoTrim && mode !== 'keep' && (d >= opt.trimAt || (o.auto || opt.bare) && !o.seq && d >= 1.2 && !within(o, cur, r[0]))); /* 自動轉換：會露在外面的短跳線也剪掉 */ off();
        if (long) cmds.push({ x: cur[0], y: cur[1], c: TRIM, o: po });
        cmds.push({ x: r[0][0], y: r[0][1], c: JUMP, o: o.id }); cur = r[0]; st(r[0], o.id); if (!o.seq) tie(r[0], next, o.id); down = true;
      } else if (d > .05) { prev = cur; st(r[0], o.id); }
      for (let i = 1; i < r.length; i++) {
        const l = dist(cur, r[i]); if (!o.seq && (l < .3 && i < r.length - 1 || l < .05)) continue;
        const from = cur, n = Math.ceil(l / 10); for (let j = 1; j <= n; j++) st(lerp(from, r[i], j / n), o.id); prev = from;
      }
      po = o.id; raw = !!o.seq; was = o;
    }
  }
  off(); if (cmds.length) cmds.push({ x: cur[0], y: cur[1], c: TRIM, o: po });
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const s of cmds) if (s.c === STITCH) { a = Math.min(a, s.x); b = Math.min(b, s.y); c = Math.max(c, s.x); d = Math.max(d, s.y); }
  if (!cmds.length) a = b = c = d = 0;
  return { cmds, colors, box: { x0: a, y0: b, x1: c, y1: d, w: c - a, h: d - b } };
}

/* ---------- 檔案格式（單位 0.1 mm） ---------- */
function units(plan) {
  const cx = (plan.box.x0 + plan.box.x1) / 2, cy = (plan.box.y0 + plan.box.y1) / 2;
  return plan.cmds.map(s => ({ x: Math.round((s.x - cx) * 10), y: Math.round((s.y - cy) * 10), c: s.c }));
}
function ext(U) { let a = 0, b = 0, c = 0, d = 0; for (const s of U) if (s.c === STITCH) { a = Math.min(a, s.x); b = Math.min(b, s.y); c = Math.max(c, s.x); d = Math.max(d, s.y); } return [a, b, c, d]; }
const ascii = (t, n) => (String(t).replace(/[^\x20-\x7e]/g, '').trim() || 'DESIGN').slice(0, n);
const bytes = s => Array.from(s, ch => ch.charCodeAt(0));
/** 逐步走到目標；超過 max 就切成多步，切出來的步驟維持同一種指令 */
function steps(dx, dy, max) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / max)), o = []; let px = 0, py = 0;
  for (let i = 1; i <= n; i++) { const x = Math.round(dx * i / n), y = Math.round(dy * i / n); o.push([x - px, y - py]); px = x; py = y; } return o;
}
function dstRec(dx, dy, flag) {
  let b = [0, 0, flag]; dy = -dy; // DST 的 y 向上
  const put = (v, w, i, plus, minus) => { if (v > (w - 1) / 2) { b[i] |= plus; return v - w; } if (v < -(w - 1) / 2) { b[i] |= minus; return v + w; } return v; };
  dx = put(dx, 81, 2, 0x04, 0x08); dx = put(dx, 27, 1, 0x04, 0x08); dx = put(dx, 9, 0, 0x04, 0x08); dx = put(dx, 3, 1, 0x01, 0x02); dx = put(dx, 1, 0, 0x01, 0x02);
  dy = put(dy, 81, 2, 0x20, 0x10); dy = put(dy, 27, 1, 0x20, 0x10); dy = put(dy, 9, 0, 0x20, 0x10); dy = put(dy, 3, 1, 0x80, 0x40); dy = put(dy, 1, 0, 0x80, 0x40);
  if (dx || dy) throw new Error('DST 位移超出範圍'); return b;
}
function toDST(plan, name) {
  const U = units(plan), body = []; let x = 0, y = 0, n = 0, co = 0; const add = r => { body.push(...r); n++; };
  for (const s of U) {
    if (s.c === TRIM) { add(dstRec(2, 2, 0x83)); add(dstRec(-4, -4, 0x83)); add(dstRec(2, 2, 0x83)); continue; }
    if (s.c === COLOR) { add([0, 0, 0xC3]); co++; continue; }
    for (const [dx, dy] of steps(s.x - x, s.y - y, 121)) add(dstRec(dx, dy, s.c === JUMP ? 0x83 : 0x03)); x = s.x; y = s.y;
  }
  add([0, 0, 0xF3]);
  const e = ext(U), p = (v, w) => String(Math.abs(v)).padStart(w), sg = v => (v < 0 ? '-' : '+') + p(v, 5);
  const h = `LA:${ascii(name, 16).padEnd(16)}\rST:${p(n, 7)}\rCO:${p(co, 3)}\r+X:${p(e[2], 5)}\r-X:${p(e[0], 5)}\r+Y:${p(e[1], 5)}\r-Y:${p(e[3], 5)}\rAX:${sg(x)}\rAY:${sg(-y)}\rMX:+    0\rMY:+    0\rPD:******\r`;
  const H = bytes(h); H.push(0x1a); while (H.length < 512) H.push(0x20); return Uint8Array.from(H.concat(body));
}
function toEXP(plan) {
  const o = []; let x = 0, y = 0;
  for (const s of units(plan)) {
    if (s.c === TRIM) { o.push(0x80, 0x80, 0x07, 0x00); continue; } if (s.c === COLOR) { o.push(0x80, 0x01, 0, 0); continue; }
    for (const [dx, dy] of steps(s.x - x, s.y - y, 127)) { if (s.c === JUMP) o.push(0x80, 0x04); o.push(dx & 255, -dy & 255); } x = s.x; y = s.y;
  }
  return Uint8Array.from(o);
}
// Brother 內建線色 1–61 的 RGB，取自 pyembroidery 1.5.1（MIT）
const PEC = ('0e1f7c 0a55a3 008777 4b6baf ed171f d15c00 913697 e49acb 915fac 9ed67d e8a900 feba35 ffff00 70bc1f ba9800 a8a8a8 7d6f00 ffffb3 4f5556 000000 0b3d91 770176 293133 2a1301 f64a8a b27624 fcbbc5 fe370f f0f0f0 6a1c8a a8ddc4 ' +
  '2584bb feb343 fff36b d0a660 d15400 66ba49 134a46 878787 d8ccc6 435607 fdd9de f993bc 003822 b2afd4 686ab0 efe3b9 f73866 b54b64 132b1a c70156 fe9e32 a8deeb 00673e 4e2990 2f7e20 ffcccc ffd911 095ba6 f0f970 e3f35b').split(' ');
const rgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
/** 每個線色配一個不重複的內建色號，讓全部加起來的色差最小（白色不會被米色先搶走） */
function pecIndex(colors) {
  const U = [...new Set(colors)], N = PEC.length, cost = U.map(h => { const c = rgb(h); return PEC.map(q => { const r = rgb(q), m = (c[0] + r[0]) / 2; return (2 + m / 256) * (c[0] - r[0]) ** 2 + 4 * (c[1] - r[1]) ** 2 + (2 + (255 - m) / 256) * (c[2] - r[2]) ** 2; }); });
  const at = [], own = Array(N).fill(-1); U.forEach((h, k) => { let b = 0, bd = Infinity; cost[k].forEach((d, i) => { if ((own[i] < 0 || k >= N) && d < bd) { bd = d; b = i; } }); at[k] = b; if (own[b] < 0) own[b] = k; });
  for (let again = U.length <= N, n = 0; again && n < 50; n++) { again = false; for (let k = 0; k < U.length; k++) for (let i = 0; i < N; i++) { const o = own[i], a = at[k]; if (i === a) continue; if (cost[k][i] + (o < 0 ? 0 : cost[o][a]) < cost[k][a] + (o < 0 ? 0 : cost[o][i]) - 1e-6) { own[a] = o; own[i] = k; at[k] = i; if (o >= 0) at[o] = a; again = true; } }
    for (let k = 0; k < U.length; k++) for (let o = 0; o < U.length; o++) for (let i = 0; i < N; i++) if (k !== o && own[i] < 0 && cost[k][at[o]] + cost[o][i] < cost[k][at[k]] + cost[o][at[o]] - 1e-6) { const a = at[k]; at[k] = at[o]; at[o] = i; own[at[k]] = k; own[i] = o; own[a] = -1; again = true; } }
  const map = new Map(U.map((h, k) => [h, at[k] + 1])); return colors.map(h => map.get(h));
}
function toPES(plan, name) {
  const U = units(plan), e = ext(U), w = e[2] - e[0], h = e[3] - e[1], idx = pecIndex(plan.colors);
  if (idx.length > 255) throw new Error('PES 最多 255 個換色區塊'); if (Math.max(w, h) > 4000) throw new Error('PES 尺寸不可超過 400 mm');
  const o = bytes('#PES0001').concat([0x16], Array(13).fill(0));
  o.push(...bytes('LA:' + ascii(name, 8).padEnd(16) + '\r'), ...Array(12).fill(0x20), 0xFF, 0x00, 6, 38, ...Array(12).fill(0x20), idx.length - 1, ...idx, ...Array(463 - idx.length).fill(0x20));
  const start = o.length, le = v => [v & 255, v >> 8 & 255];
  o.push(0, 0, 0, 0, 0, 0x31, 0xFF, 0xF0, ...le(w), ...le(h), ...le(0x1E0), ...le(0x1B0));
  const long = (v, f) => { const q = v & 0xFFF | 0x8000 | f << 8; return [q >> 8, q & 255]; };
  let x = 0, y = 0, two = true, trimmed = false;
  for (const s of U) {
    if (s.c === TRIM) { trimmed = true; continue; }
    if (s.c === COLOR) { o.push(0xFE, 0xB0, two ? 2 : 1); two = !two; continue; }
    for (const [dx, dy] of steps(s.x - x, s.y - y, 2000)) {
      // 長跳線拆段時只有第一段帶剪線旗標，否則機器會重複剪線
      if (s.c === JUMP) { const f = trimmed ? 0x20 : 0x10; o.push(...long(dx, f), ...long(dy, f)); trimmed = false; }
      else if (dx > -64 && dx < 63 && dy > -64 && dy < 63) o.push(dx & 127, dy & 127); else o.push(...long(dx, 0), ...long(dy, 0));
    }
    x = s.x; y = s.y;
  }
  o.push(0xFF); const len = o.length - start; o[start + 2] = len & 255; o[start + 3] = len >> 8 & 255; o[start + 4] = len >> 16 & 255;
  // 機器螢幕縮圖：總圖 + 每色一張，48×38 單色
  const icons = Array.from({ length: idx.length + 1 }, () => new Uint8Array(228)); const k = Math.min(42 / (w || 1), 32 / (h || 1));
  const dot = (g, a, b) => { g[b * 6 + (a >> 3)] |= 1 << (a & 7); };
  for (const g of icons) { for (let a = 2; a < 46; a++) { dot(g, a, 1); dot(g, a, 36); } for (let b = 2; b < 36; b++) { dot(g, 1, b); dot(g, 46, b); } }
  let ci = 1; for (const s of U) { if (s.c === COLOR) ci++; if (s.c !== STITCH) continue; const a = Math.round(23.5 + (s.x - (e[0] + e[2]) / 2) * k), b = Math.round(18.5 + (s.y - (e[1] + e[3]) / 2) * k); dot(icons[0], a, b); dot(icons[ci], a, b); }
  let total = o.length; const out = new Uint8Array(total + icons.length * 228); out.set(o); for (const g of icons) { out.set(g, total); total += 228; } return out;
}

/* ---------- 讀取刺繡檔 ---------- */
/** 回傳依車縫順序的 [{color, runs}]，座標 mm，y 向下 */
function readStitches(buf, ext) {
  if (ext === 'jef') return readJEF(buf instanceof Uint8Array ? buf : new Uint8Array(buf));
  const B = buf instanceof Uint8Array ? buf : new Uint8Array(buf), out = []; let x = 0, y = 0, run = null, blk = null; const C = ['c62828', '1565c0', 'f4b400', '2e7d32', '6a1b9a', 'ef6c00', '00838f', '37474f'];
  const next = c => { blk = { color: '#' + (c || C[out.length % 8]), runs: [] }; out.push(blk); run = null; }, move = (dx, dy) => { x += dx; y += dy; run = null; }, sew = (dx, dy) => { if (!run) { run = [[x / 10, y / 10]]; blk.runs.push(run); } x += dx; y += dy; run.push([x / 10, y / 10]); };
  if (ext === 'pes' || ext === 'pec') {
    const tag = String.fromCharCode(...B.slice(0, 4)); if (tag !== '#PES' && tag !== '#PEC') throw new Error('這不是 PES 刺繡檔'); const p = tag === '#PEC' ? 8 : B[8] | B[9] << 8 | B[10] << 16; if (p + 533 > B.length) throw new Error('PES 檔不完整'); const n = (B[p + 48] + 1) & 255, col = i => PEC[(B[p + 49 + i] || 1) - 1] || '000000'; let i = p + 532, k = 0; next(col(0));
    const val = () => { const a = B[i]; if (a & 0x80) { let v = (a & 15) << 8 | B[i + 1]; if (v & 0x800) v -= 0x1000; i += 2; return [v, a & 0x30]; } i++; return [a >= 0x40 ? a - 0x80 : a, 0]; };
    while (i < B.length - 1) { if (B[i] === 0xFF) break; if (B[i] === 0xFE && B[i + 1] === 0xB0) { i += 3; k++; next(col(Math.min(k, n - 1))); continue; } const [a, f] = val(), [b, h] = val(); f | h ? move(a, b) : sew(a, b); }
  } else if (ext === 'dst') {
    if (B.length < 515) throw new Error('DST 檔不完整'); next(); const w = [[0, 1, 1], [0, 2, -1], [0, 4, 9], [0, 8, -9], [1, 1, 3], [1, 2, -3], [1, 4, 27], [1, 8, -27], [2, 4, 81], [2, 8, -81]], h = [[0, 128, 1], [0, 64, -1], [0, 32, 9], [0, 16, -9], [1, 128, 3], [1, 64, -3], [1, 32, 27], [1, 16, -27], [2, 32, 81], [2, 16, -81]];
    for (let i = 512; i + 2 < B.length; i += 3) { const q = [B[i], B[i + 1], B[i + 2]], sum = T => T.reduce((s, [k, m, v]) => q[k] & m ? s + v : s, 0); if ((q[2] & 0xF3) === 0xF3) break; const dx = sum(w), dy = -sum(h); if ((q[2] & 0xC3) === 0xC3) { move(dx, dy); next(); } else q[2] & 0x80 ? move(dx, dy) : sew(dx, dy); }
  } else if (ext === 'exp') {
    next(); const s = v => v > 127 ? v - 256 : v; for (let i = 0; i + 1 < B.length; i += 2) { if (B[i] !== 0x80) { sew(s(B[i]), -s(B[i + 1])); continue; } const c = B[i + 1]; i += 2; if (c === 0x80) run = null; else if (c === 1) { move(s(B[i]), -s(B[i + 1])); next(); } else if (c === 4) move(s(B[i]), -s(B[i + 1])); else sew(s(B[i]), -s(B[i + 1])); }
  } else throw new Error('只能開啟 PES、PEC、DST、EXP、JEF 刺繡檔');
  for (const b of out) b.runs = b.runs.filter(r => r.length > 1); const L = out.filter(b => b.runs.length); if (!L.length) throw new Error('檔案裡沒有針跡'); return L;
}

/* ---------- 幾何圖形 ---------- */
function shape(kind, n, R) {
  n = Math.max(3, Math.min(48, n | 0)); const poly = (m, f) => Array.from({ length: m }, (_, i) => f(i / m * 2 * Math.PI - Math.PI / 2, i)), P = (r, t) => [r * Math.cos(t), r * Math.sin(t)];
  const C = r => poly(120, t => P(r, t)), one = (pts, closed = true) => [{ pts, closed }];
  switch (kind) {
    case 'circle': return one(C(R));
    case 'square': return one([[-R, -R], [R, -R], [R, R], [-R, R]]);
    case 'polygon': return one(poly(n, t => P(R, t)));
    case 'star': return one(poly(2 * n, (t, i) => P(i % 2 ? R * (n < 5 ? .38 : n > 7 ? .65 : .42) : R, t)));
    case 'heart': return one(poly(140, t => { t += Math.PI / 2; return [R * Math.sin(t) ** 3, -R / 16 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }));
    case 'flower': return one(poly(n * 40, t => P(R * (.72 + .28 * Math.cos(n * (t + Math.PI / 2))), t)));
    case 'oval': return one(poly(120, t => [R * Math.cos(t), R * .65 * Math.sin(t)]));
    case 'triangle': return one(poly(3, t => P(R, t)));
    case 'rounded': return one(poly(160, t => { const c = Math.cos(t), s = Math.sin(t), q = (Math.abs(c) ** 6 + Math.abs(s) ** 6) ** (-1 / 6); return [R * q * c, R * q * s]; }));
    case 'arrow': return one([[-1, -.28], [.2, -.28], [.2, -.7], [1, 0], [.2, .7], [.2, .28], [-1, .28]].map(p => [p[0] * R, p[1] * R]));
    case 'plus': return one([[-.33, -1], [.33, -1], [.33, -.33], [1, -.33], [1, .33], [.33, .33], [.33, 1], [-.33, 1], [-.33, .33], [-1, .33], [-1, -.33], [-.33, -.33]].map(p => [p[0] * R, p[1] * R]));
    case 'leaf': return one([...Array.from({ length: 50 }, (_, i) => [R * .5 * Math.sin(i / 50 * Math.PI) ** 1.2, -R + 2 * R * i / 50]), ...Array.from({ length: 50 }, (_, i) => [-R * .5 * Math.sin(i / 50 * Math.PI) ** 1.2, R - 2 * R * i / 50])]);
    case 'drop': return one(poly(120, t => { const u = t + Math.PI / 2; return [R * .68 * Math.sin(u) * Math.sin(u / 2) ** 1.4, -R * Math.cos(u)]; }));
    case 'cloud': return one(poly(160, t => { let m = 0; for (const [x, y, r] of [[0, -.2, .5], [-.5, .1, .4], [.5, .1, .42], [0, .15, .4]]) { const c = Math.cos(t), s = Math.sin(t), b = c * x + s * y, d = b * b - x * x - y * y + r * r; if (d > 0) m = Math.max(m, b + Math.sqrt(d)); } return P(R * m, t); }));
    case 'ring': return [{ pts: C(R), closed: true }, { pts: C(R * .6).reverse(), closed: true }];
    case 'moon': { // 外圓弧 + 往回走的內圓弧，兩弧共用兩個尖端
      const a = .75, x = R * Math.cos(a), y = R * Math.sin(a), r = R * .8, cx = x - Math.sqrt(r * r - y * y), b = Math.atan2(y, x - cx);
      const outer = Array.from({ length: 90 }, (_, i) => P(R, a + i / 89 * 2 * (Math.PI - a)));
      const inner = Array.from({ length: 80 }, (_, i) => { const t = -b - i / 79 * 2 * (Math.PI - b); return [cx + r * Math.cos(t), r * Math.sin(t)]; });
      return one([...outer, ...inner.slice(1, -1)]);
    }
    case 'spiral': return one(Array.from({ length: n * 60 + 1 }, (_, i) => { const t = i / 60 * 2 * Math.PI; return P(R * i / (n * 60), t); }), false);
    case 'wave': return one(Array.from({ length: n * 24 + 1 }, (_, i) => [-R + 2 * R * i / (n * 24), R * .2 * Math.sin(i / 24 * 2 * Math.PI)]), false);
    case 'mandala': return [1, .72, .44].map((k, j) => ({ pts: poly(n * 40, t => P(R * k * (.8 + .2 * Math.cos(n * t + j * Math.PI)), t)), closed: true }));
  }
  throw new Error('未知圖形 ' + kind);
}

/* ---------- JEF（Janome） ---------- */
const JEF = '000000 ffffff ffff17 ff6600 2f5933 237336 65c2c8 ab5a96 f669a0 ff0000 b1704e 0b2f84 e4c35d 481a05 ac9cc7 fcf294 f999b7 fab381 c9a480 970533 a0b8cc 7fc21c e5e5e5 889b9b 98d6bd b2e1e3 368ba0 4f83ab 386a91 071650 f999a2 f9676b e3311f e2a188 b59474 e4cf99 ffcb00 e1add4 c3007e 80004b 540571 b10525 cae0c0 899856 5c941a 003114 5dae94 4cbf8f 007772 595b61 fffff2 b15818 cb8a07 986c80 98692d 4d3419 4c330b 33200a 523a97 0d217e 1e77ac b2dd53 f33689 de649e 984161 4c5612 4c881f e4de79 cb8a1a cba21c ff9805 fcb257 ffe505 f0331f 1a842d 386cae e3c4b4 e3ac81'.split(' ');
/** 相鄰兩色不會對到同一個色號，機器才會停下來換線 */
function jefIndex(colors) { let last = -1; return colors.map(h => { const c = rgb(h); let b = 0, bd = Infinity; JEF.forEach((q, i) => { if (i === last) return; const r = rgb(q), d = 2 * (c[0] - r[0]) ** 2 + 4 * (c[1] - r[1]) ** 2 + 3 * (c[2] - r[2]) ** 2; if (d < bd) { bd = d; b = i; } }); last = b; return b + 1; }); }
function toJEF(plan) {
  const U = units(plan), body = [], idx = jefIndex(plan.colors); let x = 0, y = 0, n = 1; const e = ext(U), w = e[2] - e[0], h = e[3] - e[1]; if (!idx.length) throw new Error('沒有針跡可以匯出');
  for (const s of U) { if (s.c === TRIM) { for (let i = 0; i < 3; i++) body.push(0x80, 2, 0, 0); n += 6; continue; } if (s.c === COLOR) { body.push(0x80, 1, 0, 0); n += 2; continue; } for (const [dx, dy] of steps(s.x - x, s.y - y, 127)) { if (s.c === JUMP) { body.push(0x80, 2); n++; } body.push(dx & 255, -dy & 255); n++; } x = s.x; y = s.y; }
  body.push(0x80, 0x10); const o = [], i32 = v => o.push(v & 255, v >> 8 & 255, v >> 16 & 255, v >> 24 & 255), hw = Math.round(w / 2), hh = Math.round(h / 2), D = new Date(), d2 = v => String(v).padStart(2, '0');
  i32(0x74 + idx.length * 8); i32(0x14); o.push(...bytes(`${D.getFullYear()}${d2(D.getMonth() + 1)}${d2(D.getDate())}${d2(D.getHours())}${d2(D.getMinutes())}${d2(D.getSeconds())}`), 0, 0); i32(idx.length); i32(n); i32(w < 500 && h < 500 ? 1 : w < 1260 && h < 1100 ? 3 : w < 1400 && h < 2000 ? 2 : w <= 2000 && h <= 2000 ? 4 : 0); for (const v of [hw, hh, hw, hh]) i32(v);
  for (const [a, b] of [[550, 550], [250, 250], [700, 1000], [700, 1000]]) { const p = a - hw, q = b - hh; for (const v of Math.min(p, q) >= 0 ? [p, q, p, q] : [-1, -1, -1, -1]) i32(v); } for (const i of idx) i32(i); for (const i of idx) i32(0x0D); return Uint8Array.from([...o, ...body]);
}
function readJEF(B) {
  if (B.length < 0x7e) throw new Error('JEF 檔不完整'); const V = new DataView(B.buffer, B.byteOffset, B.byteLength), off = V.getUint32(0, true), n = V.getUint32(24, true); if (off < 0x74 || off >= B.length || !n || n > 255) throw new Error('這不是 JEF 刺繡檔'); const s = v => v > 127 ? v - 256 : v, col = i => '#' + (JEF[(Math.abs(V.getInt32(0x74 + Math.min(i, n - 1) * 4, true)) || 1) - 1] || '000000'), out = [{ color: col(0), runs: [] }]; let x = 0, y = 0, run = null;
  for (let i = off; i + 1 < B.length; i += 2) { let c = 0; if (B[i] === 0x80) { c = B[i + 1]; if (c === 0x10) break; i += 2; } const dx = s(B[i]), dy = -s(B[i + 1]); if (!c) { if (!run) { run = [[x / 10, y / 10]]; out[out.length - 1].runs.push(run); } x += dx; y += dy; run.push([x / 10, y / 10]); } else { x += dx; y += dy; run = null; if (c === 1) out.push({ color: col(out.length), runs: [] }); } }
  for (const b of out) b.runs = b.runs.filter(r => r.length > 1); const L = out.filter(b => b.runs.length); if (!L.length) throw new Error('檔案裡沒有針跡'); return L;
}
/* ---------- 大圖分框 ---------- */
/** 把針跡分到幾個繡框。放得進同一框的整段不切；跨框的在接縫切開、重疊約 1 mm 並鎖針。相鄰兩框各繡同一組十字記號供對位 */
function splitPlan(plan, hw, hh) {
  const b = plan.box, M = 12, nx = b.w <= hw ? 1 : Math.ceil(b.w / (hw - 2 * M)), ny = b.h <= hh ? 1 : Math.ceil(b.h / (hh - 2 * M)); if (hw < 50 || hh < 50) throw new Error('繡框太小，沒有空間放對位記號'); const cw = b.w / nx, ch = b.h / ny, sx = (hw - cw) / 2 - 1, sy = (hh - ch) / 2 - 1, T = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) T.push({ i, j, blocks: new Map(), open: null, first: [], last: [], core: { x0: b.x0 + i * cw, y0: b.y0 + j * ch, x1: b.x0 + (i + 1) * cw, y1: b.y0 + (j + 1) * ch } });
  const at = p => T[Math.max(0, Math.min(ny - 1, Math.floor((p[1] - b.y0) / ch))) * nx + Math.max(0, Math.min(nx - 1, Math.floor((p[0] - b.x0) / cw)))], put = (t, ci, r) => { if (!t.blocks.has(ci)) t.blocks.set(ci, []); t.blocks.get(ci).push(r); };
  const lock = (p, q) => { const d = dist(p, q) || 1, e = lerp(p, q, Math.min(1, .7 / d)); return [p, e, p, e, p]; }, runs = []; let ci = 0, run = null; for (const c of plan.cmds) { if (c.c === COLOR) { ci++; run = null; } else if (c.c !== STITCH) run = null; else { if (!run) runs.push(run = { ci, P: [] }); run.P.push([c.x, c.y]); } }
  for (const { ci, P } of runs) {
    const q = bbox([{ pts: P }]), t = at([(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2]), c = t.core; if (q.x0 >= c.x0 - Math.max(0, sx) && q.x1 <= c.x1 + Math.max(0, sx) && q.y0 >= c.y0 - Math.max(0, sy) && q.y1 <= c.y1 + Math.max(0, sy)) { put(t, ci, P); continue; }
    const L = new Map(), all = []; let cur = at(P[0]); const start = (t, p, cutS) => { const r = { t, P: [p], cutS, cutE: false }; L.set(t, r); all.push(r); return r; }; start(cur, P[0], false);
    for (let i = 1; i < P.length; i++) { const n = at(P[i]); if (n === cur) { L.get(cur).P.push(P[i]); continue; } { let a = 0, z = 1; for (let k = 0; k < 12; k++) { const m = (a + z) / 2; if (at(lerp(P[i - 1], P[i], m)) === cur) a = m; else z = m; } const l = dist(P[i - 1], P[i]) || 1, A = lerp(P[i - 1], P[i], Math.min(1, a + .5 / l)), Z = lerp(P[i - 1], P[i], Math.max(0, a - .5 / l)); /* 剛好在接縫切開，兩邊各多 0.5 mm */ L.get(cur).P.push(A); L.get(cur).cutE = true; const o = L.get(n); if (o && dist(o.P[o.P.length - 1], Z) <= 3) { o.cutE = false; o.P.push(Z, P[i]); } else start(n, Z, true).P.push(P[i]); cur = n; } }
    for (const r of all) { let Q = r.P.filter((p, i, A) => !i || dist(p, A[i - 1]) > .05); if (Q.length < 2) continue; const n = Q.length; if (r.cutE) Q = [...Q.slice(0, n - 1), ...lock(Q[n - 1], Q[n - 2])]; if (r.cutS) Q = [...lock(Q[0], Q[1]), ...Q.slice(1)]; put(r.t, ci, Q); }
  }
  const cross = (x, y) => [resample([[x - 4, y], [x + 4, y]], 2), resample([[x, y - 4], [x, y + 4]], 2)], ends = (a, z, free) => free ? [a - 7, z + 7] : z - a > 30 ? [a + 8, z - 8] : [(a + z) / 2], K = T.map(t => t.blocks.size > 0);
  const pair = (a, c, P) => { if (!K[a] || !K[c]) return; for (const [x, y] of P) { T[a].last.push(...cross(x, y)); T[c].first.push(...cross(x, y)); } };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, c = T[k].core; if (i + 1 < nx) pair(k, k + 1, ends(c.y0, c.y1, ny === 1 && ch + 24 <= hh).map(y => [c.x1, y])); if (j + 1 < ny) pair(k, k + nx, ends(c.x0, c.x1, nx === 1 && cw + 24 <= hw).map(x => [x, c.y1])); }
  return { nx, ny, tiles: T.filter((t, k) => K[k]).map(t => { const B = [...t.blocks].sort((a, c) => a[0] - c[0]).map(([ci, runs]) => ({ color: plan.colors[ci], runs })), mk = (runs, near) => ({ color: near && near.color.toLowerCase() === '#8a8a8a' ? '#4f5556' : '#8a8a8a', runs, mark: true }); if (t.first.length) B.unshift(mk(t.first, B[0])); if (t.last.length) B.push(mk(t.last, B[B.length - 1])); return { i: t.i, j: t.j, core: t.core, blocks: B }; }) };
}
/** 使用者畫的圖形 → 一筆從 (0,0) 走到 (1,0) 的花樣 */
function motifFrom(L) {
  L = L.map(r => ({ closed: r.closed, pts: clean(r.pts, r.closed) })).filter(r => r.pts.length > 1); if (!L.length) throw new Error('沒有可以當花樣的線條'); const b = bbox(L), big = Math.max(b.w, b.h); if (big < .5) throw new Error('圖形太小'); let out;
  if (L.length === 1 && !L[0].closed && dist(L[0].pts[0], L[0].pts[L[0].pts.length - 1]) > big * .3) { let P = L[0].pts; if (P[0][0] > P[P.length - 1][0]) P = P.slice().reverse(); const a = P[0], z = P[P.length - 1], l = dist(a, z), c = (z[0] - a[0]) / l, s = (z[1] - a[1]) / l; out = P.map(p => [((p[0] - a[0]) * c + (p[1] - a[1]) * s) / l, ((p[1] - a[1]) * c - (p[0] - a[0]) * s) / l]); }
  else { const k = Math.min(.8 / (b.w || 1e-9), .9 / (b.h || 1e-9)), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, f = p => [.5 + (p[0] - cx) * k, (p[1] - cy) * k]; out = [[0, 0]]; for (const r of L.sort((p, q) => bbox([p]).x0 - bbox([q]).x0)) { let P = r.pts.map(f); if (r.closed) { let l = 0, m = 0; P.forEach((p, i) => { if (p[0] < P[l][0]) l = i; }); P = [...P.slice(l), ...P.slice(0, l)]; P.forEach((p, i) => { if (p[0] > P[m][0]) m = i; }); P = [...P, ...P.slice(0, m + 1)]; } else if (P[0][0] > P[P.length - 1][0]) P.reverse(); out.push(...P); } out.push([1, 0]); }
  out = simple(out, .008); if (out.length > 400) throw new Error('這個圖形太複雜，請用較簡單的線條'); return out.map(p => p.map(v => +v.toFixed(4)));
}
const API = { ENDS, turned, columnRing, taperAt, taperRing, JEF, jefIndex, toJEF, splitPlan, motifFrom, chain, clipLine, resample, FILLS, LINES, MOTIFS, offset, readStitches, turnAt, clean, FX, expand, trace, parts, strokeWidth, parsePath, bbox, inside, resolveType, objectRuns, build, toDST, toEXP, toPES, pecIndex, PEC, shape, units, STITCH, JUMP, TRIM, COLOR };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Stitch = API;
})(typeof self !== 'undefined' ? self : this);
