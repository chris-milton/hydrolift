"""Serves this folder at http://localhost:8138 for working on it, never cached.

The app itself needs no server: index.html opens straight from the disk.
"""

import functools
import http.server
import pathlib
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8138
root = pathlib.Path(__file__).resolve().parent.parent
with http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=str(root))) as server:
    print(f"http://localhost:{port}", flush=True)
    server.serve_forever()
