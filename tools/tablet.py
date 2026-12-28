#!/usr/bin/env python3
"""平板連線：讓同一個 Wi-Fi 裡的平板打開針跡工坊，並把畫好的專案存回這台電腦。

只在這個視窗開著時有效。只提供針跡工坊的程式檔，只接受家用網路內的裝置；
存檔只會寫進「平板作品」資料夾，不會蓋掉舊檔。只需要 Python 3.8 以上。
"""
import base64, functools, http.server, ipaddress, json, os, re, socket, subprocess, sys, tempfile, threading, urllib.parse

PORT, LIMIT = 4180, 30 * 1024 * 1024
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, '平板作品')
LOCK = threading.Lock()


def home(ip):
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return False
    a = getattr(a, 'ipv4_mapped', None) or a
    return a.is_loopback or a.is_private


def store(name, raw, out=None):
    out = out or OUT
    d = json.loads(raw.decode('utf-8'))
    if not isinstance(d, dict) or not isinstance(d.get('objs'), list):
        raise ValueError('不是針跡工坊的專案檔')
    base = re.sub(r'[\\/:*?"<>|\x00-\x1f]', '_', name).strip(' .')[:60] or 'design'
    with LOCK:
        os.makedirs(out, exist_ok=True)
        n = 1
        while True:
            f = f'{base}{"" if n == 1 else f"-{n}"}.stitch.json'
            try:
                with open(os.path.join(out, f), 'xb') as h:
                    h.write(raw)
                return f
            except FileExistsError:
                n += 1


class App(http.server.SimpleHTTPRequestHandler):
    timeout = 30

    def good(self):
        """擋掉外部網路，以及別的網站借用網址（DNS rebinding）。"""
        h = (self.headers.get('Host') or '').rsplit(':', 1)[0].lower()
        try:
            ok = home(h)
        except ValueError:
            ok = False
        return home(self.client_address[0]) and (ok or h == 'localhost' or h.endswith('.local'))

    def reply(self, code, d):
        raw = json.dumps(d, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        p = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        if not self.good():
            return self.send_error(403)
        if p == '/tablet':
            return self.reply(200, {'tablet': 1})
        if p != '/' and not re.fullmatch(r'/[a-z0-9-]+\.(js|css|html|png|webmanifest)', p):  # 只有程式檔，其他資料夾都看不到
            return self.send_error(404)
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)

    def do_POST(self):
        u = urllib.parse.urlsplit(self.path)
        if not self.good() or self.headers.get('Origin') != 'http://' + (self.headers.get('Host') or ''):
            return self.reply(403, {'error': '不允許的來源'})
        if u.path != '/save':
            return self.reply(404, {'error': '沒有這個功能'})
        try:
            n = int(self.headers.get('Content-Length') or 0)
            if not 0 < n <= LIMIT:
                raise ValueError('檔案太大')
            f = store(dict(urllib.parse.parse_qsl(u.query)).get('name', ''), self.rfile.read(n))
        except (ValueError, UnicodeDecodeError) as e:
            return self.reply(400, {'error': str(e)})
        except OSError:
            return self.reply(500, {'error': '電腦無法寫入檔案'})
        print(f'已收到平板傳來的設計：平板作品/{f}', flush=True)
        self.reply(200, {'file': f})

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *a):
        pass


def address():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('192.0.2.1', 9))  # 不會送出資料，只用來得知本機位址
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def qr(url, png):
    """用 macOS 內建功能畫 QR 碼；畫不出來時回傳 False，改看文字網址。"""
    js = """ObjC.import('CoreImage'); ObjC.import('AppKit');
function run(a) { const f = $.CIFilter.filterWithName('CIQRCodeGenerator'); f.setDefaults;
f.setValueForKey($(a[0]).dataUsingEncoding($.NSUTF8StringEncoding), 'inputMessage'); f.setValueForKey($('M'), 'inputCorrectionLevel');
const i = f.outputImage.imageByApplyingTransform($.CGAffineTransformMakeScale(12, 12));
return $.NSBitmapImageRep.alloc.initWithCIImage(i).representationUsingTypeProperties(4, $()).writeToFileAtomically(a[1], true); }"""
    try:
        subprocess.run(['osascript', '-l', 'JavaScript', '-e', js, url, png], capture_output=True, timeout=20)
        return os.path.getsize(png) > 100
    except (OSError, subprocess.SubprocessError):
        return False


def poster(url, folder):
    """在電腦上顯示的說明頁：大大的 QR 碼與步驟。"""
    png, page = os.path.join(folder, 'qr.png'), os.path.join(folder, '平板連線.html')
    if not qr(url, png):
        return None
    with open(png, 'rb') as h:
        img = base64.b64encode(h.read()).decode()
    with open(page, 'w', encoding='utf-8') as h:
        h.write(f'''<!DOCTYPE html><html lang="zh-Hant"><meta charset="utf-8"><title>用平板打開針跡工坊</title>
<style>body{{font:20px/1.8 "PingFang TC",sans-serif;color:#1c2b33;background:#f3f6f7;display:flex;flex-wrap:wrap;gap:48px;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:24px;box-sizing:border-box}}img{{width:min(420px,80vw);image-rendering:pixelated;background:#fff;padding:16px;border-radius:12px}}h1{{font-size:30px;margin:0}}ol{{padding-left:1.3em;max-width:26em}}code{{font-size:22px}}</style>
<img alt="針跡工坊的 QR 碼" src="data:image/png;base64,{img}"><div><h1>用平板打開針跡工坊</h1><ol><li>平板連到和這台電腦同一個 Wi-Fi</li><li>打開平板的「相機」，對準這個 QR 碼</li><li>點畫面上跳出來的網址</li><li>畫好後按「傳回電腦」</li></ol><p>掃不到時，在平板的 Safari 輸入：<br><code>{url}</code></p><p>使用時請不要關掉黑色（或白色）的文字視窗。</p></div></html>''')
    return page


if __name__ == '__main__':
    only = '--local' in sys.argv  # 測試用：只開給這台電腦
    try:
        web = http.server.ThreadingHTTPServer(('127.0.0.1' if only else '0.0.0.0', PORT), functools.partial(App, directory=ROOT))
    except OSError:
        sys.exit('平板連線已經在另一個視窗執行了。')
    ip = '127.0.0.1' if only else address()
    if not ip:
        sys.exit('電腦目前沒有連上 Wi-Fi，請連上後再試一次。')
    try:
        name = subprocess.run(['scutil', '--get', 'LocalHostName'], capture_output=True, text=True).stdout.strip()
    except OSError:
        name = ''
    print(f'\n平板連線已啟動。\n\n1. 平板和這台電腦連到同一個 Wi-Fi\n2. 用平板的相機掃電腦畫面上的 QR 碼，或在平板的瀏覽器輸入：\n\n      http://{ip}:{PORT}\n' + (f'\n   連不上時改試：http://{name}.local:{PORT}\n' if name else '') + '\n3. 畫好後按「傳回電腦」，檔案會出現在「平板作品」資料夾\n\n使用時請讓這個視窗開著，用完關掉就會停止連線。\n', flush=True)
    page = poster(f'http://{ip}:{PORT}', tempfile.mkdtemp())
    if page and '--quiet' not in sys.argv:
        subprocess.run(['open', page])
    try:
        web.serve_forever()
    except KeyboardInterrupt:
        pass
