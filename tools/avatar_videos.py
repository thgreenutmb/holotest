#!/usr/bin/env python3
"""Queue, import, and audit player-avatar victory videos.

The PNG portraits and prompt files are the inputs. Imported MP4s and the atomic
manifest in app/media/avatar-videos/ are the durable completion checkpoint.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AVATARS_DIR = ROOT / "app" / "media" / "avatars"
PROMPTS_DIR = ROOT / "tools" / "prompts" / "avatar-transitions"
VIDEOS_DIR = ROOT / "app" / "media" / "avatar-videos"
ORIGINALS_DIR = VIDEOS_DIR / "archive" / "original-10s"
CHOICES_PATH = AVATARS_DIR / "choices.json"
MANIFEST_PATH = VIDEOS_DIR / "manifest.json"
SCHEMA_VERSION = 1


def load_jobs() -> list[dict]:
    data = json.loads(CHOICES_PATH.read_text(encoding="utf-8"))
    jobs: list[dict] = []
    for player, config in data["players"].items():
        for choice in config["choices"]:
            name = Path(choice["file"]).stem
            jobs.append({
                "name": name,
                "player": player.title(),
                "label": choice["label"],
                "image": AVATARS_DIR / f"{name}.png",
                "prompt": PROMPTS_DIR / f"{name}.txt",
                "video": VIDEOS_DIR / f"{name}.mp4",
            })
    return jobs


def job_map() -> dict[str, dict]:
    return {job["name"]: job for job in load_jobs()}


def probe_video(path: Path) -> dict:
    if not shutil.which("ffprobe"):
        raise SystemExit("ffprobe is required but was not found on PATH")
    proc = subprocess.run(
        ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def parse_fps(rate: str) -> float:
    if "/" in rate:
        numerator, denominator = rate.split("/", 1)
        den = float(denominator)
        return float(numerator) / den if den else 0.0
    return float(rate)


def inspect_video(path: Path) -> dict:
    info = probe_video(path)
    streams = info.get("streams", [])
    videos = [stream for stream in streams if stream.get("codec_type") == "video"]
    audios = [stream for stream in streams if stream.get("codec_type") == "audio"]
    if len(videos) != 1:
        raise ValueError(f"expected exactly one video stream, found {len(videos)}")
    stream = videos[0]
    duration = float(info.get("format", {}).get("duration", 0.0) or 0.0)
    return {
        "codec": stream.get("codec_name", ""),
        "pixelFormat": stream.get("pix_fmt", ""),
        "width": int(stream.get("width", 0) or 0),
        "height": int(stream.get("height", 0) or 0),
        "fps": parse_fps(stream.get("avg_frame_rate", "0/1")),
        "duration": duration,
        "audioStreams": len(audios),
        "frames": int(stream.get("nb_frames", 0) or round(duration * parse_fps(stream.get("avg_frame_rate", "0/1")))),
        "bytes": path.stat().st_size,
    }


def audit_details(details: dict) -> list[str]:
    issues: list[str] = []
    if details["codec"] != "h264":
        issues.append(f"codec={details['codec']} (want h264)")
    if details["pixelFormat"] != "yuv420p":
        issues.append(f"pixel format={details['pixelFormat']} (want yuv420p)")
    if (details["width"], details["height"]) not in {(1280, 720), (1920, 1080)}:
        issues.append(f"resolution={details['width']}x{details['height']} (want 1280x720 or 1920x1080)")
    if abs(details["fps"] - 30.0) > 0.2:
        issues.append(f"fps={details['fps']:.2f} (want 30 CFR)")
    if details["audioStreams"]:
        issues.append("audio track present (want silent video)")
    if not 3.5 <= details["duration"] <= 10.5:
        issues.append(f"duration={details['duration']:.2f}s (want 4–10 seconds)")
    return issues


def load_manifest() -> dict:
    if not MANIFEST_PATH.is_file():
        return {"schemaVersion": SCHEMA_VERSION, "videos": {}}
    try:
        data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"schemaVersion": SCHEMA_VERSION, "videos": {}}
    if data.get("schemaVersion") != SCHEMA_VERSION or not isinstance(data.get("videos"), dict):
        return {"schemaVersion": SCHEMA_VERSION, "videos": {}}
    return data


def write_manifest(data: dict) -> None:
    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix="manifest-", suffix=".json.tmp", dir=VIDEOS_DIR)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle, indent=2, sort_keys=True)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, MANIFEST_PATH)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def cmd_list(_args: argparse.Namespace) -> int:
    manifest = load_manifest()
    fallbacks = manifest.get("fallbacks", {})
    print(f"{'JOB':<12} {'PLAYER':<10} {'STATUS':<10} DESCRIPTION")
    print("-" * 68)
    for job in load_jobs():
        fallback = fallbacks.get(job["name"], {}) if isinstance(fallbacks, dict) else {}
        status = "IMPORTED" if job["video"].is_file() else ("FALLBACK" if fallback.get("verified") is True else "PENDING")
        print(f"{job['name']:<12} {job['player']:<10} {status:<10} {job['label']}")
    return 0


def cmd_prompt(args: argparse.Namespace) -> int:
    job = job_map().get(args.name)
    if not job:
        raise SystemExit(f"Unknown avatar name: {args.name}")
    text = job["prompt"].read_text(encoding="utf-8")
    if args.copy and shutil.which("xclip"):
        subprocess.run(["xclip", "-selection", "clipboard"], input=text.encode("utf-8"), check=True)
        print(f"Copied {args.name} prompt. Upload {job['image']}")
    else:
        if args.copy:
            print("xclip was not found; printing the prompt instead.", file=sys.stderr)
        sys.stdout.write(text)
    return 0


def cmd_import(args: argparse.Namespace) -> int:
    jobs = job_map()
    job = jobs.get(args.name)
    if not job:
        raise SystemExit(f"Unknown avatar name: {args.name}")
    source = Path(args.source).expanduser().resolve()
    if not source.is_file():
        raise SystemExit(f"Source file not found: {source}")
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required but was not found on PATH")

    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    destination = job["video"]
    if destination.exists() and not args.replace:
        raise SystemExit(f"Refusing to replace completed job {args.name}; pass --replace intentionally")

    source_details = inspect_video(source)
    target_size = "1920:1080" if args.resolution == "1080p" else "1280:720"
    fd, temp_name = tempfile.mkstemp(prefix=f"{args.name}-", suffix=".mp4.tmp", dir=VIDEOS_DIR)
    os.close(fd)
    temp_path = Path(temp_name)
    try:
        command = [
            "ffmpeg", "-hide_banner", "-loglevel", "warning", "-y", "-i", str(source), "-an",
            "-vf", f"scale={target_size}:force_original_aspect_ratio=decrease,pad={target_size}:(ow-iw)/2:(oh-ih)/2:black",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1",
            "-crf", str(args.crf), "-preset", "medium", "-r", "30", "-fps_mode", "cfr",
            "-movflags", "+faststart", "-f", "mp4", str(temp_path),
        ]
        subprocess.run(command, check=True)
        saved_details = inspect_video(temp_path)
        issues = audit_details(saved_details)
        if issues:
            raise SystemExit("Imported clip failed validation: " + "; ".join(issues))
        os.replace(temp_path, destination)

        manifest = load_manifest()
        manifest["videos"][args.name] = {
            "file": destination.name,
            "importedAt": datetime.now(timezone.utc).isoformat(),
            "sourceFile": source.name,
            "sourceFrames": source_details["frames"],
            "savedFrames": saved_details["frames"],
            "savedDuration": round(saved_details["duration"], 4),
            "savedResolution": f"{saved_details['width']}x{saved_details['height']}",
            "savedBytes": saved_details["bytes"],
            "sha256": sha256(destination),
            "encoder": "libx264",
            "verified": True,
        }
        write_manifest(manifest)
        try:
            display_path = destination.relative_to(ROOT)
        except ValueError:
            display_path = destination
        print(f"Imported and verified {display_path}")
        print(f"Frames: source {source_details['frames']}, saved {saved_details['frames']}; duration {saved_details['duration']:.2f}s")
    finally:
        if temp_path.exists():
            temp_path.unlink()
    return 0


def cmd_edit(args: argparse.Namespace) -> int:
    """Create a shorter stinger while preserving its originally imported clip."""
    job = job_map().get(args.name)
    if not job:
        raise SystemExit(f"Unknown avatar name: {args.name}")
    destination = job["video"]
    if not destination.is_file():
        raise SystemExit(f"Imported clip not found: {destination}")
    if args.end <= args.start:
        raise SystemExit("--end must be later than --start")
    if not 1.0 <= args.speed <= 1.25:
        raise SystemExit("--speed must be between 1.0 and 1.25")

    ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
    original = ORIGINALS_DIR / destination.name
    if not original.exists():
        shutil.copy2(destination, original)

    original_details = inspect_video(original)
    if args.end > original_details["duration"] + 0.02:
        raise SystemExit(f"--end exceeds original duration ({original_details['duration']:.2f}s)")

    fd, temp_name = tempfile.mkstemp(prefix=f"{args.name}-edit-", suffix=".mp4.tmp", dir=VIDEOS_DIR)
    os.close(fd)
    temp_path = Path(temp_name)
    try:
        video_filter = (
            f"trim=start={args.start}:end={args.end},"
            f"setpts=(PTS-STARTPTS)/{args.speed},fps=30,format=yuv420p"
        )
        command = [
            "ffmpeg", "-hide_banner", "-loglevel", "warning", "-y", "-i", str(original), "-an",
            "-vf", video_filter,
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1",
            "-crf", str(args.crf), "-preset", "medium", "-r", "30", "-fps_mode", "cfr",
            "-movflags", "+faststart", "-f", "mp4", str(temp_path),
        ]
        subprocess.run(command, check=True)
        saved_details = inspect_video(temp_path)
        issues = audit_details(saved_details)
        if issues:
            raise SystemExit("Edited clip failed validation: " + "; ".join(issues))
        os.replace(temp_path, destination)

        manifest = load_manifest()
        record = manifest["videos"].get(args.name, {})
        record.update({
            "file": destination.name,
            "editedAt": datetime.now(timezone.utc).isoformat(),
            "originalFile": str(original.relative_to(ROOT)),
            "originalDuration": round(original_details["duration"], 4),
            "trimStart": args.start,
            "trimEnd": args.end,
            "playbackSpeed": args.speed,
            "savedFrames": saved_details["frames"],
            "savedDuration": round(saved_details["duration"], 4),
            "savedResolution": f"{saved_details['width']}x{saved_details['height']}",
            "savedBytes": saved_details["bytes"],
            "sha256": sha256(destination),
            "encoder": "libx264",
            "verified": True,
        })
        manifest["videos"][args.name] = record
        write_manifest(manifest)
        print(
            f"Edited {args.name}: {args.start:.2f}–{args.end:.2f}s at {args.speed:.2f}x "
            f"→ {saved_details['duration']:.2f}s"
        )
    finally:
        if temp_path.exists():
            temp_path.unlink()
    return 0


def cmd_audit(_args: argparse.Namespace) -> int:
    manifest = load_manifest()
    fallbacks = manifest.get("fallbacks", {})
    failures = 0
    for job in load_jobs():
        if not job["video"].is_file():
            fallback = fallbacks.get(job["name"], {}) if isinstance(fallbacks, dict) else {}
            fallback_file = ROOT / "app" / str(fallback.get("file", ""))
            if fallback.get("verified") is True and fallback.get("effect") == "leader-promotion" and fallback_file.is_file():
                print(f"{job['name']}: OK — Leader Promotion still fallback")
                continue
            print(f"{job['name']}: MISSING")
            continue
        try:
            details = inspect_video(job["video"])
            issues = audit_details(details)
            recorded = manifest["videos"].get(job["name"], {})
            if recorded.get("sha256") and recorded["sha256"] != sha256(job["video"]):
                issues.append("file fingerprint differs from manifest")
            if issues:
                failures += 1
                print(f"{job['name']}: WARN — {'; '.join(issues)}")
            else:
                print(f"{job['name']}: OK — {details['duration']:.2f}s, {details['width']}x{details['height']}, {details['frames']} frames")
        except (ValueError, subprocess.CalledProcessError) as exc:
            failures += 1
            print(f"{job['name']}: ERROR — {exc}")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Manage ten avatar victory-video jobs.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    list_parser = subparsers.add_parser("list", help="Show the durable ten-job queue.")
    list_parser.set_defaults(func=cmd_list)

    prompt_parser = subparsers.add_parser("prompt", help="Print or copy one job prompt.")
    prompt_parser.add_argument("name")
    prompt_parser.add_argument("--copy", action="store_true")
    prompt_parser.set_defaults(func=cmd_prompt)

    import_parser = subparsers.add_parser("import", help="Normalize and atomically import a downloaded MP4.")
    import_parser.add_argument("source")
    import_parser.add_argument("name")
    import_parser.add_argument("--resolution", choices=("720p", "1080p"), default="1080p")
    import_parser.add_argument("--crf", type=int, default=20)
    import_parser.add_argument("--replace", action="store_true")
    import_parser.set_defaults(func=cmd_import)

    edit_parser = subparsers.add_parser(help="Shorten an imported stinger without losing its original", name="edit")
    edit_parser.add_argument("name")
    edit_parser.add_argument("--start", type=float, required=True)
    edit_parser.add_argument("--end", type=float, required=True)
    edit_parser.add_argument("--speed", type=float, default=1.0)
    edit_parser.add_argument("--crf", type=int, default=18)
    edit_parser.set_defaults(func=cmd_edit)

    audit_parser = subparsers.add_parser("audit", help="Recheck every imported avatar video.")
    audit_parser.set_defaults(func=cmd_audit)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
