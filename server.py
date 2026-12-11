#!/usr/bin/env python3
"""THE EXPERIMENT — local server and API.

Run:
    python3 server.py

Open the printed address. The host code is configured with HOST_CODE and
defaults to STAR for this build. All AI calls, if configured, happen here on the
server; no key is ever sent to the browser.
"""
from __future__ import annotations

import json
import mimetypes
import os
import socket
import sys
import time
import traceback
from collections import defaultdict, deque
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
DATA = ROOT / "data"
DB_PATH = DATA / "experiment.db"


def load_env() -> None:
    env_path = ROOT / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


load_env()

from experiment.engine import Engine  # noqa: E402

HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8000"))
HOST_CODE = os.environ.get("HOST_CODE", "STAR").strip().upper() or "STAR"
ENGINE = Engine(DB_PATH, HOST_CODE)

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("font/woff2", ".woff2")


class RateLimiter:
    def __init__(self, attempts: int, window_seconds: int):
        self.attempts = attempts
        self.window = window_seconds
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        now = time.time()
        queue = self.hits[key]
        while queue and now - queue[0] > self.window:
            queue.popleft()
        if len(queue) >= self.attempts:
            return False
        queue.append(now)
        return True


LOGIN_LIMITER = RateLimiter(8, 300)
ACTION_LIMITER = RateLimiter(120, 60)


class Handler(BaseHTTPRequestHandler):
    server_version = "TheExperiment/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        if os.environ.get("QUIET", "0") == "1":
            return
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def send_json(self, payload: dict | list, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self._cors()
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        if length > 1_500_000:
            raise ValueError("Request body too large")
        raw = self.rfile.read(length)
        try:
            value = json.loads(raw.decode("utf-8"))
        except Exception as error:  # noqa: BLE001
            raise ValueError("Invalid JSON") from error
        if not isinstance(value, dict):
            raise ValueError("JSON body must be an object")
        return value

    def auth_token(self) -> str | None:
        header = self.headers.get("Authorization", "")
        if header.startswith("Bearer "):
            return header[7:].strip()
        return None

    def is_host(self) -> bool:
        return ENGINE.verify(self.auth_token())

    def serve_file(self, path: Path) -> None:
        if not path.exists() or not path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        try:
            resolved = path.resolve()
            if PUBLIC.resolve() not in resolved.parents and resolved != PUBLIC.resolve():
                self.send_error(HTTPStatus.FORBIDDEN)
                return
            content_type, _ = mimetypes.guess_type(str(resolved))
            body = resolved.read_bytes()
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        if resolved.suffix in (".webp", ".png", ".jpg", ".svg", ".woff2"):
            self.send_header("Cache-Control", "public, max-age=86400")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    # ------------------------------------------------------------------
    # HTTP verbs
    # ------------------------------------------------------------------
    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            if path == "/api/health":
                self.send_json({"ok": True, "version": ENGINE.version(), "mode": ENGINE.ai.mode})
                return
            if path == "/api/state":
                host = self.is_host()
                self.send_json(ENGINE.get_state(host=host))
                return
            if path == "/api/stream":
                self.stream_updates()
                return
            if path.startswith("/api/dossier/"):
                if not self.is_host():
                    self.send_json({"ok": False, "error": "Host clearance required."}, 401)
                    return
                try:
                    participant_id = int(path.rsplit("/", 1)[-1])
                except ValueError:
                    self.send_json({"ok": False, "error": "Invalid participant."}, 400)
                    return
                dossier = ENGINE.dossier(participant_id)
                if not dossier:
                    self.send_json({"ok": False, "error": "Participant not found."}, 404)
                    return
                self.send_json(dossier)
                return
            if path == "/api/host/meta":
                if not self.is_host():
                    self.send_json({"ok": False, "error": "Host clearance required."}, 401)
                    return
                self.send_json(ENGINE.host_meta())
                return
            if path.startswith("/api/"):
                self.send_json({"ok": False, "error": "Not found."}, 404)
                return
            if path in ("/", "/index.html"):
                self.serve_file(PUBLIC / "index.html")
                return
            safe = Path(path.lstrip("/"))
            self.serve_file(PUBLIC / safe)
        except Exception:  # noqa: BLE001
            traceback.print_exc()
            self.send_json({"ok": False, "error": "Internal server error."}, 500)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        client = self.client_address[0]
        try:
            if path == "/api/admin/login":
                if not LOGIN_LIMITER.allow(client):
                    self.send_json({"ok": False, "error": "Too many attempts. Wait five minutes."}, 429)
                    return
                body = self.read_json()
                result = ENGINE.login(str(body.get("code", "")), client)
                self.send_json(result, 200 if result.get("ok") else 401)
                return
            if path == "/api/admin/logout":
                ENGINE.logout(self.auth_token())
                self.send_json({"ok": True})
                return
            if path == "/api/admin/action":
                if not self.is_host():
                    self.send_json({"ok": False, "error": "Host clearance required."}, 401)
                    return
                if not ACTION_LIMITER.allow(client):
                    self.send_json({"ok": False, "error": "Host action rate limit reached. Slow down."}, 429)
                    return
                body = self.read_json()
                action = str(body.get("action", ""))
                payload = body.get("payload") or {}
                if not isinstance(payload, dict):
                    self.send_json({"ok": False, "error": "payload must be an object."}, 400)
                    return
                result = ENGINE.admin_action(action, payload)
                self.send_json(result, 200 if result.get("ok") else 400)
                return
            if path.startswith("/api/"):
                self.send_json({"ok": False, "error": "Not found."}, 404)
                return
            self.send_json({"ok": False, "error": "Not found."}, 404)
        except ValueError as error:
            self.send_json({"ok": False, "error": str(error)}, 400)
        except Exception:  # noqa: BLE001
            traceback.print_exc()
            self.send_json({"ok": False, "error": "Internal server error."}, 500)

    # ------------------------------------------------------------------
    # Server-Sent Events
    # ------------------------------------------------------------------
    def stream_updates(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self._cors()
        self.end_headers()
        last = -1
        started = time.time()
        try:
            self.wfile.write(b"retry: 4000\n\n")
            self.wfile.flush()
            while time.time() - started < 300:
                current = ENGINE.version()
                if current != last:
                    last = current
                    payload = json.dumps({"version": current}).encode("utf-8")
                    self.wfile.write(b"event: update\ndata: " + payload + b"\n\n")
                    self.wfile.flush()
                else:
                    self.wfile.write(b": heartbeat\n\n")
                    self.wfile.flush()
                time.sleep(1.2)
        except (BrokenPipeError, ConnectionResetError, OSError):
            return

    def do_DELETE(self) -> None:
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED)


def local_ip() -> str:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        return ip
    except Exception:  # noqa: BLE001
        return "127.0.0.1"


def main() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print("")
    print("  ┌──────────────────────────────────────────────┐")
    print("  │  THE EXPERIMENT — FORMAT: STARFALLEN         │")
    print("  │  Experiment 001 is live.                    │")
    print("  └──────────────────────────────────────────────┘")
    print(f"  Local:   http://127.0.0.1:{PORT}")
    print(f"  Network: http://{local_ip()}:{PORT}")
    print(f"  Host code: {HOST_CODE}  (set HOST_CODE in .env to change)")
    print(f"  AI mode: {ENGINE.ai.mode}  |  Database: {DB_PATH}")
    print("")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
        ENGINE.running = False
        server.server_close()


if __name__ == "__main__":
    main()
