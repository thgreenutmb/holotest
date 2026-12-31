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
    trivia.js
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

### Automatic development server (this workstation)

Holotest starts automatically at login and stays available independently of
Codex, Antigravity, and terminal windows. Use the same URL for every local test:

- Four-iPad sandbox: `http://localhost:8766/sandbox.html`
- Main app: `http://localhost:8766/`
- Contestant view: `http://localhost:8766/#/contestant`

HTML, CSS, JavaScript, and asset edits are read directly from `app/`; press
Ctrl+Shift+R in the browser to load them. Changes to
`tools/holotest_server.py` restart the server automatically. The service is
defined by `tools/holotest-autostart.service`, runs
`tools/holotest_dev_server.py`, and is also started when this VS Code workspace
opens through `.vscode/tasks.json`.

### Manual fallback

1. Extract the entire folder. Open `Holotest-VSCode-Handoff` as the VS Code folder (not just `app/`).
2. Open the Codex extension and use the prompt below.
3. To run the two-iPad local Wi-Fi server (Main iPad + Contestant iPads, with MP4 byte-range support and live response counts), run from the project root:

```bash
python3 tools/holotest_server.py --port 8000
```

It prints the exact LAN URLs to open on each iPad:
- Main iPad: `http://<your-lan-ip>:8000/` (opens on Contestant Onboarding first, then Training Archive with Scoreboard link)
- Test of Knowledge: `http://<your-lan-ip>:8000/#/trivia`
- Scoreboard: `http://<your-lan-ip>:8000/#/scoreboard`
- Contestant iPad(s): `http://<your-lan-ip>:8000/#/contestant`

On another computer, install Python 3, pull the desired revision, and run the
command above from the repository root. Keep that terminal open throughout the
session. Connect the computer and iPads to the same Wi-Fi network, allow Python
through the computer's firewall if prompted, and use the printed LAN IP address
on every iPad (not `localhost`). Some guest networks block device-to-device
connections. Open the main URL on the host iPad and the contestant URL on each
player's iPad. This HTTP connection is for the live local session; it does not
provide HTTPS PWA installation or prove offline operation on iPad.

The live roster, scores, and current round are stored in the server's memory.
Restarting or stopping the server clears them, so do not restart it during a
session. A browser refresh while the server remains running is different from
a server restart.

For standalone static preview without multi-device sync, `python3 -m http.server 8000 --directory app` also still works.

On Windows, use `py -m http.server 8000 --directory app` if `python3` is unavailable. In a local browser, open http://localhost:8000. To develop on a remote GB10 via VS Code SSH, use VS Code's Ports view to forward port 8000 to your computer.

## First Codex prompt

> Read AGENTS.md, PROJECT_SPEC.md, README.md and GEMINI.md, then inspect the existing code in app/. This is a portable handoff of a working iPad PWA prototype. Do not start over or rewrite the whole UI. Replace its simplistic procedural object renderer with the included 20 actual reference PNGs and an inline looping MP4 player that automatically uses matching clips when available. Use PNG fallbacks until I supply those clips. Preserve the interface, 20-object randomized no-repeat sequence, minimal controls, state persistence, standalone installation and landscape-first layout. Update offline caching and verify the behavior described in PROJECT_SPEC.md. Show me an implementation plan before making major architecture changes, then implement and test the result. Tell me exactly where to put the 20 MP4 files and how to run the PWA.

## Status

