# Avatar victory videos

Import generated clips here with:

```bash
python3 tools/avatar_videos.py import /path/to/download.mp4 jake01
```

The importer writes `<name>.mp4` only after normalization and validation succeed.
`manifest.json` is generated atomically and records each completed clip's source
and saved frame counts, duration, output properties, and SHA-256 fingerprint.
Winner stingers may be 4–10 seconds long, accommodating Gemini's standard
10-second exports without trimming the supplied animation.
