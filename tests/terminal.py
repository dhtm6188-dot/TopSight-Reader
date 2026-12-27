"""Isolated key-handling checks. No external connection or real credentials."""
import sys
import json
import http.client
import io
import unittest
from threading import Thread
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import serve


class TerminalMode(unittest.TestCase):
    def setUp(self):
        self.server = serve.StaticServer((serve.HOST, 0), serve.Handler)
        self.port = self.server.server_port
        self.patch = patch.object(serve, "PORT", self.port)
        self.patch.start()
        self.secret = "test-only-session-value"
        self.server.local_keys = {"qwen": self.secret}
        self.origin = "http://127.0.0.1:" + str(self.port)
        self.item = {
            "url": serve.KEY_DESTINATIONS["qwen"],
            "localProvider": "qwen",
            "key": "",
            "body": {"model": "synthetic", "messages": [], "stream": False},
        }
        Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.patch.stop()

    def request(self, path="/", data=None, origin=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request(
            "GET" if data is None else "POST",
            path,
            None if data is None else json.dumps(data),
            {"Origin": origin or self.origin, "Content-Type": "application/json"},
        )
        response = conn.getresponse()
        buf = response.read().decode()
        conn.close()
        self.assertNotIn(self.secret, buf)
        return response.status, buf

    @patch("serve.http.client.HTTPSConnection")
    def test_bound(self, tls):
        self.assertIn('name="local-providers" content="qwen"', self.request()[1])
        for url in ["https://other.invalid/v1/chat/completions", serve.KEY_DESTINATIONS["openai"]]:
            self.assertEqual(self.request("/local/chat", {**self.item, "url": url})[0], 403)
        self.assertEqual(self.request("/local/chat", self.item, "https://other.invalid")[0], 403)
        tls.assert_not_called()
        reply = tls.return_value.getresponse.return_value
        reply.status = 400
        reply.read.return_value = json.dumps(
            {"error": {"code": "Arrearage", "message": self.secret}}
        ).encode()
        self.assertEqual(self.request("/local/chat", self.item)[0], 402)
        reply.read.return_value = b"{}"
        self.assertEqual(self.request("/local/chat", self.item)[0], 400)
        reply.status = 200
        reply.getheader.return_value = "application/json"
        reply.read.return_value = json.dumps({"choices": [{"message": {"content": "OK"}}]}).encode()
        self.assertIn("OK", self.request("/local/chat", self.item)[1])
        self.assertTrue(
            tls.return_value.request.call_args[0][3]["Authorization"] == "Bearer " + self.secret
        )
        reply.read.return_value = json.dumps(
            {"choices": [{"message": {"content": self.secret}}]}
        ).encode()
        self.assertEqual(self.request("/local/chat", self.item)[0], 502)
        reply.getheader.return_value = "text/event-stream"
        reply.__iter__.return_value = [
            b"data: " + json.dumps({"choices": [{"delta": {"content": part}}]}).encode()
            for part in [self.secret[:9], self.secret[9:]]
        ]
        self.assertNotIn(self.secret[:9], self.request("/local/chat", self.item)[1])
        self.assertEqual(self.request("/local/forget", {})[0], 200)
        self.assertNotIn("local-providers", self.request()[1])
        self.assertEqual(self.request("/local/chat", self.item)[0], 401)


if __name__ == "__main__":
    unittest.main()
