'use strict';
/* 打字轉輪廓：把字畫在隱藏畫布上再描邊，因此支援所有已安裝字型與中文 */
const TextTool = (() => {
  const FONTS = [['PingFang TC', '蘋方'], ['Heiti TC', '黑體'], ['Songti TC', '宋體'], ['Kaiti TC', '楷體'], ['BiauKai', '標楷體'], ['DFKai-SB', '標楷體（Windows）'], ['Yuanti TC', '圓體'], ['Yuanti SC', '圓體（簡）'], ['Baoli TC', '報隸'], ['Hannotate TC', '手札體'], ['HanziPen TC', '翩翩體'], ['Wawati TC', '娃娃體'], ['Weibei TC', '魏碑'], ['Xingkai TC', '行楷'], ['LiSong Pro', '儷宋'], ['LiHei Pro', '儷黑'], ['Microsoft JhengHei', '微軟正黑體'], ['PMingLiU', '新細明體'], ['Noto Sans TC', 'Noto 黑體'], ['Noto Serif TC', 'Noto 宋體'],
    ['Arial'], ['Arial Black'], ['Arial Rounded MT Bold'], ['Helvetica Neue'], ['Futura'], ['Avenir Next'], ['Verdana'], ['Impact'], ['Georgia'], ['Times New Roman'], ['Didot'], ['Rockwell'], ['Cooper Black'], ['American Typewriter'], ['Courier New'], ['Chalkboard SE'], ['Comic Sans MS'], ['Marker Felt'], ['Noteworthy'], ['Bradley Hand'], ['Brush Script MT'], ['Snell Roundhand'], ['Zapfino']];
  const EM = 300, W = 900, custom = new Map(), cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true });
  const css = t => `${t.bold ? 'bold ' : ''}${EM}px "${t.font.replace(/["\\]/g, '')}", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  function has(f) { return ['monospace', 'serif'].some(b => { g.font = `80px ${b}`; const a = g.measureText('mmWil國1').width; g.font = `80px "${f}", ${b}`; return Math.abs(g.measureText('mmWil國1').width - a) > .5; }) || (() => { // 寬度碰巧相同時改比字形
    const ink = s => { g.font = s; const m = g.measureText('國Rg'); return [m.actualBoundingBoxAscent, m.actualBoundingBoxDescent, m.actualBoundingBoxRight].map(v => v.toFixed(1)).join(); }; return ink(`80px "${f}", serif`) !== ink('80px serif') && ink(`80px "${f}", monospace`) !== ink('80px monospace'); })(); }
  const available = () => [...[...custom.keys()].map(k => [k, k + '（已載入）']), ...FONTS.filter(f => has(f[0]))].map(f => [f[0], f[1] || f[0]]);
  async function loadFile(file) {
    const name = file.name.replace(/\.[^.]+$/, '').replace(/["\\]/g, ''), ff = new FontFace(name, await file.arrayBuffer());
    try { await ff.load(); } catch (e) { throw new Error('這個字型檔無法讀取，請使用 TTF、OTF、WOFF 或 WOFF2。'); } document.fonts.add(ff); custom.set(name, ff); return name;
  }
  const usable = t => custom.has(t.font) || has(t.font);
  const chars = s => typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(s)].map(x => x.segment) : [...s];
  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]|[\ud840-\ud888][\udc00-\udfff]/;
  function glyph(ch, cache) { // 以基線左端為原點，單位 px
    if (cache.has(ch)) return cache.get(ch);
    g.clearRect(0, 0, W, W); g.fillStyle = '#000'; g.textBaseline = 'alphabetic'; g.fillText(ch, W / 3, W * 2 / 3);
    const d = g.getImageData(0, 0, W, W).data, a = new Uint8Array(W * W); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    const r = Stitch.trace(a, W, W).map(P => P.map(p => [p[0] + .5 - W / 3, p[1] + .5 - W * 2 / 3])); cache.set(ch, r); return r;
  }
  /** t: {s,font,size,bold,space,arc,vert,rot} → {rings, groups}，中心在原點 */
  function build(t) {
    g.font = css(t); const ref = CJK.test(t.s) ? '國' : 'H', m = g.measureText(ref), k = t.size / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent), cache = new Map(), rings = [], groups = [];
    const sp = t.space / k, lines = t.s.replace(/\r/g, '').split('\n'), put = (ch, f) => { const R = glyph(ch, cache); if (!R.length) return; for (const P of R) rings.push({ closed: true, pts: P.map(f) }); groups.push(R.length); };
    if (t.vert) lines.forEach((L, c) => chars(L).forEach((ch, i) => { const w = g.measureText(ch).width; put(ch, p => [p[0] - w / 2 - c * EM * 1.3, p[1] + i * (EM * 1.05 + sp)]); }));
    else lines.forEach((L, li) => {
      const C = chars(L); let pre = ''; const pos = C.map((ch, i) => { pre += ch; const w = g.measureText(ch).width; return { ch, w, x: g.measureText(pre).width - w + i * sp }; });
      const tot = pos.length ? pos[pos.length - 1].x + pos[pos.length - 1].w : 0, R = t.arc && tot ? tot / (t.arc * Math.PI / 180) : 0, ly = li * EM * 1.35;
      for (const q of pos) { const cx = q.x + q.w / 2 - tot / 2; if (!R) put(q.ch, p => [p[0] - q.w / 2 + cx, p[1] + ly]); else { const a = cx / R, c = Math.cos(a), s = Math.sin(a); put(q.ch, p => { const x = p[0] - q.w / 2, y = p[1] + ly; return [R * s + x * c - y * s, R * (1 - c) + x * s + y * c]; }); } }
    });
    if (!rings.length) throw new Error('沒有可以刺繡的文字'); const z = (t.rot || 0) * Math.PI / 180, c = Math.cos(z), s = Math.sin(z);
    for (const r of rings) r.pts = r.pts.map(p => [(p[0] * c - p[1] * s) * k, (p[0] * s + p[1] * c) * k]);
    const b = Stitch.bbox(rings), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, n = v => Math.round(v * 1000) / 1000; for (const r of rings) r.pts = r.pts.map(p => [n(p[0] - x), n(p[1] - y)]); return { rings, groups };
  }
  return { available, loadFile, usable, build };
})();
