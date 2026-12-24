# Holotest — final product specification

## Objective
Build a minimal personal iPad progressive web app that looks like a science-fiction instructor's holographic identification tablet. The instructor sees one rotating object at a time; a prospective Padawan, who cannot see the screen, guesses the category. The instructor taps the screen for the next object. It is a playful prop, not a formal quiz or scoring system.

## Current state
- The initial published PWA (Jedi Holotest) was successfully deployed privately and its local browser preview tested.
- `app/` contains the original working static PWA source: `index.html`, `style.css`, `app.js`, `models.js`, `manifest.webmanifest`, `sw.js` and icons. The renderer currently uses simplistic procedural models in a Canvas. Tom rejected the geometry as too crude. Do not mistake that geometry for the final look; preserve the existing prop-like bezel and layout instead.
- `app/media/stills/` contains 20 final individual original reference PNGs generated and approved in the conversation. They feature delicate, near-see-through cyan-shifted emerald-green 3D technical blueprint surfaces with fine internal mechanical details, on pure black backgrounds. Helmet #2 is the revised version with an armored infantry shape (no motorcycle peak or wide goggle opening).
- **Video clips are not included.** Tom intends to animate the reference PNGs externally using Gemini. The animation prompt is in `GEMINI.md`.
- The next development step is converting the existing procedural rendering into a local clip player and using the supplied stills as fallbacks until the MP4 files arrive; no video generation or API integration is needed.

## Object library
Each category contains exactly 5 objects (20 total). Use these names in the asset manifest and filenames, but keep names and categories hidden from the test screen.

| Index | Speeder | Starfighter | Saber | Armored helmet |
| --- | --- | --- | --- | --- |
| 01 | Open hover cruiser | Four-wing interceptor | Single blade, ignited | Infantry patrol |
| 02 | Single-rider hover bike | Twin-fin interceptor | Ribbed emitter hilt, unlit | Revised scout armor |
| 03 | Urban hover skiff | Twin-boom long-range fighter | Double-ended blade, ignited | Cold-weather armor |
| 04 | Armored hover transport | Delta dart | Ornate hilt, unlit | Desert patrol armor |
| 05 | Tandem hover bike | Sleek escort fighter | Crossguard blade, ignited | Advanced assault armor |

Naming convention:
- `media/stills/speeder01.png` through `speeder05.png`.
- `media/stills/starfighter01.png` through `starfighter05.png`.
- `media/stills/saber01.png` through `saber05.png`.
- `media/stills/helmet01.png` through `helmet05.png`.
- Videos use the exact same base filenames in `media/videos/` with the `.mp4` extension.
- This handoff contains original PNG designs resembling classic space-opera categories, not reproductions of specific movie assets.

## Visual requirements
- Landscape-first full-screen iPad PWA; a dark metal bezel, dark black/near-black backdrop, muted cyan-green holographic outlines, soft scan lines and restrained glow. Avoid overly bright cartoons, chunky wireframes, busy decorative text or added overlays.
- High-quality reference object remains centered, with ample margins and a consistent scale. Preserve aspect ratio; use object-fit contain and no cropping. Videos should match the 16:9 stills; fit into the existing display without covering the controls. Use black behind the asset.
- No labels, filenames, categories, answers, quiz selections, score, menus or user accounts in the main view. The original restrained title, progress counter, subtle tap cue and reset button are acceptable.
- Aim for a smooth around-eight-second continuous turntable rotation as authored by the supplied clips. Do not rotate a still image in 2D as a substitute for actual 3D motion. A static fallback is acceptable until a clip exists.
- Muted and silent. No sound effects.
- On advance, use a brief subtle scan/flicker transition; avoid rapid flashes. Respect reduced-motion preferences.

## Behavior
1. Construct a catalog of the 20 canonical IDs.
2. Randomize each full 20-item round without replacement. At a round boundary, reshuffle and prevent the newly selected first item from equaling the previous last item.
3. Display one clip at a time in an inline, muted, looping HTML video element (`playsinline`). Handle autoplay failure gracefully—on next deliberate touch attempt playback. Do not open a full-screen native player.
4. Load a matching PNG in the same display when the MP4 clip does not exist, cannot play, or encounters an error. Use a reliable media manifest or equivalent local file detection; do not flood the console with failed requests. Show no placeholder labels over the object. During transition/preload, avoid a blank or stale screen.
5. Tap/click anywhere within the display or the unobtrusive next button to advance. Reset button reshuffles and starts at 01/20; if keyboard supported, Space / Right Arrow advances and R reshuffles. Avoid event bubbling causing double advancement.
6. Save current shuffled order and index in localStorage; validate on restore, recover from storage failures, and do not save answers.
7. Once all needed assets are successfully prepared online, operate without connectivity. An offline readiness indicator/action is allowed if unobtrusive and meaningfully needed; do not say ready until downloads succeed. App shell and reference PNGs must remain accessible even if some videos fail to download.

## PWA and hosting
- Retain the install manifest, icons and service worker; update them for the media player. Standalone display, landscape preference, relative paths, no external CDN dependencies. Browser orientation locking may vary; support a usable portrait fallback.
- Use static HTTPS hosting for the iPad installation. Localhost works for desktop development; a plain HTTP URL to a LAN server is not a substitute for HTTPS PWA installation on a physical iPad.
- Design for Safari/iPadOS restrictions. Use MP4 with widely supported H.264 video encoding and no audio stream, ideally 720p or 1080p. Keep videos a practical size. Preserve incoming clips rather than transforming them unless asked.
- Avoid failing the app-shell installation if a missing optional MP4 cannot be precached. Cache complete media responses, not partial 206 responses as if complete. If implementing offline video Range requests, handle byte ranges correctly from cached full responses; check that seeking/loop playback work. Cache Storage can be evicted, so physical-device testing is required.
- Existing private hosted prototype: https://jedi-holotest.valiantoasis32.chatgpt.site . This bundle is a portable source snapshot only; no proprietary hosting manifest, credentials, or backend are included. Future deployment choices are up to Tom.

## Acceptance criteria
- Current revised PNGs are all present and the app can display all 20.
- Zero repeats within a 20-object round; no immediate duplicate across rounds; reset and reload work.
- A valid MP4, when added to the matching name, continuously loops with no audio and no native fullscreen; a missing or invalid MP4 falls back to the correct PNG without a visible error.
- Object artwork uses the provided cyan-green translucent blueprint style, not procedural mesh art.
- Test controls work on a touchscreen and desktop, and object names never appear in the interface.
- Manifest and installable interface remain functional. After offline preparation, media playback may work without network; verify this explicitly where environment permits.
- No unnecessary packages, accounts, backend, analytics, or data transmission.

## Suggested implementation sequence
1. Inspect baseline source; serve and verify existing prototype.
2. Make a canonical 20-item catalog and replace renderer with still-first display plus video playback/fallback support while preserving existing interface.
3. Verify shuffle state, touch interactions and reset. Add a deterministic check of catalog and sequence if practical.
4. Update service worker for local asset caching and offline media handling, with graceful incomplete-video behavior.
5. Test desktop and iPad-sized responsive layout. When Tom supplies actual MP4s, test clips one at a time, then all 20; verify offline on iPad before claiming success.