- Prize Auction: contestant pads now mirror both stages of the module briefing reliably. Auction bid stingers play on the Main iPad as a full-screen scene behind the compact host controls and hold on their final frame; the former oversized host stinger box has been removed.
- Contestant title frame: the **Jedi Evaluation Suite** artwork now renders as a full-bleed display background instead of a bordered image card, with the enrollment copy and control layered legibly over it in landscape and portrait layouts.
- Module completion screens: completion artwork now remains fully visible; the former opaque copy panel and full-screen shade are gone. Completion text is placed in an open area of each scene with a light or dark treatment chosen for that image, while the return control remains touch-friendly.
- Module briefings: each launcher module now opens with a cinematic instruction transition. The currently enrolled students' selected full-body avatars are assembled dynamically as a family portrait, then give way to a character-free module-specific instruction scene. Cantina Search uses its Observation Deck background and alternate pose set; Test of Knowledge uses its Archive Chamber background and research-themed pose set; Test of Serenity uses its moonlit Forest Sanctuary background and nature-focused pose set. Test of Emotion remains on the landing-terrace portrait while Module 5 is deferred. Small, peripheral speeders or starfighters add environmental detail without competing with the instructions. The transition scenes and transparent full-body avatar assets are cached for offline use.
- App shell & onboarding: opens directly on the **Evaluation Suite** (`#/`) on the Main iPad; the **Enroll students** button opens **Enroll Students** (`#/onboarding`). When contestants open `#/contestant` before enrolling, they see a title screen (with a placeholder frame for `app/media/contestant-title.png` until artwork is added) and an **Enroll →** button that opens the avatar enrollment screen. Once set up, the **Training Archive** main page (`#/`) shows the module launcher plus a **Scoreboard** link (with live contestant count) and **Enroll students** link.
- Scoreboard (`#/scoreboard`): live-ranked leaderboard tracking contestant credits (starting at 10,000) with larger text, each player's avatar, name, current score, and previous-round delta (e.g., `+100` in smaller text when non-zero). Awards 10,000 credits per correct Padawan Identification answer and 1,000 credits plus the wager per correct Test of Knowledge answer, with a fastest-correct bonus, tracks current/best winning streaks, animates score deltas, and distinguishes wager wins and losses. Winner intros use the contestant's selected avatar with ten verified MP4 stingers and still-image fallbacks for reduced motion or video errors. The scoreboard's **Group portrait** action assembles the current roster's chosen avatars into a downloadable 1920×1080 PNG, so avatar choices do not need to be known in advance.
- Four-iPad sandbox (`/sandbox.html`): a full-screen 2×2 test bench showing the real Main iPad plus three equally sized, synchronized contestant iPads. It runs the same app screens and interactions as the physical devices while keeping contestants, rounds, wagers, and scores isolated from the live roster. Its test session now persists across reloads like the real app; use **Reset demo** when an intentionally clean onboarding run is needed. Quick Main-view switches remain available for focused testing.
- Legibility: app-wide supporting text, labels, metadata, and controls are larger while preserving the understated identification-tablet design and iPad layouts. The same shared UI appears in the real app and sandbox frames.
- Avatar selection: contestant pads show large horizontally scrollable avatar cards. Tapping a card opens its stinger preview with **Back** and **Choose this avatar** controls. Confirmed choices are announced on the Main iPad as ordered full-screen stingers, including when several players confirm together; tapping a roster or scoreboard portrait replays that player's stinger. The ten supplied stingers are individually trimmed and gently accelerated to approximately five seconds; their untouched 10-second imports are retained in `app/media/avatar-videos/archive/original-10s/`.
- Enrollment: players enroll from their own contestant iPads; the Main iPad no longer contains manual student-entry or avatar controls. Each avatar is assigned to Jake, Lauren, Tim, Gaylynn, or Hazel, so confirming it fills the matching name automatically before enrollment. Contestant headers say **Enrollment** and no longer include an Archive button.
- Padawan Identification: converted from the procedural Canvas prototype to the local video/still media player (`app/catalog.js` + `app/app.js`), with the two-step tap flow: opens on **"Make your selection"** (showing the live `Responses · N` counter when connected to `tools/holotest_server.py`), tap anywhere (or press Space/ArrowRight/Enter) to reveal the current object's looping MP4 (when available) or matching PNG still without displaying contestant choices or scores, tap again to advance to the next randomized object and return to **"Make your selection"**. Resets via `↻` or `R`, persists sequence and phase in `localStorage`, and caches the app shell, all 20 stills, `trivia.js`, and available videos in `app/sw.js` (`holotest-v9`, bypassing `/api/`) with byte-range (`206`) support for offline playback.
- Test of Knowledge (`#/trivia`): three-step tap-to-progress knowledge module (`app/trivia.js` + `app/app.js`) with 40 questions across 4 difficulty tiers (`easy`, `medium`, `difficult`, `extreme`). Before each question, Main opens on **Place Your Bets** while Contestant Pads (`#/contestant`) display the live scoreboard and let players lock in an optional additional credit bet (up to 20% of their current credits). If the current leader places an additional bet, Main automatically draws an **Extreme** question to help keep scores close; otherwise it rotates through Easy, Medium, and Difficult questions without repeats. Tap anywhere (or press Space/ArrowRight/Enter) on Main to show the question (with A–D choices appearing on Contestant Pads), tap again to reveal the correct answer and score the round (`+1,000 + bet` for correct answers, plus a 25% bonus for the fastest correct response; wrong answers subtract **only** the additional bet, never credits when no extra bet was placed), and tap again to advance to the next pre-round betting screen. Persists decks and phase in `localStorage` and resets via `↻` or `R`. Edit `app/trivia.js` to customize or replace questions.
- Test of Knowledge artwork: `app/media/trivia/` contains a question-ID-matched image for all 40 live `app/trivia.js` questions and all 50 questions in the alternate `app/trivia.json` draft (60 unique IDs total). The completed review is wired through `app/trivia-images.js`: approved images appear only at their selected question or answer phase, while rejected images remain hidden. The former question image `e03` is reserved for the Module 3 **Star Wars Trials** title lockup. `app/media/trivia/SOURCES.md` records the official Star Wars Databank pages used for newly downloaded images and identifies the pre-existing files whose sources were not recorded.
- Trivia image review: open `http://localhost:8766/trivia-image-review.html` to review all 60 unique question/image pairs. Yes/No approval and question/answer placement choices save in browser storage; use **Export JSON** to download the complete decision record.
- Contestant Pad (`#/contestant`): links to `tools/holotest_server.py` over local Wi-Fi. Prompts contestants to enter their name to join the roster automatically, displays their name and live credit total in the header, automatically adapts to the active module on Main—showing the 4 Holotest categories (**Speeder**, **Stormtrooper**, **Saber**, **Starfighter**) during Padawan Identification or the current question's multiple-choice answers (A–D) during Test of Knowledge—submits the response to increment main's response counter, and displays **"Wait"** until main advances to the next prompt round.
- Contestant wait state: the holding screen now fills the pad with the cinematic landing-terrace environment, using a restrained vignette and compact status treatment so the wait message remains legible without returning to a generic dark panel.
- Cantina Search: portrait-to-crowd visual identification game using original cinematic assets. The Veyruun briefing now uses a silent looping crowd clip, with the original portrait retained for reduced-motion and playback fallback. Players memorize the Veyruun visitor, tap the matching creature in the cantina, receive retry feedback for misses, or reveal the answer when needed.
- Test of Serenity: seven timed focus rounds now use round-specific full-screen environments on both the Main and Contestant views. Rounds 1–3 use serene lake, forest, and desert stills; rounds 4–7 use silent looping canal-city, cliffside-city, night-market, and orbital-concourse videos with matching still fallbacks. Reduced-motion mode automatically keeps the still fallback, and all Serenity media is cached for offline use.
- Production media: open `http://localhost:8766/production-media-queue.html` for the focused Media Studio. It hides completed work automatically and now contains only the remaining priority module-briefing loops plus optional scoreboard loops, with separate copy-ready Gemini image and video prompts. Veyruun crowd animation jobs were removed because Gemini does not preserve that target reliably; completion bridges were also dropped as low-value polish because their still fallbacks already work. The carbon long-range and gold-chrome escort landings, Desert Waystation, Forest Sanctuary, and Champion Standings downloads are imported as silent H.264 MP4s. Forest Sanctuary plays behind the Serenity briefing; Champion Standings is selected automatically by the live scoreboard. Desert Waystation is retained in its intended transition slot but is not forced into an unrelated live module.
- Starfighter environments: the Force Sensitivity, Test of Intelligence, and Test of Emotion briefings use the integrated carbon interceptor, carbon long-range fighter, and gold-chrome escort landing-pad scenes respectively. Each automatically attempts its matching MP4 when supplied and retains the integrated PNG as the reduced-motion and missing-video fallback.
- Cantina Search environments: six additional high-density search scenes cover customs, a food market, an orbital lounge, a desert festival, a droid bazaar, and a rainy transit station. Veyruun is matched to the approved portrait and kept small in the crowd; Hazel and Gaylynn appear as peripheral distractors in selected scenes rather than featured characters. Open **Cantina Search**, select **Scenes**, then use scenes 14–19 to tap Veyruun's center and adjust the target radius; selections save automatically without disturbing previously processed scenes.
- Presentation enhancements: the contestant enrollment title now uses finished cinematic artwork, the scoreboard selects a subtle standard/close-contest/champion still background (and automatically uses a matching MP4 when supplied), five module-completion stills provide end-of-cycle screens, and selected stills use restrained reduced-motion-aware parallax.
- Assets: all 20 approved PNGs are present and named consistently. Helmet #2 is the replacement.
- Player avatars: each player has two selectable square portraits named `<name>01.png` and `<name>02.png` in `app/media/avatars/`; the available choices and current selections are defined in `app/media/avatars/choices.json`. Ten matching image-to-video winner-transition prompts are in `tools/prompts/avatar-transitions/`; generated clips should use the same basenames with the `.mp4` extension. Retired and rejected variants are retained under `app/media/avatars/archive/`. The choices and winner videos are not yet wired into the contestant or scoreboard interface.
- Avatar transition samples: open `http://localhost:8000/transition-samples.html` while serving `app/` to compare five still-image-only treatments: character entrance, impact drop, holographic materialization, scoreboard leader promotion, and champion finale. This is an isolated concept page and is not connected to live game scoring.
- Avatar video companion: use the automatic server and open `http://localhost:8766/avatar-video-queue.html`. All ten MP4 winner stingers are imported, shortened to approximately five seconds, and verified. Selecting an imported avatar plays its current stinger inline with standard playback controls; missing or failed videos fall back to the full-body reference image. The queue can switch between identity-locked winner-stinger prompts and ten distinct full-body taekwondo action prompts. It also provides a one-click **Copy prompt + open Gemini** action, a persistent five-hour reset countdown, optional browser notifications, and verified import status. Gemini upload and Generate remain manual. Import downloaded winner stingers with `python3 tools/avatar_videos.py import <download.mp4> <avatar-name>`; make a reversible timing edit with `python3 tools/avatar_videos.py edit <avatar-name> --start <seconds> --end <seconds> --speed <1.0-1.25>`.
- Videos: all 20 object clips are imported and normalized in `app/media/videos/`. The carbon-interceptor landing pad, orbital shipyard briefing, and Veyruun reference clip are also imported as silent H.264 MP4s with still fallbacks. Import additional object clips with `python3 tools/holotest_videos.py import <file.mp4> <name>` (which also syncs `app/catalog.js`).
- Hosting: not required for desktop localhost development. For installation on a physical iPad, use HTTPS and validate media/offline operation in Safari. No account or backend is needed in the app.
- The source snapshot includes no site credentials or platform-specific hosting metadata.
