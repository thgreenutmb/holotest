# AGENTS.md — Holotest

## Working agreement
- Read `PROJECT_SPEC.md` before substantive app changes. Read `README.md` for local setup and the status of the handoff.
- This is a personal, one-off iPad PWA. Keep the implementation as small and maintainable as possible: vanilla HTML/CSS/JS, no paid services, accounts, external APIs, frameworks or backends unless Tom explicitly requests them.
- Preserve the design as an understated sci-fi identification tablet, not a standard quiz app. Preserve the existing interface and black background unless Tom requests a change.
- The approved PNGs in `app/media/stills/` are the authoritative object designs and visual style. Use them as assets, not just inspiration. Do not redraw them with the original procedural meshes or substitute downloaded models. They are original, detailed space-opera-inspired designs, not exact movie replicas. The revised `helmet02.png` replaces the motorcycle-like original.
- Only use the video files Tom provides. Do not fabricate missing clips, substitute unrelated clips, or claim that a reference image is an animated video. Prefer a static reference-image fallback for missing clips.
- Do not show object names or categories in the test UI. Keep controls minimal and touch-friendly, and ensure tap-anywhere advances the test.
- Maintain a no-repeat randomized sequence of 20 objects. Persist the current shuffle and position locally. Avoid repeats at the boundary of two rounds.
- No audio and no network requirement after successful offline preparation. No background music, sound effects or spoken cues.
- The app root served over HTTP(S) is `app/`; use relative URLs and lowercase stable asset filenames. Never put credentials in the project.

## Verification
- Serve the app locally rather than opening index.html with a file URL: `python3 -m http.server 8000 --directory app`.
- Run `node --check app/app.js` and `node --check app/sw.js` after JavaScript edits (plus any new JS modules where applicable). Keep checks lightweight.
- Confirm all five files per category, no repeats per deck, reshuffle behavior, tap/click, reset, and persistence on reload.
- Verify animation or still fallback for present/missing media, mobile layout, and caching behavior. Test Safari/iPad features on actual hardware when possible; explicitly document anything not tested. Do not claim physical-device or offline success solely from desktop preview.
- Update README with implementation status and instructions after meaningful changes. Do not widen deployment visibility or republish the original private site without user authorization.
