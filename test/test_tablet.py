"""平板連線的檢查。執行：python3 -B test/test_tablet.py"""
import functools, http.client, http.server, json, os, sys, tempfile, threading
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import tablet
tmp = tempfile.mkdtemp(); tablet.OUT = os.path.join(tmp, 'out')
web = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(tablet.App, directory=tablet.ROOT)); port = web.server_port
threading.Thread(target=web.serve_forever, daemon=True).start()
def ask(m, p, body=None, **h):
    c = http.client.HTTPConnection('127.0.0.1', port, timeout=5); c.request(m, p, body, h); r = c.getresponse(); return r.status, r.read()
O = f'http://127.0.0.1:{port}'; good = json.dumps({'objs': []}).encode()
for p in ('/', '/app.js', '/tablet.css', '/tablet'): assert ask('GET', p)[0] == 200, p
for p in ('/tools/tablet.py', '/sample/', '/NOTICE.md', '/../README.md', '/%2e%2e/x.js', '/test/test.js', '//etc/passwd'): assert ask('GET', p)[0] == 404, p
assert ask('GET', '/', Host='evil.example')[0] == 403
assert ask('POST', '/save?name=a', good)[0] == 403 and ask('POST', '/save?name=a', good, Origin='http://evil.example')[0] == 403
assert json.loads(ask('POST', '/save?name=a', good, Origin=O)[1])['file'] == 'a.stitch.json'
assert json.loads(ask('POST', '/save?name=a', good, Origin=O)[1])['file'] == 'a-2.stitch.json'
f = json.loads(ask('POST', '/save?name=..%2F..%2Fx', good, Origin=O)[1])['file']; assert '/' not in f and f in os.listdir(tablet.OUT)
assert ask('POST', '/save?name=b', b'[]', Origin=O)[0] == 400 and ask('POST', '/save?name=b', b'{', Origin=O)[0] == 400
assert tablet.home('192.168.1.5') and tablet.home('::ffff:10.0.0.2') and not tablet.home('8.8.8.8') and len(os.listdir(tablet.OUT)) == 3
print('ok 平板連線')
