"""Zero-dependency local HTTP server executing lambda_handler identically offline."""

from __future__ import annotations

import logging
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

_BACKEND_DIR = Path(__file__).resolve().parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from src.lambda_handler import lambda_handler
from src.patterns.singleton import AppConfig, verify_local_admin_token

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
UPLOADS_DIR = _BACKEND_DIR / "data" / "uploads"
MAX_BODY_BYTES = 5 * 1024 * 1024  # 5 MB upload / request limit
ALLOWED_IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


class LocalLambdaBridgeHandler(BaseHTTPRequestHandler):
    """Bridges local HTTP requests to API Gateway HTTP API v2 events and local media uploads."""

    def _read_body_bytes(self) -> bytes | None:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length < 0 or length > MAX_BODY_BYTES:
            return None
        return self.rfile.read(length) if length > 0 else b""

    def _send_cors_headers(self) -> None:
        allow_origin = AppConfig.get_instance().cors_allow_origin
        self.send_header("Access-Control-Allow-Origin", allow_origin)
        self.send_header("Access-Control-Allow-Headers", "Content-Type,Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")

    def _send_json_error(self, status_code: int, message: str) -> None:
        payload = f'{{"error":{{"message":"{message}"}}}}'.encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _handle_local_media_get(self, path: str) -> None:
        rel_path = unquote(path.removeprefix("/local-media/").lstrip("/"))
        uploads_root = UPLOADS_DIR.resolve()
        target = (uploads_root / rel_path).resolve()
        if not target.is_relative_to(uploads_root) or not target.is_file():
            self.send_response(404)
            self._send_cors_headers()
            self.end_headers()
            self.wfile.write(b"Media file not found")
            return
        mime, _ = mimetypes.guess_type(str(target))
        if target.suffix.lower() not in ALLOWED_IMAGE_SUFFIXES:
            self.send_response(403)
            self._send_cors_headers()
            self.end_headers()
            return
        data = target.read_bytes()
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'none'")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _handle_local_upload_put(self, path: str) -> None:
        config = AppConfig.get_instance()
        auth_header = self.headers.get("Authorization", "").strip()
        token = auth_header.removeprefix("Bearer ").strip() if auth_header.startswith("Bearer ") else ""
        if verify_local_admin_token(token, config) is None:
            self._send_json_error(401, "Valid admin authorization is required for media uploads.")
            return

        rel_path = unquote(path.removeprefix("/api/local-upload/").lstrip("/"))
        uploads_root = UPLOADS_DIR.resolve()
        target = (uploads_root / rel_path).resolve()
        if not target.is_relative_to(uploads_root) or target.suffix.lower() not in ALLOWED_IMAGE_SUFFIXES:
            self._send_json_error(400, "Invalid upload path or unsupported image extension.")
            return

        body = self._read_body_bytes()
        if body is None:
            self._send_json_error(413, "Uploaded file exceeds 5 MB limit.")
            return

        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(body)
        self.send_response(200)
        self._send_cors_headers()
        self.end_headers()

    def _dispatch_lambda(self, method: str) -> None:
        parsed = urlparse(self.path)
        if method == "GET" and parsed.path.startswith("/local-media/"):
            self._handle_local_media_get(parsed.path)
            return
        if method == "PUT" and parsed.path.startswith("/api/local-upload/"):
            self._handle_local_upload_put(parsed.path)
            return

        query_params = {k: v[-1] for k, v in parse_qs(parsed.query).items() if v}
        body_bytes = self._read_body_bytes()
        if body_bytes is None:
            self._send_json_error(413, "Request payload exceeds 5 MB limit.")
            return
        raw_body = body_bytes.decode("utf-8", errors="replace")
        headers = {k: v for k, v in self.headers.items()}

        event = {
            "rawPath": parsed.path,
            "queryStringParameters": query_params,
            "headers": headers,
            "body": raw_body,
            "isBase64Encoded": False,
            "requestContext": {"http": {"method": method, "path": parsed.path}},
        }
        result = lambda_handler(event, None)
        resp_bytes = (result.get("body") or "").encode("utf-8")
        self.send_response(int(result.get("statusCode", 200)))
        for key, value in (result.get("headers") or {}).items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(resp_bytes)))
        self.end_headers()
        if resp_bytes:
            self.wfile.write(resp_bytes)

    def do_GET(self) -> None:  # noqa: N802
        self._dispatch_lambda("GET")

    def do_POST(self) -> None:  # noqa: N802
        self._dispatch_lambda("POST")

    def do_PUT(self) -> None:  # noqa: N802
        self._dispatch_lambda("PUT")

    def do_DELETE(self) -> None:  # noqa: N802
        self._dispatch_lambda("DELETE")

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._dispatch_lambda("OPTIONS")

    def log_message(self, format: str, *args: object) -> None:
        logging.getLogger("local_server").info("%s - %s", self.address_string(), format % args)


def run_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer((host, port), LocalLambdaBridgeHandler)
    print(f"Nova Campus Club local API running at http://{host}:{port}")
    print("Officer login (local dev): admin@novaclub.edu / Admin123!")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server(host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8000")))
