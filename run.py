import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from engine import workbench
from intake import analyze


ROOT = Path(__file__).resolve().parent
ASSETS = {"/": ("index.html", "text/html"), "/index.html": ("index.html", "text/html"),
          "/styles.css": ("styles.css", "text/css"), "/app.js": ("app.js", "text/javascript")}


class Handler(BaseHTTPRequestHandler):
    def send(self, status, content_type, payload):
        self.send_response(status)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                         "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(payload)

    def json(self, status, payload):
        self.send(status, "application/json", json.dumps(payload, ensure_ascii=False).encode())

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/workbench":
            self.json(200, workbench())
        elif path in ASSETS:
            filename, typ = ASSETS[path]
            self.send(200, typ, (ROOT / filename).read_bytes())
        else:
            self.json(404, {"error": "页面不存在"})

    def do_POST(self):
        if self.path != "/api/analyze":
            self.json(404, {"error": "接口不存在"})
            return
        if self.headers.get_content_type() != "application/json":
            self.json(415, {"error": "仅接受 JSON"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 1 <= length <= 300_000:
                self.json(413, {"error": "导入内容过长或为空"})
                return
            payload = json.loads(self.rfile.read(length))
            self.json(200, analyze(payload))
        except (ValueError, UnicodeError) as exc:
            self.json(400, {"error": str(exc)})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="知乎案例溯源本地预览")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        print(f"知乎案例溯源: http://{args.host}:{server.server_port}", flush=True)
        server.serve_forever()
