"""헤드리스 크롬으로 tests/run.html 을 실행하고 결과를 출력한다. 사용법: python tests/run.py"""
import http.server, threading, subprocess, tempfile, shutil, sys, os, functools

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
result = {}
done = threading.Event()

class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0))
        result['text'] = self.rfile.read(n).decode('utf-8')
        self.send_response(204); self.end_headers(); done.set()
    def log_message(self, *a): pass

def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=ROOT))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    prof = tempfile.mkdtemp()
    p = subprocess.Popen([CHROME, '--headless=new', '--disable-gpu', '--no-first-run',
                          f'--user-data-dir={prof}', f'http://127.0.0.1:{port}/tests/run.html?report=1'],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = done.wait(60)
    p.kill(); p.wait(); srv.shutdown()
    shutil.rmtree(prof, ignore_errors=True)
    text = result.get('text', 'NO RESULT (timeout)')
    sys.stdout.reconfigure(encoding='utf-8')
    print(text)
    sys.exit(0 if ok and text.startswith('ALL PASS') else 1)

main()
