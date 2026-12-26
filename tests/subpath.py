"""Exercise the Pages-style deployment in a temporary loopback directory."""
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory
from threading import Thread
import subprocess
import shutil

class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

ThreadingHTTPServer.request_queue_size = 64
root = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as folder:
    shutil.copytree(root / 'web', Path(folder) / 'TopSight-Reader')
    def handler(*args):
        return Static(*args, directory=folder)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/TopSight-Reader/'
        try:
            subprocess.run(['node', 'tests/reader.cjs'], check=True, cwd=root,
                           env={**os.environ, 'READER_URL':url})
        finally:
            server.shutdown()
