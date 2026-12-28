#!/usr/bin/env python3
"""針跡工坊的無線傳送小幫手：把 PES 經由家裡的 Wi-Fi 傳到 Brother 刺繡機。

只在這台電腦上執行（127.0.0.1），只接受針跡工坊網頁的要求，只連到家用網路內的位址。
瀏覽器不能直接連機器（機器使用自簽憑證），所以需要這支程式轉送。
協定參考 https://github.com/evozago/brother-embroidery-connect 的 PROTOCOL.md（MIT，於 Innov-is BP1530L 測得）。
非 Brother 官方程式。只需要 Python 3.8 以上，沒有其他相依套件。
"""
import concurrent.futures, functools, http.client, http.server, ipaddress, json, os, re, socket, ssl, subprocess, sys, threading, urllib.parse, uuid, webbrowser

API_PORT, APP_PORT = 4179, 4178
ORIGINS = {f'http://{h}:{APP_PORT}' for h in ('localhost', '127.0.0.1')}
HOSTS = {f'{h}:{API_PORT}' for h in ('localhost', '127.0.0.1')}
AGENT, CGI, LIMIT = 'Design Database Transfer', '/sewing/sewing.cgi', 8 * 1024 * 1024
MACHINE_PORT = 443


class Bad(Exception):
    """可以直接顯示給使用者看的錯誤。"""


def lan(ip):
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        raise Bad('IP 位址格式不對，應該像 192.168.1.120。')
    if a.version != 4 or not a.is_private or a.is_loopback or a.is_link_local or a.is_unspecified or a.is_multicast:
        raise Bad('只能傳到家用網路內的機器（例如 192.168.x.x）。')
    return str(a)


def call(ip, method, path, body=None, headers=None, timeout=20):
    ctx = ssl.create_default_context()
    ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE  # 機器只有自簽憑證
    c = http.client.HTTPSConnection(ip, MACHINE_PORT, timeout=timeout, context=ctx)
    try:
        c.request(method, path, body=body, headers={'User-Agent': AGENT, 'Accept-Language': '1046', 'Cache-Control': 'no-cache', **(headers or {})})
        r = c.getresponse()
        return r.status, r.read(LIMIT)
    finally:
        c.close()


def info(ip, timeout=20):
    code, raw = call(ip, 'GET', '/info', timeout=timeout)
    try:
        d = json.loads(raw.decode('utf-8', 'replace'))
    except ValueError:
        d = None
    if code != 200 or not isinstance(d, dict) or not isinstance(d.get('apis'), dict) or 'features' not in d:
        raise Bad('這個位址有回應，但不是 Brother 刺繡機。')
    f = d['features'] if isinstance(d['features'], dict) else {}
    num = lambda v: v if isinstance(v, (int, float)) and v > 0 else 0
    p = d['apis'].get('pedxml')
    return {'ip': ip, 'name': str(d.get('name') or 'Brother')[:40], 'version': str(d.get('version') or '')[:20], 'w': num(f.get('embwidth')) / 10, 'h': num(f.get('embheight')) / 10,
            'max': num(f.get('postsize')), 'ok': bool(isinstance(p, dict) and p.get('version'))}


def status(ip):
    code, raw = call(ip, 'POST', CGI, b'req_sessionid=0&req_appid=23&req_appver=1.2.0&req_appstate=2', {'Content-Type': 'application/x-www-form-urlencoded'})
    x = raw.decode('utf-8', 'replace')
    get = lambda t: (re.search(rf'<{t}>\s*(.*?)\s*</{t}>', x, re.S) or [None, ''])[1]
    if code != 200 or get('error_code') != '0':
        raise Bad(f'機器目前不能接收（HTTP {code}，代碼 {get("error_code")[:8] or "無"}）。請確認機器停在一般畫面，沒有正在車縫。')
    return {'free': int(get('upload_freesize') or 0) if get('upload_freesize').isdigit() else None, 'files': re.findall(r'<file_name>\s*(.*?)\s*</file_name>', x)[:200]}


def send(ip, data):
    if data[:4] != b'#PES':
        raise Bad('只能傳送 PES 檔。')
    m, before = info(ip), status(ip)
    if not m['ok']:
        raise Bad('這台機器沒有開放無線接收設計檔。')
    if m['max'] and len(data) > m['max']:
        raise Bad('檔案太大，超過機器一次能接收的大小。')
    if before['free'] is not None and len(data) > before['free']:
        raise Bad('機器的記憶體不夠，請先在機器上刪除一些設計。')
    b = '-' * 27 + uuid.uuid4().hex[:12]
    part = lambda name, fn, kind, body: f'--{b}\r\nContent-Disposition:form-data;name="{name}";filename="{fn}"\r\nContent-Type:{kind}\r\n\r\n'.encode() + body + b'\r\n'
    body = part('req_parameter', 'req_parameter', 'application/x-www-form-urlencoded', b'req_sessionid=0&req_appid=23&req_appver=100&req_appstate=3') + part('myfile', 'design.pes', 'application/octet-stream', data) + f'--{b}--\r\n'.encode()
    code, _ = call(ip, 'POST', CGI, body, {'Content-Type': f'multipart/form-data;boundary={b}'}, 60)  # 不自動重試，避免重複傳送
    if code not in (200, 204):
        raise Bad(f'機器沒有接受檔案（HTTP {code}）。')
    try:
        new = [n for n in status(ip)['files'] if n not in before['files']]
    except (OSError, http.client.HTTPException, Bad):
        new = []
    return {'sent': len(data), 'files': new, 'name': m['name']}


