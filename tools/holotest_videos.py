#!/usr/bin/env python3
"""Helper CLI for generating, importing, and auditing Holotest MP4 loops.

Reads the authoritative master prompt and category locks directly from GEMINI.md,
writes 20 copy-ready prompt files, normalizes downloaded MP4s with ffmpeg for
offline iPad Safari playback, and audits app/media/videos/ against GEMINI.md.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GEMINI_MD = ROOT / "GEMINI.md"
STILLS_DIR = ROOT / "app" / "media" / "stills"
VIDEOS_DIR = ROOT / "app" / "media" / "videos"
PROMPTS_DIR = ROOT / "tools" / "prompts"
CATALOG_JS = ROOT / "app" / "catalog.js"

# Ordered manifest of all 20 objects and their GEMINI.md lock prefix.
MANIFEST: list[tuple[str, str]] = [
    ("speeder01", "SPEEDER-SPECIFIC LOCK:"),
    ("speeder02", "SPEEDER-SPECIFIC LOCK:"),
    ("speeder03", "SPEEDER-SPECIFIC LOCK:"),
    ("speeder04", "SPEEDER-SPECIFIC LOCK:"),
    ("speeder05", "SPEEDER-SPECIFIC LOCK:"),
    ("starfighter01", "STARFIGHTER-SPECIFIC LOCK:"),
    ("starfighter02", "STARFIGHTER-SPECIFIC LOCK:"),
    ("starfighter03", "STARFIGHTER-SPECIFIC LOCK:"),
    ("starfighter04", "STARFIGHTER-SPECIFIC LOCK:"),
    ("starfighter05", "STARFIGHTER-SPECIFIC LOCK:"),
    ("saber01", "IGNITED-SABER LOCK:"),
    ("saber02", "UNLIT-HILT LOCK:"),
    ("saber03", "IGNITED-SABER LOCK:"),
    ("saber04", "UNLIT-HILT LOCK:"),
    ("saber05", "IGNITED-SABER LOCK:"),
    ("helmet01", "HELMET-SPECIFIC LOCK:"),
    ("helmet02", "HELMET-SPECIFIC LOCK:"),
    ("helmet03", "HELMET-SPECIFIC LOCK:"),
    ("helmet04", "HELMET-SPECIFIC LOCK:"),
    ("helmet05", "HELMET-SPECIFIC LOCK:"),
]
MANIFEST_MAP = dict(MANIFEST)


def parse_gemini_md() -> tuple[str, dict[str, str]]:
    """Extract the master prompt and each category lock block from GEMINI.md."""
    text = GEMINI_MD.read_text(encoding="utf-8")
    blocks = re.findall(r"```text\n(.*?)\n```", text, flags=re.DOTALL)
    if not blocks:
        raise RuntimeError(f"No ```text``` blocks found in {GEMINI_MD}")

    master = None
    locks: dict[str, str] = {}
    for block in blocks:
        stripped = block.strip()
        if stripped.startswith("Create one silent, seamless 8-second"):
            master = stripped
        else:
            for _, prefix in MANIFEST:
                if stripped.startswith(prefix):
                    locks[prefix] = stripped

    if master is None:
        raise RuntimeError(f"Master prompt block not found in {GEMINI_MD}")
    missing = {prefix for _, prefix in MANIFEST} - set(locks)
    if missing:
        raise RuntimeError(f"Missing category lock blocks in {GEMINI_MD}: {sorted(missing)}")
    return master, locks


def build_prompt(name: str, master: str, locks: dict[str, str]) -> str:
    if name not in MANIFEST_MAP:
        raise SystemExit(
            f"Unknown clip name '{name}'. Expected one of: {', '.join(MANIFEST_MAP)}"
        )
    lock_text = locks[MANIFEST_MAP[name]]
    return f"{master}\n\n{lock_text}\n"


def cmd_prompts(_args: argparse.Namespace) -> int:
    master, locks = parse_gemini_md()
    PROMPTS_DIR.mkdir(parents=True, exist_ok=True)
    for name, _ in MANIFEST:
        out_path = PROMPTS_DIR / f"{name}.txt"
        out_path.write_text(build_prompt(name, master, locks), encoding="utf-8")
    print(f"Wrote {len(MANIFEST)} copy-ready prompt files to {PROMPTS_DIR.relative_to(ROOT)}/")
    return 0


def cmd_prompt(args: argparse.Namespace) -> int:
    master, locks = parse_gemini_md()
    name = args.name.removesuffix(".png").removesuffix(".mp4")
    prompt_text = build_prompt(name, master, locks)
    still_path = STILLS_DIR / f"{name}.png"
    if args.copy:
        if shutil.which("xclip"):
            subprocess.run(
                ["xclip", "-selection", "clipboard"],
                input=prompt_text.encode("utf-8"),
                check=True,
            )
            print(f"Copied prompt for '{name}' to clipboard.")
            print(f"Upload still: {still_path}")
            return 0
        print("xclip not found; printing prompt to stdout instead.", file=sys.stderr)
    sys.stdout.write(prompt_text)
    return 0


def probe_video(path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        str(path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(proc.stdout)


def parse_fps(rate_str: str) -> float:
    if "/" in rate_str:
        num, den = rate_str.split("/", 1)
        den_f = float(den)
        return float(num) / den_f if den_f else 0.0
    return float(rate_str)


def cmd_import(args: argparse.Namespace) -> int:
    src = Path(args.source).expanduser().resolve()
    if not src.is_file():
        raise SystemExit(f"Source file not found: {src}")

    name = args.name.removesuffix(".png").removesuffix(".mp4")
    if name not in MANIFEST_MAP:
        raise SystemExit(
            f"Unknown clip name '{name}'. Expected one of: {', '.join(MANIFEST_MAP)}"
        )

    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    dst = VIDEOS_DIR / f"{name}.mp4"

    info = probe_video(src)
    vstreams = [s for s in info.get("streams", []) if s.get("codec_type") == "video"]
    if not vstreams:
        raise SystemExit(f"No video stream found in {src}")

    w = int(vstreams[0].get("width", 0))
    h = int(vstreams[0].get("height", 0))

    vf_filters: list[str] = []
    if args.res == "1080p":
        vf_filters.append("scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black")
    elif args.res == "720p":
        vf_filters.append("scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:black")
    else:
        # "auto": preserve exact 1920x1080 or 1280x720; otherwise fit cleanly to 1280x720.
        if (w, h) not in {(1920, 1080), (1280, 720)}:
            vf_filters.append(
                "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:black"
            )

    cmd = [
        "ffmpeg",
        "-y",
    ]
    if args.start is not None:
        cmd.extend(["-ss", str(args.start)])
    if args.end is not None:
        cmd.extend(["-to", str(args.end)])
    cmd.extend([
        "-i",
        str(src),
        "-an",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-profile:v",
        "high",
        "-level",
        "4.1",
        "-crf",
        str(args.crf),
        "-preset",
        "medium",
        "-r",
        "30",
        "-fps_mode",
        "cfr",
        "-movflags",
        "+faststart",
    ])
    if vf_filters:
        cmd.extend(["-vf", ",".join(vf_filters)])
    cmd.append(str(dst))

    print(f"Normalizing {src.name} ({w}x{h}) -> {dst.relative_to(ROOT)} ...")
    subprocess.run(cmd, check=True)

    # Audit the newly imported file immediately.
    sync_catalog_js()
    issues = audit_single(dst)
    size_mb = dst.stat().st_size / (1024 * 1024)
    if issues:
        print(f"Imported with warnings ({size_mb:.2f} MB): {'; '.join(issues)}")
    else:
        print(f"OK: {dst.relative_to(ROOT)} ({size_mb:.2f} MB) passes all technical checks.")
    return 0


def sync_catalog_js() -> None:
    """Keep app/catalog.js videos list synchronized with app/media/videos/."""
    ids = [name for name, _ in MANIFEST]
    videos = [name for name in ids if (VIDEOS_DIR / f"{name}.mp4").is_file()]
    content = (
        '"use strict";\n'
        "self.HOLO_CATALOG = {\n"
        f"  ids: {json.dumps(ids)},\n"
        f"  videos: {json.dumps(videos)}\n"
        "};\n"
    )
    CATALOG_JS.write_text(content, encoding="utf-8")


def audit_single(path: Path) -> list[str]:
    issues: list[str] = []
    info = probe_video(path)
    streams = info.get("streams", [])
    vstreams = [s for s in streams if s.get("codec_type") == "video"]
    astreams = [s for s in streams if s.get("codec_type") == "audio"]

    if len(vstreams) != 1:
        issues.append(f"expected 1 video stream, got {len(vstreams)}")
        return issues
    if astreams:
        issues.append(f"has {len(astreams)} audio stream(s); must be silent/no audio")

    vs = vstreams[0]
    codec = vs.get("codec_name")
    pix_fmt = vs.get("pix_fmt")
    w = int(vs.get("width", 0))
    h = int(vs.get("height", 0))
    fps = parse_fps(vs.get("avg_frame_rate", "0/1"))
    r_fps = parse_fps(vs.get("r_frame_rate", "0/1"))
    dur = float(info.get("format", {}).get("duration", 0.0))

    if codec != "h264":
        issues.append(f"codec={codec} (want h264)")
    if pix_fmt != "yuv420p":
        issues.append(f"pix_fmt={pix_fmt} (want yuv420p)")
    if (w, h) not in {(1920, 1080), (1280, 720)}:
        issues.append(f"res={w}x{h} (want 1920x1080 or 1280x720)")
    if abs(fps - 30.0) > 0.2 or abs(fps - r_fps) > 0.2:
        issues.append(f"fps={fps:.2f}/{r_fps:.2f} (want 30 fps CFR)")
    if not (7.5 <= dur <= 8.5):
        issues.append(f"duration={dur:.2f}s (want ~8.0s)")
    return issues


def cmd_audit(_args: argparse.Namespace) -> int:
    present = 0
    ok_count = 0
    total_bytes = 0

    print(f"{'CLIP':<15} {'STATUS':<10} {'RES':<10} {'FPS':<6} {'DUR':<6} {'AUDIO':<6} {'SIZE':<8} NOTES")
    print("-" * 82)

    for name, _ in MANIFEST:
        still = STILLS_DIR / f"{name}.png"
        vid = VIDEOS_DIR / f"{name}.mp4"
        if not vid.is_file():
            still_note = "" if still.is_file() else "MISSING STILL!"
            print(f"{name:<15} {'MISSING':<10} {'-':<10} {'-':<6} {'-':<6} {'-':<6} {'-':<8} {still_note}")
            continue

        present += 1
        size = vid.stat().st_size
        total_bytes += size
        info = probe_video(vid)
        streams = info.get("streams", [])
        vs = next((s for s in streams if s.get("codec_type") == "video"), {})
        acount = sum(1 for s in streams if s.get("codec_type") == "audio")
        res = f"{vs.get('width', 0)}x{vs.get('height', 0)}"
        fps = parse_fps(vs.get("avg_frame_rate", "0/1"))
        dur = float(info.get("format", {}).get("duration", 0.0))
        issues = audit_single(vid)
        status = "OK" if not issues else "WARN"
        if not issues:
            ok_count += 1
        notes = "; ".join(issues) if issues else ""
        print(
            f"{name:<15} {status:<10} {res:<10} {fps:<6.1f} {dur:<6.2f} {acount:<6} "
            f"{size / (1024 * 1024):<7.2f}M {notes}"
        )

    # Flag unexpected files in videos dir (ignore .gitkeep).
    expected = {f"{name}.mp4" for name, _ in MANIFEST}
    extras = sorted(
        p.name for p in VIDEOS_DIR.iterdir()
        if p.is_file() and p.name != ".gitkeep" and p.name not in expected
    )

    print("-" * 82)
    print(
        f"Progress: {present}/{len(MANIFEST)} present, {ok_count}/{len(MANIFEST)} passing technical checks "
        f"(total size: {total_bytes / (1024 * 1024):.2f} MB)"
    )
    if extras:
        print(f"Unexpected files in {VIDEOS_DIR.relative_to(ROOT)}/: {', '.join(extras)}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Holotest video prompt, import, and audit helper.")
    sub = parser.add_subparsers(dest="command", required=True)

    p_prompts = sub.add_parser("prompts", help="Generate all 20 combined prompt .txt files in tools/prompts/.")
    p_prompts.set_defaults(func=cmd_prompts)

    p_prompt = sub.add_parser("prompt", help="Print or copy the exact combined prompt for one object.")
    p_prompt.add_argument("name", help="Object name, e.g. speeder01 or helmet02")
    p_prompt.add_argument("--copy", action="store_true", help="Copy prompt directly to clipboard via xclip")
    p_prompt.set_defaults(func=cmd_prompt)

    p_import = sub.add_parser("import", help="Normalize a downloaded MP4 with ffmpeg into app/media/videos/<name>.mp4.")
    p_import.add_argument("source", help="Path to downloaded MP4 file (e.g. ~/Downloads/video.mp4)")
    p_import.add_argument("name", help="Target object name, e.g. speeder01")
    p_import.add_argument(
        "--res",
        choices=["auto", "720p", "1080p"],
        default="auto",
        help="Output resolution (default: auto keeps 1080p or 720p, otherwise scales to 720p)",
    )
    p_import.add_argument("--crf", type=int, default=20, help="x264 CRF quality (default: 20)")
    p_import.add_argument("--start", type=float, default=None, help="Optional trim start time in seconds")
    p_import.add_argument("--end", type=float, default=None, help="Optional trim end time in seconds")
    p_import.set_defaults(func=cmd_import)

    p_audit = sub.add_parser("audit", help="Audit all 20 expected MP4 clips in app/media/videos/.")
    p_audit.set_defaults(func=cmd_audit)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
