// 產生 50×50 mm 試繡小樣與檢查表。執行：node tools/make-sample.js
const S = require('../engine.js'), fs = require('fs'), path = require('path'), out = path.join(__dirname, '../sample');
const A = '#1565c0', B = '#c62828', objs = [];
const base = { type: 'auto', kind: 'fill', rule: 'nonzero', angle: 45, angleAuto: true, spacing: .4, len: 4, runLen: 2.5, pull: .2, underlay: true, width: 3, hidden: false };
const add = (name, color, rings, o) => objs.push({ ...base, id: objs.length + 1, name, color, rings, ...o });
const rect = (x, y, w, h) => [{ closed: true, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] }], line = (...pts) => [{ closed: false, pts }];
const at = (r, x, y) => r.map(q => ({ ...q, pts: q.pts.map(p => [p[0] + x, p[1] + y]) }));
const sq = rect(-22, -22, 14, 14), ci = at(S.shape('circle', 5, 7), 2, -15);
// 第 1 色：填滿
add('1 方塊', A, sq); add('2 圓形', A, ci);
[[.35, -22], [.4, -10], [.5, 2]].forEach(([d, x]) => add('4 線距 ' + d, A, rect(x, -4, 10, 10), { type: 'tatami', spacing: d }));
add('5 小圓 A', A, at(S.shape('circle', 5, 1.75), 18, -2)); add('5 小圓 B', A, at(S.shape('circle', 5, 1.75), 18, 4));
// 第 2 色：外框、緞面、線條
add('1 方塊外框', B, sq, { type: 'run' }); add('2 圓形外框', B, ci, { type: 'run' });
add('3 F 直', B, line([14, -21], [14, -9]), { kind: 'line', type: 'satinline', width: 2 }); add('3 F 上橫', B, line([14, -20], [21, -20]), { kind: 'line', type: 'satinline', width: 2 }); add('3 F 中橫', B, line([14, -15], [19, -15]), { kind: 'line', type: 'satinline', width: 2 });
[[1, -21], [2, -17], [3, -12], [5, -5]].forEach(([w, x]) => add(`6 緞面 ${w} mm`, B, line([x, 11], [x, 21]), { kind: 'line', type: 'satinline', width: w }));
add('7 單線', B, at(S.shape('wave', 4, 9), 12, 13), { kind: 'line', type: 'run', runLen: 2 }); add('7 三重線', B, at(S.shape('wave', 4, 9), 12, 19), { kind: 'line', type: 'bean', runLen: 2 });
add('8 外框 50 mm', B, rect(-25, -25, 50, 50), { type: 'run' });
const plan = S.build(objs), st = plan.cmds.filter(c => c.c === 0).length;
for (const f of ['PES']) fs.writeFileSync(`${out}/SAMPLE50.${f.toLowerCase()}`, S['to' + f](plan, 'SAMPLE50'));
fs.writeFileSync(`${out}/SAMPLE50.stitch.json`, JSON.stringify({ v: 1, name: 'SAMPLE50', hoop: '100×100', bg: '#eef0ee', objs }));
const U = S.units(plan);
let near = 0; plan.cmds.forEach((c, i) => { if (c.c === 1 && i && plan.cmds[i - 1].c === 0) near++; });
const trims = U.filter(s => s.c === 2).length; console.log({ st, box: plan.box, colors: plan.colors, trims, near });
// 檢查表
let ci2 = 0, d = plan.colors.map(() => ''); plan.cmds.forEach((c, i) => { if (c.c === 3) ci2++; else if (c.c === 1) d[ci2] += `M${c.x.toFixed(2)} ${c.y.toFixed(2)}`; else if (c.c === 0) d[ci2] += `L${c.x.toFixed(2)} ${c.y.toFixed(2)}`; });
const tag = (n, x, y) => `<circle cx="${x}" cy="${y}" r="1.9" fill="#fff" stroke="#1c2b33" stroke-width=".25"/><text x="${x}" y="${y + .95}" text-anchor="middle" font-size="2.7" fill="#1c2b33">${n}</text>`;
const svg = `<svg viewBox="-28 -28 56 56" role="img" aria-label="小樣預覽與編號">${d.map((q, i) => `<path d="${q}" fill="none" stroke="${plan.colors[i]}" stroke-width=".32" stroke-linejoin="round"/>`).join('')}${tag(1, -22, -22)}${tag(2, -4, -21)}${tag(3, 11, -21)}${tag(4, -11, 1)}${tag(5, 22, 1)}${tag(6, -8.8, 9.3)}${tag(7, 2.2, 16)}${tag(8, 25, 25)}</svg>`;
const rows = [
  ['1', '方塊與紅色外框', '紅線應沿著藍色邊緣走。', '紅線和藍色之間露出布：拉力補償加 0.1。藍色凸出紅線超過 0.5 mm：減 0.1。'],
  ['2', '圓形', '量橫向和直向，都應接近 14 mm。', '變橢圓：先加襯紙、把布繃緊，再加拉力補償。'],
  ['3', '字母 F', '方向應和圖上相同，沒有左右或上下顛倒。', '若顛倒，請拍照給我，這是檔案格式問題，不要用機器翻轉後照用。'],
  ['4', '三塊線距', '由左到右是 0.35、0.40、0.50 mm。選一塊「蓋得住布、又不會硬」的。', '把選中的數字填到「線距」。三塊都露布：再調小。三塊都硬或皺：再調大。'],
  ['5', '兩個小圓', '兩圓之間應剪線，不留長線。', '沒有剪線：查看設定裡的自動剪線。有些機型不會剪跳線，需手動修剪。'],
  ['6', '緞面 1、2、3、5 mm', '邊緣整齊、線面平順。', '1 mm 太細或斷線：細線改用三重線。5 mm 鬆垮易勾：縮窄或改平針填滿。'],
  ['7', '單線與三重線', '上方單線、下方三重線，都應連續不跳針。', '跳針：換新針，並檢查穿線與張力。'],
  ['8', '最外框', '四邊都應接近 50 mm，頭尾接合，四角是直角。', '每邊差 1 mm 以上或歪斜：布在框內滑動，重新繃布並加襯紙。'],
];
fs.writeFileSync(`${out}/試繡檢查表.html`, `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>50 mm 試繡檢查表</title><style>
@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0 auto;max-width:800px;padding:20px;color:#1c2b33;background:#fff;font:14px/1.5 "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:23px;margin:0 0 2px}h2{font-size:16px;margin:16px 0 5px}p{margin:0 0 6px}.top{display:grid;grid-template-columns:290px 1fr;gap:22px;align-items:start}svg{width:100%;display:block}ol,ul{margin:0;padding-left:20px}li{margin-bottom:3px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:5px 7px;border-bottom:1px solid #cfd8dc}th{background:#f3f6f7}tr{break-inside:avoid}td:last-child,th:last-child{width:46px;text-align:center}td:nth-child(2){font-weight:600;width:112px}.box{display:inline-block;width:16px;height:16px;border:1.5px solid #1c2b33;border-radius:2px}
.rec{display:grid;grid-template-columns:1fr 1fr;gap:12px 24px}.rec div{border-bottom:1px solid #1c2b33;min-height:27px}
.scroll{overflow-x:auto}@media(max-width:620px){.top,.rec{grid-template-columns:1fr}.top svg{max-width:320px}}@media print{body{padding:0;font-size:12px}.top{grid-template-columns:240px 1fr}td,th{padding:3px 6px}h2{margin-top:10px}}
</style></head><body><h1>50 mm 試繡檢查表</h1><p>${plan.box.w.toFixed(0)} × ${plan.box.h.toFixed(0)} mm，${st.toLocaleString('en')} 針，2 色</p>
<div class="top">${svg}<div><h2 style="margin-top:0">放進 Brother 刺繡機</h2><ol><li>把 SAMPLE50.pes 複製到隨身碟最外層，不要放進資料夾。</li><li>插上機器，從 USB 圖示選取 SAMPLE50。</li><li>機型沒有 USB 插孔時，依說明書用傳輸線或無線傳送。</li></ol>
<h2>上機前</h2><ol><li>用正式作品的布，背面加襯紙，平整繃緊。</li><li>裝 75/11 刺繡針、40 號刺繡線，底線用說明書指定的刺繡底線。</li><li>確認螢幕顯示約 50 × 50 mm、2 色。數字不同就先不要繡。</li><li>選 100 × 100 mm 以上的繡框，用機器的描邊功能確認針不會碰到框。</li><li>用較慢的速度開始，人不要離開。</li></ol>
<h2>換線順序</h2><p>第 1 色藍色，第 2 色紅色。用其他顏色也可以，但兩色要分得清楚。</p></div></div>
<h2>繡完後檢查</h2><p>先放鬆布料、拆框、放平，再測量。</p><div class="scroll"><table><tr><th>編號</th><th>部位</th><th>正常的樣子</th><th>不正常時怎麼調</th><th>通過</th></tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}<td><span class="box"></span></td></tr>`).join('')}</table></div>
<p style="margin-top:8px">背面也看一下：緞面背後的底線應約占中間三分之一。正面看得到底線，通常是上線太緊；背面看不到底線，通常是上線太鬆。</p>
<h2>紀錄</h2><div class="rec"><div>Brother 型號：</div><div>繡框尺寸：</div><div>布料與襯紙：</div><div>選中的線距：</div><div>外框實測（寬 × 高）：</div><div>圓形實測（橫 × 直）：</div></div></body></html>`);
