"""Serve local TopSight Reader. No persistent server database or request logging."""
import http.server
import http.client
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.parse
import webbrowser

ROOT = Path(__file__).resolve().parent / "web"
HOST, PORT = "127.0.0.1", 18746
CONVERSIONS = threading.BoundedSemaphore(1)


def office():
    for exe in (os.getenv("READER_SOFFICE"), shutil.which("soffice"),
                shutil.which("libreoffice"), "/Applications/LibreOffice.app/Contents/MacOS/soffice",
                r"C:\Program Files\LibreOffice\program\soffice.exe"):
        if exe and Path(exe).is_file():
            return exe
    return None


class StaticServer(http.server.ThreadingHTTPServer):
    request_queue_size = 64


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".wasm": "application/wasm"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def send_head(self):
        if self.headers.get("Host") != f"{HOST}:{PORT}":
            return self.send_error(403)
        return super().send_head()

    def log_message(self, *args):
        pass

    def respond(self, status, content=b"", mime="text/plain"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        host = f"{HOST}:{PORT}"
        if (self.headers.get("Host") != host or self.headers.get("Origin") != "http://" + host
                or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"):
            return self.respond(403)
        try:
            self.connection.settimeout(90)
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= (80 if self.path == "/local/convert" else 16) * 1024**2:
                return self.respond(413)
            if self.path == "/local/convert":
                return self.convert(length)
            if self.path == "/local/chat" and self.headers.get_content_type() == "application/json":
                return self.chat(json.loads(self.rfile.read(length)))
            return self.respond(404)
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception:
            if not getattr(self, "started_stream", False):
                self.respond(502)

    def convert(self, length):
        ext = self.headers.get("X-Reader-Format")
        if ext not in {"doc", "docx", "ppt", "pptx"} or not office():
            return self.respond(415)
        if not CONVERSIONS.acquire(blocking=False):
            return self.respond(429)
        try:
            with tempfile.TemporaryDirectory(prefix="reader-") as tmp:
                path = Path(tmp)
                source = path / ("source." + ext)
                data = self.rfile.read(length)
                if not data.startswith((b"PK\x03\x04", bytes.fromhex("d0cf11e0a1b11ae1"))):
                    return self.respond(415)
                source.write_bytes(data)
                subprocess.run([office(), "-env:UserInstallation=" + (path / "profile").as_uri(),
                                "--headless", "--norestore", "--convert-to", "pdf", "--outdir", tmp,
                                str(source)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, timeout=100, check=True)
                output = path / "source.pdf"
                if not output.is_file() or output.stat().st_size > 80 * 1024**2:
                    return self.respond(422)
                pdf = output.read_bytes()
            self.respond(200, pdf, "application/pdf")
        finally:
            CONVERSIONS.release()

    def chat(self, item):
        # One request only. Never follow redirects or reflect headers, credentials or upstream errors.
        url = urllib.parse.urlsplit(item["url"])
        if (not url.hostname or url.username or url.password or url.query or url.fragment
                or not url.path.endswith("/chat/completions")):
            return self.respond(400)
        if url.scheme == "https":
            connection = http.client.HTTPSConnection
        elif url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1") and url.port != PORT:
            connection = http.client.HTTPConnection
        else:
            return self.respond(400)
        body = item["body"]
        payload = json.dumps({k:body[k] for k in ("model", "messages", "stream")}).encode()
        headers = {"Content-Type":"application/json"}
        if item.get("key"):
            headers["Authorization"] = "Bearer " + item["key"]
        conn = connection(url.hostname, url.port, timeout=120)
        try:
            conn.request("POST", url.path, payload, headers)
            res = conn.getresponse()
            if res.status != 200:
                return self.respond(res.status if res.status in (400,401,403,404,413,429) else 502)
            mime = res.getheader("Content-Type","").split(";")[0].strip()
            if mime != "text/event-stream":
                raw = res.read(8*1024*1024+1)
                if len(raw)>8*1024*1024:
                    return self.respond(502)
                result = json.loads(raw)["choices"][0]
                return self.respond(200,json.dumps({"choices":[{"message":{"content":result["message"]["content"]},
                             "finish_reason":result.get("finish_reason")}]}).encode(),"application/json")
            self.started_stream = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for line in res:
                if not line.startswith(b"data:"):
                    continue
                value = line[5:].strip()
                if value == b"[DONE]":
                    self.wfile.write(b"data: [DONE]\n\n")
                    break
                obj = json.loads(value)
                if "error" in obj:
                    break
                if not obj.get("choices"):
                    continue
                one = obj["choices"][0]
                event = {"delta":{"content":one.get("delta",{}).get("content","")},
                         "finish_reason":one.get("finish_reason")}
                self.wfile.write(b"data: "+json.dumps({"choices":[event]}).encode()+b"\n\n")
                self.wfile.flush()
        finally:
            conn.close()


if __name__ == "__main__":
    url = f"http://{HOST}:{PORT}/"
    with StaticServer((HOST, PORT), Handler) as server:
        print("TopSight Reader", url, "· Press Ctrl+C to stop")
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
