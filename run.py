import argparse
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit

from engine import workbench
from intake import analyze
from topic_search import find_topic
from zhihu_search import search


ROOT = Path(__file__).resolve().parent
ASSETS = {"/": ("index.html", "text/html"), "/index.html": ("index.html", "text/html"),
          "/local_index.js": ("local_index.js", "text/javascript"),
          "/claim_alignment.js": ("claim_alignment.js", "text/javascript"),
          "/paste_import.js": ("paste_import.js", "text/javascript"),
          "/assets/google-sans.woff2": ("assets/google-sans.woff2", "font/woff2"),
          "/assets/noto-sans-sc.woff2": ("assets/noto-sans-sc.woff2", "font/woff2"),
          "/styles.css": ("styles.css", "text/css"), "/app.js": ("app.js", "text/javascript")}


class Handler(BaseHTTPRequestHandler):
    def send(self, status, content_type, payload):
        self.send_response(status)
        self.send_header("Content-Type", content_type if content_type.startswith("font/") else content_type + "; charset=utf-8")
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
        request_url = urlsplit(self.path)
        path = request_url.path
        if path == "/api/workbench":
            self.json(200, workbench())
        elif path == "/api/search/status":
            self.json(200, {"enabled": bool(os.environ.get("ZHIHU_ACCESS_SECRET"))})
        elif path == "/api/topic":
            query = parse_qs(request_url.query).get("q", [""])[0].strip()
            if not 2 <= len(query) <= 120:
                self.json(400, {"error": "话题长度需为 2 至 120 字。"})
                return
            secret = os.environ.get("ZHIHU_ACCESS_SECRET")
            provider = "知乎官方搜索" if secret else "中文维基百科"
            try:
                result = find_topic(query, secret)
                if result["case"] and secret:
                    result["case"]["candidateModel"] = "v2"
                self.json(200, result)
            except HTTPError as exc:
                message = (f"{provider}已限制当前请求频率（HTTP 429），请稍后再试。"
                           if exc.code == 429 else f"{provider}返回 HTTP {exc.code}。")
                self.json(502, {"error": message})
            except (URLError, TimeoutError):
                self.json(502, {"error": f"暂时无法连接{provider}。"})
            except (ValueError, TypeError, KeyError) as exc:
                self.json(502, {"error": f"{provider}返回的数据无法处理：{exc}"})
        elif path == "/api/search":
            secret = os.environ.get("ZHIHU_ACCESS_SECRET")
            if not secret:
                self.json(503, {"error": "本机未配置知乎访问密钥，请使用已整理案例或手动导入。"})
                return
            query = parse_qs(request_url.query).get("q", [""])[0].strip()
            if not 2 <= len(query) <= 120:
                self.json(400, {"error": "搜索词长度需为 2 至 120 字。"})
                return
            try:
                rows = search(query, secret)
                self.json(200, {"documents": rows})
            except HTTPError as exc:
                self.json(502, {"error": f"知乎搜索返回 HTTP {exc.code}。"})
            except (URLError, TimeoutError, KeyError, ValueError):
                self.json(502, {"error": "知乎搜索暂不可用或返回的格式不完整。"})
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
    parser.add_argument("--port", type=int, default=8767)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        print(f"知乎案例溯源: http://{args.host}:{server.server_port}", flush=True)
        server.serve_forever()
