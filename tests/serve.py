# 試験のページを http で開く。file:// だと、開き直した時に localStorage が時々消える(24回中5回。http は48回中0回。2026-12-31)
import functools, http.server, os, threading
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def url(root):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(root, 'dist')))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{s.server_address[1]}/app.html'