def subnet():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('192.0.2.1', 9))  # 不會送出資料，只用來得知本機位址
        me = s.getsockname()[0]
    except OSError:
        raise Bad('電腦目前沒有連上網路。')
    finally:
        s.close()
    lan(me)
    return me, [str(h) for h in ipaddress.ip_network(me + '/24', strict=False).hosts() if str(h) != me]


def find():
    """詢問同一網段裡每個位址的 /info，只有刺繡機會正確回答。"""
    def one(ip):
        try:
            with socket.create_connection((ip, MACHINE_PORT), 1.2):
                pass
            return info(ip, 6)
        except (OSError, http.client.HTTPException, Bad):
            return None
    hosts = subnet()[1]
    with concurrent.futures.ThreadPoolExecutor(48) as ex:
        return [m for m in ex.map(one, hosts) if m]


class Api(http.server.BaseHTTPRequestHandler):
    def reply(self, code, d):
        raw = json.dumps(d, ensure_ascii=False).encode()
        self.send_response(code)
        o = self.headers.get('Origin')
        if o in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', o)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def allowed(self):  # 擋掉其他網站借用這支程式
        return self.headers.get('Origin') in ORIGINS and self.headers.get('Host') in HOSTS

    def do_OPTIONS(self):
        self.reply(200 if self.allowed() else 403, {})

    def do_POST(self):
        if not self.allowed():
            return self.reply(403, {'error': '不允許的來源'})
        u = urllib.parse.urlsplit(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        try:
            n = int(self.headers.get('Content-Length') or 0)
            if not 0 <= n <= LIMIT:
                raise Bad('檔案太大。')
            data = self.rfile.read(n)
            if u.path == '/hello':
                d = {'hello': 1}
            elif u.path == '/find':
                d = {'machines': find()}
            elif u.path == '/check':
                ip = lan(q.get('ip', '').strip())
                d = {**info(ip), **status(ip)}
            elif u.path == '/send':
                d = send(lan(q.get('ip', '').strip()), data)
            else:
                return self.reply(404, {'error': '沒有這個功能'})
            self.reply(200, d)
        except Bad as e:
            self.reply(400, {'error': str(e)})
        except (OSError, http.client.HTTPException, ValueError):
            self.reply(502, {'error': '連不上這個位址。請確認機器已開機、無線網路已開啟，而且和電腦連到同一個 Wi-Fi。'})

    def log_message(self, *a):
        pass


class App(http.server.SimpleHTTPRequestHandler):
    """只提供 stitch-studio 資料夾，網址和平常相同，設計與圖庫才會是同一份。"""
    def translate_path(self, path):
        p = urllib.parse.urlsplit(path).path
        return super().translate_path(p[len('/stitch-studio'):] or '/') if p.startswith('/stitch-studio/') else os.path.join(self.directory, '不存在')

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')  # 更新後重新整理就是新版
        super().end_headers()

    def log_message(self, *a):
        pass


def busy(port):
    for h in ('127.0.0.1', '::1'):
        try:
            with socket.create_connection((h, port), .5):
                return True
        except OSError:
            pass
    return False


def show(page):
    """藍牙傳送要用 Chrome，有安裝就優先用它開。"""
    if '--quiet' in sys.argv:
        return
    if sys.platform != 'darwin' or subprocess.run(['open', '-a', 'Google Chrome', page], stderr=subprocess.DEVNULL).returncode:
        webbrowser.open(page)


if __name__ == '__main__':
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    page = f'http://localhost:{APP_PORT}/stitch-studio/'
    try:
        api = http.server.ThreadingHTTPServer(('127.0.0.1', API_PORT), Api)
    except OSError:
        show(page)
        sys.exit(0)  # 已經在執行，開啟網頁即可
    if not busy(APP_PORT):
        web = http.server.ThreadingHTTPServer(('127.0.0.1', APP_PORT), functools.partial(App, directory=root))
        threading.Thread(target=web.serve_forever, daemon=True).start()
    print(f'針跡工坊已啟動：{page}\n使用時請讓這個視窗開著；用完後關閉視窗即可停止。', flush=True)
    show(page)
    try:
        api.serve_forever()
    except KeyboardInterrupt:
        pass
