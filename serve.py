"""Serve local TopSight Reader. No persistent server database or request logging."""
import getpass
import warnings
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


# Only these exact HTTPS endpoints can use keys entered at startup.
KEY_DESTINATIONS = {
    "qwen": "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    "openai": "https://api.openai.com/v1/chat/completions",
}


def prompt_for_keys():
    if not sys.stdin.isatty():
        raise SystemExit("Use a private terminal for hidden entry. 请在本机终端运行。")
    print("1  Qwen / 百炼北京     2  OpenAI     3  Both / 两者")
    providers = {"1": ["qwen"], "2": ["openai"], "3": ["qwen", "openai"]}.get(
        input("Choose provider / 选择服务商 [1/2/3] ").strip()
    )
    if not providers:
        raise SystemExit("Canceled / 已取消")
    keys = {}
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        for provider in providers:
            value = getpass.getpass(f"{provider} API key (hidden / 输入不显示) ").strip()
            if not value or not value.isascii() or not value.isprintable() or " " in value:
                raise SystemExit("Invalid key format / 密钥格式不正确")
            keys[provider] = value
    return keys


def office():
    for exe in (
        os.getenv("READER_SOFFICE"),
        shutil.which("soffice"),
        shutil.which("libreoffice"),
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        r"C:\Program Files\LibreOffice\program\soffice.exe",
    ):
        if exe and Path(exe).is_file():
            return exe
    return None


class StaticServer(http.server.ThreadingHTTPServer):
    request_queue_size = 64

    def __init__(self, *args, **kwargs):
        self.local_keys = {}
        super().__init__(*args, **kwargs)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
    }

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

    def do_GET(self):
        # Only the names of configured providers are exposed, never the key values.
        if (
            self.headers.get("Host") == f"{HOST}:{PORT}"
            and urllib.parse.urlsplit(self.path).path in ("/", "/index.html")
            and self.server.local_keys
        ):
            names = ",".join(k for k in KEY_DESTINATIONS if k in self.server.local_keys)
            meta = f'<meta name="local-providers" content="{names}">'
            data = (
                (ROOT / "index.html").read_text(encoding="utf-8").replace("<head>", "<head>" + meta, 1)
            )
            return self.respond(200, data.encode("utf-8"), "text/html; charset=utf-8")
        return super().do_GET()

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
        if (
            self.headers.get("Host") != host
            or self.headers.get("Origin") != "http://" + host
            or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"
        ):
            return self.respond(403)
        try:
            self.connection.settimeout(90)
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= (80 if self.path == "/local/convert" else 16) * 1024**2:
                return self.respond(413)
            if self.path == "/local/forget" and self.headers.get_content_type() == "application/json":
                self.server.local_keys.clear()
                return self.respond(200, b"{}", "application/json")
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
                subprocess.run(
                    [
                        office(),
                        "-env:UserInstallation=" + (path / "profile").as_uri(),
                        "--headless",
                        "--norestore",
                        "--convert-to",
                        "pdf",
                        "--outdir",
                        tmp,
                        str(source),
                    ],
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=100,
                    check=True,
                )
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
        if (
            not url.hostname
            or url.username
            or url.password
            or url.query
            or url.fragment
            or not url.path.endswith("/chat/completions")
        ):
            return self.respond(400)
        if url.scheme == "https":
            connection = http.client.HTTPSConnection
        elif url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1") and url.port != PORT:
            connection = http.client.HTTPConnection
        else:
            return self.respond(400)
        body = item["body"]
        payload = json.dumps({k: body[k] for k in ("model", "messages", "stream")}).encode()
        headers = {"Content-Type": "application/json"}
        provider = item.get("localProvider")
        secret = item.get("key", "")
        if provider:
            if secret or provider not in KEY_DESTINATIONS or item["url"] != KEY_DESTINATIONS[provider]:
                return self.respond(403)
            secret = self.server.local_keys.get(provider)
            if not secret:
                return self.respond(401)
        if secret:
            headers["Authorization"] = "Bearer " + secret
        conn = connection(url.hostname, url.port, timeout=120)
        try:
            conn.request("POST", url.path, payload, headers)
            res = conn.getresponse()
            if res.status != 200:
                if res.status == 400:
                    try:
                        diagnostic = json.loads(res.read(8192))
                        code = (diagnostic.get("error") or diagnostic).get("code")
                        if code == "Arrearage":
                            return self.respond(402)
                    except (ValueError, AttributeError):
                        pass
                return self.respond(res.status if res.status in (400, 401, 402, 403, 404, 413, 429) else 502)
            mime = res.getheader("Content-Type", "").split(";")[0].strip()
            if mime != "text/event-stream":
                raw = res.read(8 * 1024 * 1024 + 1)
                if len(raw) > 8 * 1024 * 1024:
                    return self.respond(502)
                result = json.loads(raw)["choices"][0]
                text = result["message"]["content"]
                if not isinstance(text, str) or (secret and secret in text):
                    return self.respond(502)
                reason = result.get("finish_reason")
                reason = "stop" if reason in (None, "stop") else "length"
                return self.respond(
                    200,
                    json.dumps(
                        {"choices": [{"message": {"content": text}, "finish_reason": reason}]}
                    ).encode(),
                    "application/json",
                )
            self.started_stream = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()

            def emit(piece, reason=None):
                event = {"delta": {"content": piece}, "finish_reason": reason}
                self.wfile.write(b"data: " + json.dumps({"choices": [event]}).encode() + b"\n\n")
                self.wfile.flush()

            # Retain an unfinished key prefix across stream boundaries.
            pending = ""
            for line in res:
                if not line.startswith(b"data:"):
                    continue
                value = line[5:].strip()
                if value == b"[DONE]":
                    emit(pending, "stop")
                    break
                obj = json.loads(value)
                if "error" in obj:
                    break
                if not obj.get("choices"):
                    continue
                one = obj["choices"][0]
                pending += one.get("delta", {}).get("content") or ""
                if secret and secret in pending:
                    break
                if one.get("finish_reason"):
                    emit(pending, "stop" if one["finish_reason"] == "stop" else "length")
                    break
                hold = min(len(pending), len(secret) - 1)
                while hold > 0 and not secret.startswith(pending[-hold:]):
                    hold -= 1
                cut = len(pending) - max(0, hold)
                if cut:
                    emit(pending[:cut])
                    pending = pending[cut:]
        finally:
            conn.close()


if __name__ == "__main__":
    url = f"http://{HOST}:{PORT}/"
    with StaticServer((HOST, PORT), Handler) as server:
        if "--ask-key" in sys.argv:
            server.local_keys = prompt_for_keys()
        print("TopSight Reader", url, "· Press Ctrl+C to stop")
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.local_keys.clear()
