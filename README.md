# Jedi Training Archive

This folder contains a small, offline-capable iPad PWA for a growing collection of Jedi training modules. It opens on a module launcher; the original Holotest is available as **Padawan Identification**.

## What's included

```text
Holotest-VSCode-Handoff/
  AGENTS.md                  Persistent project instructions for Codex
  PROJECT_SPEC.md            Final requirements and acceptance criteria
  GEMINI.md                  Video-generation prompt and naming rules
  README.md                  Setup, status and initial Codex prompt
  app/                       Working static PWA prototype
    index.html
    app.js
    catalog.js
    models.js
    style.css
    manifest.webmanifest
    sw.js
    icon-192.png
    icon-512.png
    media/
      stills/                20 final 16:9 reference PNGs (revised helmet02)
      videos/                6 normalized H.264 MP4 loops (speeder01–03, helmet01–03)
```

## Start

1. Extract the entire folder. Open `Holotest-VSCode-Handoff` as the VS Code folder (not just `app/`).
2. Open the Codex extension and use the prompt below.
3. To run the two-iPad local Wi-Fi server (Main iPad + Contestant iPads, with MP4 byte-range support and live response counts), run from the project root:

```bash
python3 tools/holotest_server.py --port 8000
```

It prints the exact LAN URLs to open on each iPad:
- Main iPad: `http://<your-lan-ip>:8000/` (opens on Contestant Onboarding first, then Training Archive with Scoreboard link)
- Scoreboard: `http://<your-lan-ip>:8000/#/scoreboard`
- Contestant iPad(s): `http://<your-lan-ip>:8000/#/contestant`

For standalone static preview without multi-device sync, `python3 -m http.server 8000 --directory app` also still works.

On Windows, use `py -m http.server 8000 --directory app` if `python3` is unavailable. In a local browser, open http://localhost:8000. To develop on a remote GB10 via VS Code SSH, use VS Code's Ports view to forward port 8000 to your computer.

## First Codex prompt

> Read AGENTS.md, PROJECT_SPEC.md, README.md and GEMINI.md, then inspect the existing code in app/. This is a portable handoff of a working iPad PWA prototype. Do not start over or rewrite the whole UI. Replace its simplistic procedural object renderer with the included 20 actual reference PNGs and an inline looping MP4 player that automatically uses matching clips when available. Use PNG fallbacks until I supply those clips. Preserve the interface, 20-object randomized no-repeat sequence, minimal controls, state persistence, standalone installation and landscape-first layout. Update offline caching and verify the behavior described in PROJECT_SPEC.md. Show me an implementation plan before making major architecture changes, then implement and test the result. Tell me exactly where to put the 20 MP4 files and how to run the PWA.

## Status

- App shell & onboarding: opens on **Set Up Contestants** (`#/onboarding`) until contestants are set up (or skipped). Contestants can type their name on `#/contestant` to join the roster automatically over LAN, or the host can add/remove contestants manually. Once set up, the **Training Archive** main page (`#/`) shows the module launcher plus a **Scoreboard** link (with live contestant count) and **Manage contestants** link.
- Scoreboard (`#/scoreboard`): live-ranked leaderboard tracking contestant credits (starting at 0). Automatically awards **+100 credits** per correct Padawan Identification answer when main reveals an object, and provides manual `-100`, `-50`, `+50`, `+100` controls for Cantina Search or instructor bonuses, plus **Reset credits** and **New session** actions.
- Padawan Identification: converted from the procedural Canvas prototype to the local video/still media player (`app/catalog.js` + `app/app.js`), with the two-step tap flow: opens on **"Make your selection"** (showing the live `Responses · N` counter when connected to `tools/holotest_server.py`), tap anywhere (or press Space/ArrowRight/Enter) to reveal the current object's looping MP4 (when available) or matching PNG still without displaying contestant choices or scores, tap again to advance to the next randomized object and return to **"Make your selection"**. Resets via `↻` or `R`, persists sequence and phase in `localStorage`, and caches the app shell, all 20 stills, and available videos in `app/sw.js` (`holotest-v8`, bypassing `/api/`) with byte-range (`206`) support for offline playback.
- Contestant Pad (`#/contestant`): links to `tools/holotest_server.py` over local Wi-Fi. Prompts contestants to enter their name to join the roster automatically, displays their name and live credit total in the header, shows the 4 choices (**Speeder**, **Stormtrooper**, **Saber**, **Starfighter**) whenever main is on **"Make your selection"**, submits the response to increment main's response counter, and displays **"Wait"** until main advances to the next **"Make your selection"** round.
- Cantina Search: portrait-to-crowd visual identification game using two original cinematic assets. Players memorize the Veyruun visitor, tap the matching creature in the cantina, receive retry feedback for misses, or reveal the answer when needed.
- Assets: all 20 approved PNGs are present and named consistently. Helmet #2 is the replacement.
- Videos: 6/20 clips are imported and normalized in `app/media/videos/` (`speeder01.mp4`–`speeder03.mp4`, `helmet01.mp4`–`helmet03.mp4`); the remaining 14 objects fall back cleanly to their matching PNG stills with no console errors. Import additional clips with `python3 tools/holotest_videos.py import <file.mp4> <name>` (which also syncs `app/catalog.js`).
- Hosting: not required for desktop localhost development. For installation on a physical iPad, use HTTPS and validate media/offline operation in Safari. No account or backend is needed in the app.
- The source snapshot includes no site credentials or platform-specific hosting metadata.
