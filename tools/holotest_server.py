#!/usr/bin/env python3
"""Local Wi-Fi server for Holotest (Main iPad + Contestant iPads).

Serves static files from app/ with HTTP Range (206) support for iPadOS Safari
video playback, and coordinates live selection rounds and contestant responses
over lightweight JSON + Server-Sent Events (SSE) with zero external packages.
"""

from __future__ import annotations

import argparse
import http.server
import json
import mimetypes
import os
import queue
import re
import socket
import socketserver
import threading
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
VALID_CHOICES = ("Speeder", "Stormtrooper", "Saber", "Starfighter")
ITEM_PREFIX_TO_CHOICE = {
    "speeder": "Speeder",
    "helmet": "Stormtrooper",
    "saber": "Saber",
    "starfighter": "Starfighter",
}
CORRECT_CREDITS = 100


def choice_for_item_id(item_id: str | None) -> str | None:
    if not item_id or not isinstance(item_id, str):
        return None
    prefix = re.sub(r"\d+$", "", item_id.strip().lower())
    return ITEM_PREFIX_TO_CHOICE.get(prefix)


class SessionHub:
    """Thread-safe coordinator for contestants, credits, and Holotest rounds."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: set[queue.Queue[str]] = set()
        self.phase: str = "idle"  # "idle" | "prompt" | "reveal"
        self.round_id: int = 1
        self.scored_round_id: int = 0
        self.responses: dict[str, str] = {}  # responder_key (contestantId or clientId) -> choice
        self.contestants: dict[str, dict] = {}  # contestantId -> record
        self.client_links: dict[str, str] = {}  # clientId -> contestantId
        self._next_contestant_num: int = 1
        self.onboarding_complete: bool = False
        self.updated_at: float = time.time()

    def snapshot(self, client_id: str | None = None) -> dict:
        with self._lock:
            return self._snapshot_locked(client_id)

    def _sorted_contestants_locked(self) -> list[dict]:
        rows = list(self.contestants.values())
        rows.sort(key=lambda c: (-c["credits"], c["joinedAt"], c["name"].lower()))
        return [dict(r) for r in rows]

    def _snapshot_locked(self, client_id: str | None = None) -> dict:
        data = {
            "phase": self.phase,
            "roundId": self.round_id,
            "responseCount": len(self.responses),
            "onboardingComplete": self.onboarding_complete,
            "contestants": self._sorted_contestants_locked(),
            "updatedAt": self.updated_at,
        }
        if client_id:
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            data["hasResponded"] = responder_key in self.responses
            data["contestant"] = dict(self.contestants[cid]) if cid and cid in self.contestants else None
        return data

    def _find_by_name_locked(self, name: str) -> dict | None:
        target = name.casefold()
        for c in self.contestants.values():
            if c["name"].casefold() == target:
                return c
        return None

    def _create_contestant_locked(self, name: str, source: str = "host") -> dict:
        cid = f"c-{self._next_contestant_num}"
        self._next_contestant_num += 1
        record = {
            "id": cid,
            "name": name,
            "credits": 0,
            "correct": 0,
            "joinedAt": time.time(),
            "source": source,
        }
        self.contestants[cid] = record
        return record

    def _clean_name(self, raw_name: str) -> str:
        name = re.sub(r"\s+", " ", str(raw_name or "").strip())
        if not name:
            raise ValueError("Contestant name is required")
        if len(name) > 32:
            name = name[:32].strip()
        return name

    def add_contestant(self, raw_name: str) -> tuple[dict, dict]:
        name = self._clean_name(raw_name)
        with self._lock:
            existing = self._find_by_name_locked(name)
            if existing is not None:
                return dict(existing), self._snapshot_locked()
            record = self._create_contestant_locked(name, source="host")
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return dict(record), snap

    def join_contestant(self, client_id: str, raw_name: str) -> tuple[dict, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        name = self._clean_name(raw_name)
        with self._lock:
            existing = self._find_by_name_locked(name)
            if existing is not None:
                record = existing
            else:
                record = self._create_contestant_locked(name, source="pad")
            self.client_links[client_id] = record["id"]
            self.updated_at = time.time()
            self._broadcast_locked(self._snapshot_locked())
            return dict(record), self._snapshot_locked(client_id)

    def remove_contestant(self, contestant_id: str) -> dict:
        with self._lock:
            if contestant_id in self.contestants:
                del self.contestants[contestant_id]
                self.responses.pop(contestant_id, None)
                stale_clients = [k for k, v in self.client_links.items() if v == contestant_id]
                for k in stale_clients:
                    del self.client_links[k]
                if not self.contestants:
                    self.onboarding_complete = False
                self.updated_at = time.time()
                self._broadcast_locked(self._snapshot_locked())
            return self._snapshot_locked()

    def adjust_credits(self, contestant_id: str, delta: int) -> dict:
        if not isinstance(delta, int) or abs(delta) > 100000:
            raise ValueError("Invalid credit delta")
        with self._lock:
            record = self.contestants.get(contestant_id)
            if record is None:
                raise ValueError("Contestant not found")
            record["credits"] = max(0, record["credits"] + delta)
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def reset_credits(self) -> dict:
        with self._lock:
            for record in self.contestants.values():
                record["credits"] = 0
                record["correct"] = 0
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def clear_contestants(self) -> dict:
        with self._lock:
            self.contestants.clear()
            self.client_links.clear()
            self.responses.clear()
            self.onboarding_complete = False
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def set_onboarding_complete(self, complete: bool) -> dict:
        with self._lock:
            self.onboarding_complete = bool(complete)
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def update_from_main(
        self,
        phase: str,
        round_id: int | None = None,
        reset: bool = False,
        item_id: str | None = None,
    ) -> dict:
        if phase not in ("idle", "prompt", "reveal"):
            raise ValueError(f"Invalid phase: {phase}")
        with self._lock:
            new_round = reset or (round_id is not None and round_id != self.round_id)
            if new_round:
                if round_id is not None and round_id > self.round_id:
                    self.round_id = round_id
                else:
                    self.round_id += 1
                self.responses.clear()

            if phase == "reveal" and self.scored_round_id != self.round_id:
                correct_choice = choice_for_item_id(item_id)
                if correct_choice is not None:
                    self.scored_round_id = self.round_id
                    for responder_key, choice in self.responses.items():
                        if choice == correct_choice and responder_key in self.contestants:
                            self.contestants[responder_key]["credits"] += CORRECT_CREDITS
                            self.contestants[responder_key]["correct"] += 1

            self.phase = phase
            self.updated_at = time.time()
            snap = self._snapshot_locked()
            self._broadcast_locked(snap)
            return snap

    def submit_response(self, client_id: str, round_id: int, choice: str) -> tuple[bool, dict]:
        if not client_id or len(client_id) > 128:
            raise ValueError("Invalid clientId")
        if choice not in VALID_CHOICES:
            raise ValueError(f"Invalid choice: {choice}")
        with self._lock:
            if self.phase != "prompt" or round_id != self.round_id:
                return False, self._snapshot_locked(client_id)
            cid = self.client_links.get(client_id)
            responder_key = cid if cid and cid in self.contestants else client_id
            if responder_key not in self.responses:
                self.responses[responder_key] = choice
                self.updated_at = time.time()
                self._broadcast_locked(self._snapshot_locked())
            return True, self._snapshot_locked(client_id)

    def subscribe(self) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=32)
        with self._lock:
            self._subscribers.add(q)
            q.put(json.dumps(self._snapshot_locked()))
        return q

    def unsubscribe(self, q: queue.Queue[str]) -> None:
        with self._lock:
            self._subscribers.discard(q)

    def _broadcast_locked(self, snap: dict) -> None:
        payload = json.dumps(snap)
        dead: list[queue.Queue[str]] = []
        for q in self._subscribers:
            try:
                q.put_nowait(payload)
            except queue.Full:
                dead.append(q)
        for q in dead:
            self._subscribers.discard(q)


HUB = SessionHub()


class HolotestHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:
        # Keep logs concise.
        pass

    def _send_json(self, data: dict, status: int = 200) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 65536:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/state":
            qs = parse_qs(parsed.query)
            client_id = qs.get("clientId", [None])[0]
            self._send_json(HUB.snapshot(client_id))
            return

        if parsed.path == "/api/events":
            self._handle_sse()
            return

        self._serve_static_with_range()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        try:
            body = self._read_json()
        except Exception:
            self._send_json({"error": "Invalid JSON"}, status=400)
            return

        if parsed.path == "/api/state":
            phase = body.get("phase", "idle")
            round_id = body.get("roundId")
            reset = bool(body.get("reset", False))
            item_id = body.get("itemId")
            try:
                snap = HUB.update_from_main(phase=phase, round_id=round_id, reset=reset, item_id=item_id)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap)
            return

        if parsed.path == "/api/respond":
            client_id = str(body.get("clientId", "")).strip()
            choice = str(body.get("choice", "")).strip()
            try:
                round_id = int(body.get("roundId", -1))
                accepted, snap = HUB.submit_response(client_id, round_id, choice)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"accepted": accepted, **snap}, status=200)
            return

        if parsed.path == "/api/contestants/join":
            client_id = str(body.get("clientId", "")).strip()
            name = str(body.get("name", ""))
            try:
                contestant, snap = HUB.join_contestant(client_id, name)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"contestant": contestant, **snap}, status=200)
            return

        if parsed.path == "/api/contestants":
            name = str(body.get("name", ""))
            try:
                contestant, snap = HUB.add_contestant(name)
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json({"contestant": contestant, **snap}, status=200)
            return

        if parsed.path == "/api/contestants/remove":
            contestant_id = str(body.get("id", "")).strip()
            snap = HUB.remove_contestant(contestant_id)
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/contestants/adjust":
            contestant_id = str(body.get("id", "")).strip()
            try:
                delta = int(body.get("delta", 0))
                snap = HUB.adjust_credits(contestant_id, delta)
            except (TypeError, ValueError) as exc:
                self._send_json({"error": str(exc)}, status=400)
                return
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/contestants/reset-credits":
            snap = HUB.reset_credits()
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/contestants/clear":
            snap = HUB.clear_contestants()
            self._send_json(snap, status=200)
            return

        if parsed.path == "/api/onboarding":
            complete = bool(body.get("complete", True))
            snap = HUB.set_onboarding_complete(complete)
            self._send_json(snap, status=200)
            return

        self._send_json({"error": "Not found"}, status=404)

    def _handle_sse(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-store")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        q = HUB.subscribe()
        try:
            while True:
                try:
                    payload = q.get(timeout=15.0)
                    msg = f"data: {payload}\n\n".encode("utf-8")
                except queue.Empty:
                    msg = b": keepalive\n\n"
                self.wfile.write(msg)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            HUB.unsubscribe(q)

    def _serve_static_with_range(self) -> None:
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            index_path = os.path.join(path, "index.html")
            if os.path.isfile(index_path):
                path = index_path
            else:
                self.send_error(404, "File not found")
                return

        if not os.path.isfile(path):
            self.send_error(404, "File not found")
            return

        ctype = self.guess_type(path)
        file_size = os.path.getsize(path)
        range_header = self.headers.get("Range")

        if range_header:
            match = re.match(r"bytes=(\d*)-(\d*)", range_header.strip())
            if not match:
                self.send_error(416, "Invalid Range")
                return
            start_s, end_s = match.groups()
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else file_size - 1
            end = min(end, file_size - 1)
            if start > end or start >= file_size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
            self.send_header("Content-Length", str(length))
            self.end_headers()
            with open(path, "rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
            return

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(file_size))
        self.end_headers()
        with open(path, "rb") as fh:
            while True:
                chunk = fh.read(65536)
                if not chunk:
                    break
                self.wfile.write(chunk)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main() -> int:
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    parser = argparse.ArgumentParser(description="Run the local Wi-Fi Holotest server for Main + Contestant iPads.")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on (default: 8000)")
    args = parser.parse_args()

    lan_ip = detect_lan_ip()
    server = ThreadingHTTPServer((args.host, args.port), HolotestHandler)
    print("Holotest local Wi-Fi server running:")
    print(f"  Main iPad:       http://{lan_ip}:{args.port}/")
    print(f"  Scoreboard:      http://{lan_ip}:{args.port}/#/scoreboard")
    print(f"  Contestant iPad: http://{lan_ip}:{args.port}/#/contestant")
    print(f"  Local preview:   http://localhost:{args.port}/")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
