'use strict';
/* 無線傳送：透過本機小幫手（tools/wireless.py）經 Wi-Fi 傳到 Brother 刺繡機 */
const AIR = 'http://127.0.0.1:4179';
async function air(path, body, ms = 90000) {
  let r; try { r = await fetch(AIR + path, { method: 'POST', body, headers: body ? { 'Content-Type': 'application/octet-stream' } : {}, signal: AbortSignal.timeout(ms) }); } catch (e) { const x = new Error(e.name === 'TimeoutError' ? '等太久沒有回應，請確認機器和 Wi-Fi。' : '小幫手沒有在執行，請先啟動。'); x.off = e.name !== 'TimeoutError'; throw x; }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '傳送失敗。'); return d;
}
/** 設計放不進機器的刺繡範圍時回傳說明；允許轉 90 度才放得下的情況另外提醒 */
function airFit(m) { const w = plan.box.w, h = plan.box.h; if (!m.w || !m.h || w <= m.w && h <= m.h) return ''; const t = `設計 ${w.toFixed(0)} × ${h.toFixed(0)} mm，機器範圍 ${m.w} × ${m.h} mm。`; return w <= m.h && h <= m.w ? t + '要先把設計轉 90 度才放得下。' : t + '請先縮小，或用「大圖分框」。'; }
async function wireless() {
  if (!plan.cmds.length) return tell('還沒有設計可以傳送。');
  const [l, ip] = inp('機器的 IP 位址', { type: 'text', inputMode: 'decimal', placeholder: '例如 192.168.1.120', value: LS('airIp') || '' }), list = mk('div'), work = (b, f) => { b.onclick = guard(async () => { const t = b.textContent; b.disabled = true; b.textContent = '請稍候…'; try { await f(); } catch (e) { if (e.off) setup(); throw e; } finally { b.disabled = false; b.textContent = t; } }); return b; };
  const need = () => { const v = ip.value.trim(); if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) throw new Error('請先輸入機器的 IP 位址，或按「尋找機器」。'); putLS('airIp', v); return v; }, about = m => `${m.name}${m.version ? `，版本 ${m.version}` : ''}${m.w ? `，刺繡範圍 ${m.w} × ${m.h} mm` : ''}`;
  const seek = work(button('尋找機器', ''), async () => { dlg.say('正在同一個 Wi-Fi 裡尋找，約需 10 秒…'); const { machines: M } = await air('/find'); list.replaceChildren(...M.map(m => button(`${m.name}（${m.ip}）`, '', () => { ip.value = m.ip; putLS('airIp', m.ip); dlg.say(`已選擇 ${about(m)}。`); }))); if (M.length === 1) ip.value = M[0].ip; dlg.say(M.length ? `找到 ${M.length} 台。${M.length === 1 ? about(M[0]) : '請點選要用的機器'}。` : '沒有找到。請確認機器已開機、無線網路已開啟，並和這台電腦連到同一個 Wi-Fi；也可以在機器的無線網路設定頁查 IP 位址後自己輸入。'); });
  const test = work(button('測試連線', ''), async () => { const m = await air('/check?ip=' + need()); dlg.say(`連線正常：${about(m)}。${m.ok ? `機器裡有 ${m.files.length} 個設計。` : '但這台機器沒有開放無線接收設計檔。'}${airFit(m)}`); });
  const go = work(button('傳送目前的設計', '', null, 'pri'), async () => { const v = need(), m = await air('/check?ip=' + v), bad = airFit(m); if (bad) throw new Error(bad); dlg.say('正在傳送，請不要關閉機器…'); const r = await air('/send?ip=' + v, S.toPES(plan, $('name').value)); dlg.say(`已傳到 ${r.name}。${r.files.length ? `機器裡的檔名是 ${r.files.join('、')}（機器會自己編號）。` : ''}請到機器的無線接收畫面開啟，先試繡再正式車縫。`); });
  const main = mk('div', {}, row(l, seek, test), list, row(go), mk('p', { textContent: `會傳送 PES 檔：${plan.box.w.toFixed(1)} × ${plan.box.h.toFixed(1)} mm，${plan.cmds.filter(c => c.c === S.STITCH).length.toLocaleString()} 針。` }), mk('p', { textContent: '只適用有 Wi-Fi（無線 LAN）功能的 Brother 刺繡機。這是非官方的傳送方式，不同機型可能不接受；不行時請用「存到隨身碟」。' }));
  const box = mk('div'), retry = work(button('我已啟動，再試一次', '', null, 'pri'), async () => { await air('/hello', null, 2500); dlg.say(''); box.replaceChildren(main); });
  const setup = () => box.replaceChildren(mk('p', { textContent: '每次開機後要先啟動傳送小幫手，因為瀏覽器不能直接連到刺繡機：' }), mk('ol', {}, mk('li', { textContent: '打開 stitch-studio 資料夾。' }), mk('li', { textContent: '點兩下「啟動針跡工坊.command」，讓跳出的視窗保持開著。' }), mk('li', { textContent: '回到這裡按下面的按鈕。如果瀏覽器詢問是否允許存取本機或區域網路，請按允許。' })), row(retry));
  modal('無線傳送到刺繡機', box); try { await air('/hello', null, 2500); box.replaceChildren(main); } catch (e) { setup(); }
}
