'use strict';
/* Brother Skitch PP1：把設計轉成機器用的 PEN 針跡，經藍牙直接傳送（Chrome／Edge 的 Web Bluetooth）。
   協定與固定針作法改寫自 Respira（Jan-Henrik Bruhn）、ZigZag（simpsoka）、Skitcho（ryzze-in），皆為 Apache-2.0，見 NOTICE.md。
   非 Brother 官方程式。 */
const Skitch = (() => {
  const ID = n => `a76eb9e${n}-f3ac-4990-84cf-3a94d2426b2b`, FEED = 1, CUT = 2, COLOR_END = 3, DATA_END = 5, LONG = 50;
  const R = Math.round, sleep = ms => new Promise(r => setTimeout(r, ms));
  const C = { info: 0x0000, state: 0x0001, trace: 0x0704, layout: 0x0705, progress: 0x0707, erase: 0x0708, uuid: 0x070a, start: 0x070e, settings: 0x0c02, size: 0x1200, data: 0x1201 };

  /** 設計 → 直線排列的針跡 {x,y（0.1 mm，中心為原點）,move,trim,color} */
  function flatten(plan) {
    const cx = (plan.box.x0 + plan.box.x1) / 2, cy = (plan.box.y0 + plan.box.y1) / 2, L = [];
    let color = 0, trim = false;
    for (const s of plan.cmds) {
      if (s.c === 2) { trim = true; continue; }
      if (s.c === 3) { color++; continue; }
      const q = L[L.length - 1], p = { x: R((s.x - cx) * 10), y: R((s.y - cy) * 10), move: s.c === 1, trim: s.c === 1 && trim, color };
      trim = false;
      if (p.move) {
        if (!q) continue;
        if (q.move) { p.trim = p.trim || q.trim; L.pop(); }
        L.push(p);
      } else if (!q || q.x !== p.x || q.y !== p.y || q.color !== color) L.push(p);
    }
    while (L.length && L[L.length - 1].move) L.pop();
    return L;
  }

  /** 固定針的方向：往前或往後看最多 5 針，長度固定為 8 */
  function heading(L, i, d) {
    let ax = 0, ay = 0, best = 0, bx = 0, by = 0;
    for (let k = 1; k <= 5; k++) {
      const s = L[i + d * k];
      if (!s) break;
      if (s.move) continue;
      ax += s.x - L[i].x; ay += s.y - L[i].y;
      const l = Math.hypot(ax, ay);
      if (l > best) { best = l; bx = ax; by = ay; }
      if (l >= 8) break;
    }
    return best > .1 ? [bx * 8 / best, by * 8 / best] : [8 / Math.SQRT2, 8 / Math.SQRT2];
  }

  /** 設計在這一點已經有幾次來回固定針（避免重複打結） */
  function tied(L, i, d) {
    const a = L[i];
    let n = 0;
    for (; n < 3; n++) {
      const from = L[i + d * 2 * n], m = L[i + d * (2 * n + 1)], b = L[i + d * (2 * n + 2)];
      if (!m || !b || m.color !== a.color || b.color !== a.color || m.move) break;
      if (d > 0 ? b.move : from.move) break;
      if (b.x !== a.x || b.y !== a.y || Math.hypot(m.x - a.x, m.y - a.y) > 10) break;
    }
    return n;
  }

  /** 轉成 PEN：每針 4 位元組，座標左移 3 位，低 3 位是旗標 */
  function encode(L) {
    const P = [], put = (x, y, fx, fy) => P.push([x, y, fx, fy]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const lock = (i, d, times) => {
      const a = L[i], h = heading(L, i, d);
      for (let k = times - tied(L, i, d); k > 0; k--) { put(R(a.x + h[0] * .875), R(a.y + h[1] * .875), 0, 0); put(a.x, a.y, 0, 0); }
    };
    L.forEach((s, i) => {
      const q = L[i - 1], far = q && Math.hypot(s.x - q.x, s.y - q.y) > LONG, hop = far ? FEED | CUT : FEED;
      if (!s.move) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
      if (q && s.color !== q.color) { // 換線：收線、標記這一色結束，再移到下一色起點
        lock(i - 1, -1, 2); P[P.length - 1][2] = COLOR_END;
        if (s.x !== q.x || s.y !== q.y) put(s.x, s.y, 0, hop);
        lock(i, 1, 3);
        if (!s.move) put(s.x, s.y, 0, 0);
      } else if (s.move) { // 5 mm 以上由機器剪線；較短的帶線過去，設計要剪的兩端加固定針
        const fix = far || s.trim;
        if (fix) lock(i - 1, -1, 1);
        put(s.x, s.y, 0, hop);
        if (fix) lock(i, 1, 3);
      } else { put(s.x, s.y, 0, 0); if (!i) lock(i, 1, 3); }
      if (i === L.length - 1) { lock(i, -1, 1); P[P.length - 1][2] = DATA_END; }
    });
    const bytes = new Uint8Array(P.length * 4), v = new DataView(bytes.buffer);
    P.forEach(([x, y, fx, fy], i) => { v.setInt16(i * 4, x << 3 | fx, true); v.setInt16(i * 4 + 2, y << 3 | fy, true); });
    return { bytes, records: P, box: P.length ? [x0, y0, x1, y1] : [0, 0, 0, 0] };
  }

  /** 版面：設計置中；放得進 70 mm 框就標 0，否則標 1（100 mm 框），和官方 App 相同 */
  function layout([a, b, c, d]) {
    const mx = R(-(a + c) / 2), my = R(-(b + d) / 2), o = new Uint8Array(24), v = new DataView(o.buffer);
    [mx, my, 100, 100, 0].forEach((t, i) => v.setInt16(i * 2, t, true));
    o[11] = a + mx >= -350 && b + my >= -350 && c + mx <= 350 && d + my <= 350 ? 0 : 1;
    [a + mx, b + my, c + mx, d + my, (a + c) / 2 + mx, (b + d) / 2 + my].forEach((t, i) => v.setInt16(12 + i * 2, R(t), true));
    return o;
  }
  function sizeInfo(B) { const o = new Uint8Array(7), v = new DataView(o.buffer); o[0] = 3; v.setUint32(1, B.length, true); v.setUint16(5, B.reduce((a, b) => a + b & 0xffff, 0), true); return o; }
  function chunks(B) {
    const out = [];
    for (let o = 0; o < B.length; o += 500) { const b = B.subarray(o, o + 500), d = new Uint8Array(b.length + 5); new DataView(d.buffer).setUint32(0, o, true); d.set(b, 4); d[d.length - 1] = b.reduce((x, y) => x + y & 255, 0); out.push(d); }
    return out;
  }
  function frame(c, d = []) { const o = new Uint8Array(2 + d.length); o[0] = c >> 8; o[1] = c & 255; o.set(d, 2); return o; }

  const STATE = {
    0x00: ['機器需要歸位', '請取下繡框，按機器上的 Accept 鍵，等手臂停下後再裝回繡框。'], 0x01: ['正在捲底線', ''], 0x10: ['待機中', ''],
    0x11: ['可以車縫', ''], 0x12: ['正在接收設計', ''], 0x20: ['等待檢查外框', '請按機器上的 Accept 鍵，繡框會沿設計外圍走一圈。'],
    0x21: ['正在檢查外框', '請看繡框走的範圍有沒有超出布料。'], 0x22: ['外框檢查完成', '範圍正確的話，按「準備車縫」。'],
    0x30: ['正在車縫', '要暫停請按機器上的 Start/Pause 鍵。'], 0x31: ['繡好了', ''], 0x32: ['車縫中斷', '請先排除機器上的問題。'],
    0x40: ['請換線', '換好下一個顏色後，在機器上確認。'], 0x41: ['已暫停', '按機器上的 Start/Pause 鍵繼續。'], 0x42: ['已停止', '請先排除機器上的問題。'],
    0x50: ['準備移開繡框', '請在機器上確認。'], 0x51: ['正在移開繡框', '']
  };
  const ERR = {
    0x01: '安全裝置停止。請關機，檢查針、梭床和底線有沒有纏線或卡住。', 0x02: '捲線器停止，請檢查線有沒有纏住。', 0x03: '捲線器有問題，請把捲線軸撥回前方。',
    0x20: '針板蓋沒有裝好。', 0x21: '穿線桿沒有回到原位。', 0x60: '上線斷了或脫落，請重新穿線。', 0x61: '底線快用完了，請換底線。', 0x62: '起針時沒有勾到上線，請重新穿線。',
    0x63: '撥線器有問題，請按 Accept 鍵。', 0x70: '繡框不適合這個設計。', 0x71: '沒有裝繡框。', 0x72: '機器需要歸位：取下繡框，按 Accept 鍵，等手臂停下再裝回。',
    0x80: '機器建議保養，仍可繼續使用。', 0x98: '現在不能變更針位。'
  };
  const READY = [0x10, 0x11, 0x22, 0x31];

  /** 一條藍牙連線。指令一次只送一個；每秒詢問狀態，因為太久沒說話機器會自己斷線 */
  class Link {
    constructor(on) { this.on = on; this.q = Promise.resolve(); this.live = this.busy = false; this.total = 0; }
    async open() {
      this.dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [ID(0)] }] });
      this.dev.addEventListener('gattserverdisconnected', () => { if (this.live) { this.live = false; this.on(null); } });
      try {
        const g = await this.wait(this.dev.gatt.connect(), 25000), s = await this.wait(g.getPrimaryService(ID(0)), 12000);
        this.w = await s.getCharacteristic(ID(2)); this.r = await s.getCharacteristic(ID(1));
        for (let k = 0; ; k++) try { await this.state(); break; } catch (e) { if (k > 1 || !this.dev.gatt.connected) throw e; await sleep(800); }
        const d = (await this.ask(C.info)).subarray(2), n = i => (d[i] || 0) | (d[i + 1] || 0) << 8;
        this.max = [n(29) || 1000, n(31) || 1000];
      } catch (e) {
        this.close();
        throw new Error('機器沒有回應，可能還沒配對。請按住機器上的藍牙鍵直到嗶一聲，馬上再按「連接 Skitch」。也請確認 Artspira 和 ZigZag 都已關閉。');
      }
      this.live = true; this.poll();
    }
    close() { this.live = false; if (this.dev) try { this.dev.gatt.disconnect(); } catch (e) { /* 已經斷線 */ } }
    wait(p, ms) { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('機器太久沒有回應。')), ms); })]).finally(() => clearTimeout(t)); }
    run(f) { const p = this.q.then(f); this.q = p.catch(() => {}); return p; }
    ask(c, d, short = false) {
      return this.run(async () => {
        await this.wait(this.w.writeValueWithResponse(frame(c, d)), 12000);
        let r;
        for (const t of [50, 150, 400]) {
          await sleep(t);
          const v = await this.wait(this.r.readValue(), 12000);
          r = new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice();
          if (r.length >= 3 || short) return r;
        }
        throw new Error('機器沒有正確回應。');
      });
    }
    push(c, d) { return this.run(async () => { await this.wait(this.w.writeValueWithResponse(frame(c, d)), 12000); await sleep(10); }); }
    async state() { const r = await this.ask(C.state); return this.st = { code: r[2], err: r.length > 4 ? r[4] : 0xdd }; }
    async poll() {
      let bad = 0;
      while (this.live) {
        if (!this.busy) try {
          const s = await this.state();
          if ([0x30, 0x32, 0x40, 0x41, 0x42].includes(s.code)) { const r = await this.ask(C.progress); s.at = r[2] | r[3] << 8; }
          bad = 0;
          if (this.live && !this.busy) this.on(s);
        } catch (e) { if (++bad > 3 && this.live) { this.close(); this.on(null); } }
        await sleep(1000);
      }
    }
    async need() { const s = await this.state(), t = STATE[s.code] || ['忙碌中', '']; if (!READY.includes(s.code)) throw new Error(`機器現在是「${t[0]}」，還不能這樣做。${t[1]}`); }
    /** 傳送會取代機器裡目前的設計 */
    async send(pen, tick) {
      await this.need(); this.busy = true; this.total = 0;
      try {
        await this.ask(C.erase, [], true);
        if ((await this.ask(C.size, sizeInfo(pen.bytes)))[2] !== 0) throw new Error('機器不接受這個設計的大小，請減少針數後再試。');
        const K = chunks(pen.bytes);
        for (let i = 0; i < K.length; i++) { await this.push(C.data, K[i]); tick((i + 1) / K.length); }
        await sleep(500);
        await this.ask(C.layout, layout(pen.box), true);
        if ((await this.ask(C.uuid, crypto.getRandomValues(new Uint8Array(16))))[2] !== 0) throw new Error('機器沒有接受這個設計，請重新傳送。');
        this.total = pen.records.length;
      } finally { this.busy = false; }
    }
    async trace() { await this.need(); await this.ask(C.settings, [], true); await this.ask(C.trace, [0], true); }
    async start() { await this.need(); await this.ask(C.start, [], true); }
  }
  return { flatten, encode, layout, sizeInfo, chunks, frame, Link, STATE, ERR, READY };
})();
if (typeof module !== 'undefined') module.exports = Skitch;

