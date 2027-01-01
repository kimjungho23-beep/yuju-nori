"""python tools/check_install.py · 처음 저장하거나 중간에 끊긴 뒤 다시 저장해요.
Chrome + Playwright. 실제 서비스워커를 로컬의 /yuju-nori/ 아래에서 실행해요.
"""
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
import time
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PREFIX = '/yuju-nori/'
MANIFEST = json.loads((ROOT / 'world/files.js').read_text('utf8').split('self.YJ_FILES=')[1].strip(';\n '))
FILES = MANIFEST['f']
PATHS = list(FILES)
BATCH = {name: [PATHS[i] for i, _ in parts] for name, _, parts in MANIFEST['b']}
ALLOWED = {'sw.js', 'world/files.js'} | set(BATCH) | set(PATHS)


class Site(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True

    def log_message(self, *args):
        pass

    def do_GET(self):
        url = urlsplit(self.path)
        name = url.path.removeprefix(PREFIX)
        if url.path == PREFIX:
            data, mime = b'<!doctype html><link rel="icon" href="data:,">', 'text/html'
        elif url.path.startswith(PREFIX) and name in ALLOWED:
            data = (ROOT / name).read_bytes()
            mime = 'text/javascript' if name.endswith('.js') else 'application/octet-stream'
            if url.query.startswith('h='):
                self.server.requests.append(name)
            if name == self.server.bad:
                # 마지막 묶음이 늦게 오고 길이가 같아도 내용이 다르면 원본으로 복구해야 해요.
                time.sleep(1)
                data = bytes([data[0] ^ 1]) + data[1:]
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def run(browser, site, case):
    site.requests = []
    site.bad = next(reversed(BATCH)) if case == 'corrupt' else None
    url = f'http://127.0.0.1:{site.server_port}{PREFIX}'
    ctx = browser.new_context(service_workers='allow')
    try:
        p = ctx.new_page()
        p.goto(url)
        cached = set()
        if case == 'resume':
            # 그림은 설치 저장소에, 음성은 예전 음성 저장소에 한 개씩 미리 두어요.
            for group, store in [('art', 'yuju-files-1'), ('voice', 'yuju-voice-g5')]:
                part = next(paths[0] for name, paths in BATCH.items() if name.startswith('offline/'+group))
                cached.add(part)
                key = part + ('?h=' + FILES[part] if group == 'art' else '')
                p.evaluate("""async ([store,key,name]) => {
                    const c = await caches.open(store);
                    await c.put(key, await fetch(name));
                }""", [store, key, part])
        expected = set(PATHS) - cached
        for name, parts in BATCH.items():
            if not cached.intersection(parts):
                expected.add(name)
                if name != site.bad:
                    expected.difference_update(parts)

        p.evaluate("async()=>{await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})}")
        p.wait_for_function('!!navigator.serviceWorker.controller', timeout=60000)
        counts = Counter(site.requests)
        assert counts == Counter(expected), (counts - Counter(expected), Counter(expected) - counts)
        keys = p.evaluate("""async()=> (await (await caches.open('yuju-files-1')).keys())
            .map(r=>r.url.slice(location.href.length)).filter(k=>!k.startsWith('world/-'))""")
        assert set(keys) == {f'{name}?h={h}' for name, h in FILES.items()}, len(keys)
        ctx.set_offline(True)
        for group, mime in [('voice', 'audio/mpeg'), ('fx', 'audio/mpeg'), ('art', 'image/webp')]:
            part = next(paths[-1] for name, paths in reversed(BATCH.items()) if name.startswith('offline/'+group))
            status, content_type, data = p.evaluate("""async path=>{
                const r=await fetch(path,{headers:{Range:'bytes=3-34'}});
                return [r.status,r.headers.get('Content-Type'),[...new Uint8Array(await r.arrayBuffer())]];
            }""", part)
            assert (status, content_type, bytes(data)) == (206, mime, (ROOT/part).read_bytes()[3:35]), part
        print('PASS', case, 'requests', len(site.requests), 'packs', len(expected & BATCH.keys()),
              'saved', len(keys), 'offline 206 OK', flush=True)
    finally:
        ctx.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Site) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        chrome = pw.chromium.launch(channel='chrome', headless=True)
        try:
            for test in ('fresh', 'resume', 'corrupt'):
                run(chrome, server, test)
        finally:
            chrome.close()
            server.shutdown()
