#!/usr/bin/env python3
"""Keep the local Holotest server running and reload backend edits."""

from __future__ import annotations

import argparse
import signal
import subprocess
import sys
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "tools" / "holotest_server.py"
POLL_SECONDS = 0.5


def stop_process(process: subprocess.Popen[bytes]) -> None:
    if process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Holotest and reload backend changes automatically.")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8766)
    args = parser.parse_args()

    stopping = False
    process: subprocess.Popen[bytes] | None = None

    def request_stop(_signum: int, _frame: object) -> None:
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGINT, request_stop)
    signal.signal(signal.SIGTERM, request_stop)

    last_mtime = SERVER.stat().st_mtime_ns
    while not stopping:
        if process is None or process.poll() is not None:
            process = subprocess.Popen(
                [sys.executable, str(SERVER), "--host", args.host, "--port", str(args.port)],
                cwd=ROOT,
            )
            last_mtime = SERVER.stat().st_mtime_ns

        time.sleep(POLL_SECONDS)
        current_mtime = SERVER.stat().st_mtime_ns
        if current_mtime != last_mtime:
            print("Holotest backend changed; restarting server.", flush=True)
            stop_process(process)
            process = None
            last_mtime = current_mtime

    if process is not None:
        stop_process(process)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