let skLink = null, skShow = null;
function skitch() {
  if (!plan.cmds.length) return tell('還沒有設計可以傳送。');
  const P = t => mk('p', { textContent: t }), other = button('其他 Brother 機型（Wi-Fi）', '', () => { dlg.close(); wireless(); });
  if (!navigator.bluetooth || /Electron|Claude/.test(navigator.userAgent)) {
    const [l, i] = inp('網址', { type: 'text', readOnly: true, value: location.protocol === 'https:' ? location.origin + location.pathname : 'http://localhost:4178/stitch-studio/' }); i.onfocus = () => i.select();
    return modal('傳送到 Skitch PP1', P('這個瀏覽器不能使用藍牙，請改用電腦版的 Chrome 或 Edge：'), mk('ol', {}, ...['先按「檔案 → 儲存專案」。兩個瀏覽器的資料不會共用。', '在 Chrome 開啟下面的網址，再用「開啟專案」打開剛才存的檔案。', '按「檔案 → 無線傳送」。'].map(t => mk('li', { textContent: t }))), row(l), row(other));
  }
  const pen = Skitch.encode(Skitch.flatten(plan)), w = plan.box.w, h = plan.box.h, state = mk('p', { style: 'font-weight:600' }), hint = mk('p');
  const go = button('連接 Skitch', '', null, 'pri'), send = button('傳送目前的設計', '', null, 'pri'), trace = button('檢查外框', '', null), start = button('準備車縫', '', null);
  const off = button('中斷連線', '', () => { if (skLink) skLink.close(); skLink = null; dlg.say(''); show(); });
  const show = () => {
    const k = skLink, on = !!(k && k.live), c = on ? k.st : null, t = c && (Skitch.STATE[c.code] || ['機器忙碌中', '']);
    go.hidden = on; send.hidden = trace.hidden = start.hidden = off.hidden = !on;
    state.textContent = on ? `Skitch PP1：${t[0]}${c.at && k.total ? `（${c.at} / ${k.total} 針）` : ''}` : '還沒連接';
    hint.textContent = !on ? '第一次連接：先關閉手機上的 Artspira，按住機器上的藍牙鍵直到嗶一聲，馬上按「連接 Skitch」，在清單裡選你的機器。' : c.err === 0xdd || c.err === 0 ? t[1] : Skitch.ERR[c.err] || `機器回報錯誤代碼 0x${c.err.toString(16)}，請看機器上的燈號。`;
    if (on && !k.busy) { const r = Skitch.READY.includes(c.code); send.disabled = !r; trace.disabled = start.disabled = !(r && k.total); }
  };
  const act = (b, f) => { b.onclick = guard(async () => { const t = b.textContent; b.disabled = true; try { await f(); } finally { b.textContent = t; b.disabled = false; show(); } }); };
  act(go, async () => {
    dlg.say('請在跳出的清單選擇 Skitch…');
    const k = new Skitch.Link(s => { if (s === null && skLink === k) { skLink = null; if (dlg && dlg.open) dlg.say('連線中斷了。請確認機器開著，再重新連接。'); } if (skShow) skShow(); });
    try { await k.open(); } catch (e) { if (e.name === 'NotFoundError') throw new Error('沒有選擇機器。清單裡找不到的話，請確認機器已開機、Artspira 已關閉，再按住機器的藍牙鍵直到嗶一聲。'); throw e; }
    skLink = k; dlg.say('已連接。');
  });
  act(send, async () => {
    if (w * 10 > skLink.max[0] || h * 10 > skLink.max[1]) throw new Error(`設計 ${w.toFixed(1)} × ${h.toFixed(1)} mm，超過機器的 ${skLink.max[0] / 10} × ${skLink.max[1] / 10} mm，請先縮小。`);
    if (pen.records.length > 65535) throw new Error('針數太多，機器裝不下。請降低密度或分成兩個設計。');
    trace.disabled = start.disabled = true;
    await skLink.send(pen, p => { send.textContent = `傳送中 ${Math.round(p * 100)}%`; });
    dlg.say('已傳到機器。接著裝好繡框，按「檢查外框」。');
  });
  act(trace, async () => { await skLink.trace(); dlg.say('請按機器上的 Accept 鍵，繡框會沿設計外圍走一圈。'); });
  act(start, async () => { await skLink.start(); dlg.say('機器準備好了。手離開針的附近，再按機器上的 Start/Pause 鍵開始。'); });
  const order = mk('p', {}, '換線順序：', ...plan.colors.flatMap((c, i) => [mk('span', { title: c, style: `display:inline-block;width:14px;height:14px;border:1px solid #888;border-radius:3px;vertical-align:-2px;margin:0 4px 0 ${i ? 10 : 0}px;background:${c}` }), String(i + 1)]));
  modal('傳送到 Skitch PP1（藍牙）', state, hint, row(go, send, trace, start, off), P(`目前設計：${w.toFixed(1)} × ${h.toFixed(1)} mm，${pen.records.length.toLocaleString()} 針（含固定針），${plan.colors.length} 色。傳送會取代機器裡目前的設計。`), order, P('暫停只能按機器上的按鍵。這是非官方的傳送方式，第一次請用不要的布試繡。'), row(other));
  skShow = show; show();
}
