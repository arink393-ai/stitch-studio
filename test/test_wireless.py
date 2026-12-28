"""無線傳送小幫手的單元測試：把網路呼叫換成假的，不連線、不開伺服器。執行：python3 -B test/test_wireless.py"""
import importlib.util, json, os
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('wireless', os.path.join(here, '..', 'tools', 'wireless.py'))
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
INFO = {'model': 56, 'version': '1.73', 'name': 'BROTHERBP1530L', 'apis': {'pedxml': {'version': 1}}, 'features': {'embwidth': 1600, 'embheight': 2600, 'postsize': 3000000}}
files, sent, reply = ['32769.PES'], [], {'code': 204, 'err': 0, 'free': 4133845}


def fake(ip, method, path, body=None, headers=None, timeout=20):
    if (method, path) == ('GET', '/info'):
        return 200, json.dumps(INFO).encode()
    assert (method, path) == ('POST', '/sewing/sewing.cgi')
    if b'req_appstate=2' in body:
        assert body == b'req_sessionid=0&req_appid=23&req_appver=1.2.0&req_appstate=2'
        return 200, f'<respose_info><respose_status><error_code>{reply["err"]}</error_code></respose_status><data_path><upload_freesize>{reply["free"]}</upload_freesize></data_path><files>{"".join(f"<file_name>{n}</file_name>" for n in files)}</files></respose_info>'.encode()
    sent.append((headers['Content-Type'], body))
    if reply['code'] == 204:
        files.append('32770.PES')
    return reply['code'], b''


w.call = fake


def bad(f, *a):
    try:
        f(*a)
    except w.Bad as e:
        return str(e)
    raise AssertionError('應該要拒絕')


pes = open(os.path.join(here, '..', 'sample', 'SAMPLE50.pes'), 'rb').read()
r = w.send('192.168.1.50', pes)
assert r['files'] == ['32770.PES'] and r['sent'] == len(pes)
kind, body = sent[0]
b = kind.split('boundary=')[1].encode()
want = (b'--' + b + b'\r\nContent-Disposition:form-data;name="req_parameter";filename="req_parameter"\r\nContent-Type:application/x-www-form-urlencoded\r\n\r\nreq_sessionid=0&req_appid=23&req_appver=100&req_appstate=3\r\n--' + b
        + b'\r\nContent-Disposition:form-data;name="myfile";filename="design.pes"\r\nContent-Type:application/octet-stream\r\n\r\n' + pes + b'\r\n--' + b + b'--\r\n')
assert kind.startswith('multipart/form-data;boundary=---------------------------') and body == want
bad(w.send, '192.168.1.50', b'not a pes'); reply['free'] = 10; bad(w.send, '192.168.1.50', pes); reply['free'] = 4133845
reply['err'] = 5; bad(w.send, '192.168.1.50', pes); reply['err'] = 0; n = len(sent); reply['code'] = 500; bad(w.send, '192.168.1.50', pes); assert len(sent) == n + 1  # 失敗也不重送
INFO['apis'] = {}; bad(w.send, '192.168.1.50', pes)
for ip in ('8.8.8.8', '127.0.0.1', '169.254.1.1', '0.0.0.0', 'abc', '::1', '192.168.1.5/x'):
    bad(w.lan, ip)
assert w.lan('192.168.1.120') and w.lan('10.0.0.4') and len(w.ORIGINS) == 2
print('無線傳送：全部通過')
