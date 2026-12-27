---
name: holotest-ops
description: Access, troubleshoot, and verify the automatically managed Holotest PWA, multi-iPad server, avatar stinger queue, canonical port, and media import workflows in this repository. Use for Holotest availability, local URLs, stale-browser issues, service conflicts, queue failures, stinger imports, or routine app verification; not for unrelated repositories.
---

# Holotest operations

Operate from the repository root, `/home/tgreen/WARS`. Read `AGENTS.md`; read `PROJECT_SPEC.md` and `README.md` before substantive app changes.

## Canonical development server

The single normal development origin is port `8766`. It is managed by the enabled
user service `holotest-autostart.service`, which runs the repository-owned
`tools/holotest_dev_server.py`. The supervisor keeps the full server alive and
restarts it when `tools/holotest_server.py` changes.

Do not start `holotest_server.py` or `python3 -m http.server` in a terminal for
normal work. Do not probe several ports and select the first response. Those
patterns create competing processes and make the browser test a different
runtime from the one an agent inspected.

At the beginning of operational work:

1. Check `holotest-autostart.service` and
   `http://127.0.0.1:8766/api/avatar-video-jobs`.
2. A healthy instance is owned by the service and returns JSON with exactly 10
   jobs. A listening socket alone is not proof.
3. If the service is inactive, start it with `systemctl --user start
   holotest-autostart.service`, then verify the API.
4. If port `8766` is occupied but the service/API check fails, identify the
   process. Never kill or replace it without authorization for that exact
   process.

Use another port only for an explicitly requested isolated test. Report it as a
temporary test origin and do not present it as the normal app. Stop only the
temporary process started for that test.

If sandbox networking blocks localhost or service inspection, repeat the
localhost-only check with the required permission rather than substituting a
server or port.

## Verify and report URLs

Verify the canonical server:

```bash
systemctl --user --no-pager --full status holotest-autostart.service
curl -fsS http://127.0.0.1:8766/
curl -fsS http://127.0.0.1:8766/api/avatar-video-jobs
```

The queue API must return JSON containing exactly 10 jobs. Use these stable URLs:

- Main: `http://localhost:8766/`
- Stinger queue: `http://localhost:8766/avatar-video-queue.html`
- Lighting review: `http://localhost:8766/avatar-lighting-review.html`
- Transition samples: `http://localhost:8766/transition-samples.html`
- Scoreboard: `http://localhost:8766/#/scoreboard`
- Contestant: `http://localhost:8766/#/contestant`
- Sandbox: `http://localhost:8766/sandbox.html`

For a remote VS Code session, forward port `8766`. For physical iPads on the
same network, use the workstation's LAN address with port `8766`.

## Refresh and stale-content diagnosis

For ordinary `app/` HTML, CSS, and JavaScript edits, keep the browser on the
canonical origin and use Ctrl+Shift+R. Do not restart the server. The full server
sends `no-store` for app code, and localhost/sandbox sessions unregister service
workers.

For `tools/holotest_server.py` edits, the supervisor should restart its child
automatically. Verify the child PID changed and the canonical API recovered
before reporting success; do not ask the user to run a command.

Physical iPads use the service worker for offline behavior. App code is
network-first, but same-named PNG and MP4 assets remain cache-first. When a media
file is replaced under the same URL, bump the cache name in `app/sw.js` or clear
that site's Safari data before diagnosing the source edit as missing.

When a refresh still looks stale, compare these layers in order:

1. Confirm the expected source file contains the change.
2. Confirm port `8766` is owned by the automatic service and serves that file.
3. Confirm the browser URL uses the same host and port.
4. Check service-worker/media cache state.

Do not claim a browser or iPad received a change merely because source checks,
API checks, or a headless test passed.

## Avatar stinger workflow

The working UI is `avatar-video-queue.html` served by the full server. It supplies current full-body references and prompts. Gemini upload and generation remain manual.

After downloading a generated MP4, normalize, validate, and import it with:

```bash
python3 tools/avatar_videos.py import /path/to/download.mp4 AVATAR_ID
```

Use `--replace` only when the user intentionally approves replacing an existing imported stinger. Review status with:

```bash
python3 tools/avatar_videos.py list
python3 tools/avatar_videos.py audit
```

Avatar IDs are `jake01`, `jake02`, `lauren01`, `lauren02`, `tim01`, `tim02`, `gaylynn01`, `gaylynn02`, `hazel01`, and `hazel02`.

## Object video workflow

Import supplied object clips with:

```bash
python3 tools/holotest_videos.py import /path/to/download.mp4 OBJECT_ID
```

Never fabricate missing clips. Preserve static reference-image fallback behavior.

## Checks after changes

Run checks proportional to the files changed:

```bash
node --check app/app.js
node --check app/sw.js
node --check app/avatar-video-queue.js
python3 -m py_compile tools/holotest_server.py tools/avatar_videos.py
git diff --check
```

For UI changes, serve with the full server and inspect the actual route in Chromium at a desktop and iPad-sized viewport. Do not claim physical-iPad, Safari, or offline verification unless it was actually performed.

## Operational boundaries

- Preserve the vanilla HTML/CSS/JS implementation and offline-first design.
- Keep relative, lowercase asset URLs under `app/`.
- Keep port `8766` as the normal development origin; do not create parallel
  Holotest servers as a workaround.
- Do not kill a process occupying a port unless the user authorizes that exact action.
- Stop only test server sessions started for the current review; leave user-started servers running.
- Do not publish, expose, or widen network visibility without explicit authorization.
