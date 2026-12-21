# -*- coding: utf-8 -*-
"""
本地开发代理（仅用于本地测试，不部署到线上）。

用法:
    python dev-proxy.py [端口]        # 默认 8777

访问:
    http://127.0.0.1:8777/store/

说明:
    - 静态文件从本代码库根目录提供（与线上结构一致）。
    - /api/* 和 /image/* 请求转发到 https://multiware.cn（当前有真实数据的服务器）。
    - 前端代码保持相对路径，线上同源、本地走代理，两种环境行为一致。
    - 浏览器看到的都是 127.0.0.1 同源请求，因此不存在跨域(CORS)问题。
"""
import http.server
import urllib.request
import urllib.error
import os
import sys

UPSTREAM = "https://multiware.cn"
ROOT = os.path.dirname(os.path.abspath(__file__))


class DevHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/") or self.path.startswith("/image/"):
            self._proxy(self.path)
        else:
            super().do_GET()

    def _proxy(self, path):
        url = UPSTREAM + path
        req = urllib.request.Request(url)
        for name in ("Authorization", "Cache-Control", "Accept"):
            value = self.headers.get(name)
            if value:
                req.add_header(name, value)
        req.add_header("User-Agent", self.headers.get("User-Agent", "Mozilla/5.0"))
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = resp.read()
                self._send(resp.status, resp.headers.get("Content-Type"), body)
        except urllib.error.HTTPError as e:
            self._send(e.code, e.headers.get("Content-Type"), e.read())
        except Exception as e:  # noqa: BLE001
            self.send_error(502, "上游请求失败: %s" % e)

    def _send(self, status, content_type, body):
        self.send_response(status)
        if content_type:
            self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
    print("Serving  %s  at http://127.0.0.1:%d/store/" % (ROOT, port))
    print("Proxying /api/* and /image/* -> %s" % UPSTREAM)
    http.server.ThreadingHTTPServer(("127.0.0.1", port), DevHandler).serve_forever()
