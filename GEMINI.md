# Gemini prompt for the 20 Holotest video loops

The PNGs in `app/media/stills/` are the final, authoritative object designs. Generate each video separately by uploading exactly one PNG to Gemini as the image-to-video reference, then paste the master prompt below. Do not ask Gemini to design or reinterpret the object.

Choose an 8-second, landscape 16:9 result when Gemini exposes those options. Generate one clip at a time so the source image and output filename cannot be confused.

## Copy-ready master prompt

```text
Create one silent, seamless 8-second 16:9 image-to-video clip using the uploaded PNG as the only visual and design reference.

SUBJECT AND DESIGN LOCK
The uploaded object is an approved final design, not concept art. Preserve its exact identity throughout the entire clip: silhouette, geometry, proportions, scale, symmetry or intentional asymmetry, surface openings, panels, edges, emitters, mechanical parts, fine internal structures, and every visible design detail. Treat the object as one rigid, physically consistent three-dimensional artifact. Do not redesign, simplify, beautify, repair, replace, reinterpret, or add to it. Do not make parts appear, disappear, bend, pulse, detach, multiply, melt, or change shape. Previously hidden sides revealed during rotation must look like plausible continuations of this exact same object, with stable construction from frame to frame.

HOLOGRAPHIC APPEARANCE LOCK
Preserve the uploaded image's delicate cyan-shifted emerald-green technical hologram appearance: translucent near-see-through surfaces, fine luminous contour lines, subtle internal mechanical detail, restrained glow, and dark-to-black transparent-looking areas. Maintain the same brightness, hue, contrast, line weight, and translucency throughout the rotation. Do not turn it into solid metal, opaque plastic, neon, fire, smoke, glass sculpture, a chunky wireframe, or a different hologram style. Do not introduce flicker, glitching, scan distortion, electrical arcs, particles, sparks, trails, bloom pulses, or changing illumination.

MOTION
The object floats motionless at the exact center of frame and performs one smooth, complete 360-degree turntable rotation around its own vertical axis. Begin in the exact pose shown in the uploaded PNG. Rotate at a perfectly constant angular speed: 45 degrees per second for exactly 8 seconds. End on the same orientation, position, scale, and appearance as the first frame. Rotation is the only motion. The object must not tilt, tumble, wobble, bob, orbit, translate, drift, breathe, flex, or move toward or away from the camera. Keep every component rigidly attached and synchronized with the same rotation.

CAMERA AND FRAMING LOCK
Use a completely fixed camera. No camera pan, tilt, roll, orbit, dolly, crane, shake, zoom, reframing, focus pull, lens change, cut, transition, or perspective shift. Preserve the source image's landscape framing and object scale. Keep the entire object visible at every angle with generous black margins on all sides. Never crop a blade, wing, antenna, handle, fin, helmet edge, or vehicle extremity. Keep the object's center at the same pixel position for the full clip.

BACKGROUND
Keep the background perfectly uniform pure black (#000000) in every frame. Do not add a floor, platform, pedestal, shadow, reflection, horizon, room, stars, nebula, fog, vignette, gradient, light source, environment, border, interface, text, caption, logo, watermark, or any other object. The background must not move, brighten, pulse, or reveal texture.

LOOP AND EDITING
Produce a single uninterrupted shot. The first and final frames must match visually so the clip can repeat without a visible jump. Do not fade in, fade out, dissolve, crossfade, freeze, reverse direction, slow down, accelerate, or hold on the first or final frame. Maintain constant motion through the loop boundary.

AUDIO
No dialogue, music, ambience, sound effects, or audio track.

OUTPUT INTENT
The result will play inline, muted, and continuously looping in an offline iPad PWA. Prioritize stable object identity, consistent geometry, clean black margins, restrained holographic detail, and a truly repeatable turntable motion over dramatic cinematic effects.

REJECT THE RESULT IF ANY OF THESE OCCUR
- The object changes design, silhouette, proportions, number of parts, or surface details.
- The camera moves or the object drifts, tilts, wobbles, changes size, or becomes cropped.
- The background is anything other than stable pure black.
- New scenery, particles, text, shadows, reflections, platforms, or extra objects appear.
- The holographic color, glow, transparency, or line detail changes noticeably.
- The rotation is incomplete, reverses, changes speed, or does not return to the starting pose.
- The beginning and end visibly jump when played back-to-back.
```

## Add one category-specific instruction

Append the appropriate paragraph below to the master prompt for the uploaded file.

### Speeders: `speeder01.png`–`speeder05.png`

```text
SPEEDER-SPECIFIC LOCK: Preserve the exact hull, outriggers, seats, handlebars or cockpit structures, engines, fins, and underside details. The speeder remains level in its normal travel attitude while rotating around a vertical axis through its visual center. Wheels, turbines, controls, and engine parts do not spin or animate. Add no rider, exhaust, dust, ground shadow, lights, or motion trail.
```

### Starfighters: `starfighter01.png`–`starfighter05.png`

```text
STARFIGHTER-SPECIFIC LOCK: Preserve the exact wing count, wing angles, cockpit shape, fuselage, engine count, fins, booms, weapons-like details, and symmetry or intentional asymmetry. Keep the craft level in its normal flight attitude while rotating around a vertical axis through its visual center. Wings never unfold, engines never ignite, and no lights, weapons, pilot, exhaust, stars, or flight motion appear.
```

### Ignited sabers: `saber01.png`, `saber03.png`, `saber05.png`

```text
IGNITED-SABER LOCK: Preserve the exact hilt geometry and the exact number, length, thickness, color, and placement of every visible energy blade. All blades remain continuously ignited and rigid, with constant restrained brightness and no pulsing, flickering, shortening, bending, smoke, sparks, impact effects, or motion trails. Rotate the complete saber as one rigid object around a vertical axis through its center while keeping every blade fully inside the frame.
```

### Unlit saber hilts: `saber02.png`, `saber04.png`

```text
UNLIT-HILT LOCK: This is an unlit hilt and must remain unlit for the entire clip. Preserve the exact emitter, grip, ribbing, controls, pommel, ornament, and small mechanical details. Do not generate a blade, beam, glow extension, spark, smoke, hand, or activation effect. Rotate the hilt as one rigid object around a vertical axis through its center.
```

### Helmets: `helmet01.png`–`helmet05.png`

```text
HELMET-SPECIFIC LOCK: Preserve the exact dome, visor or eye openings, faceplate, cheek structures, vents, armor plates, attachments, and rear profile. The helmet is empty and remains upright while rotating around a vertical axis through the center of the neck opening. Do not add a head, face, eyes, wearer, body, stand, reflections, or interior lighting. For helmet02 specifically, preserve the revised armored scout shape from the uploaded PNG; do not add a motorcycle-style peak, broad goggle opening, or unrelated vehicle-helmet features.
```

## Export and naming requirements

- Export as MP4 using H.264 video when Gemini or the download workflow offers a codec choice.
- Use 1920×1080 or 1280×720, landscape 16:9.
- Use a constant frame rate, preferably 30 fps.
- Remove the audio stream entirely if the export includes one.
- Keep each clip close to eight seconds and avoid unnecessarily large bitrates.
- Use the PNG's exact base filename with `.mp4` as the extension.
- Place all final files in `app/media/videos/`.

Expected filenames:

```text
speeder01.mp4       speeder02.mp4       speeder03.mp4
speeder04.mp4       speeder05.mp4
starfighter01.mp4   starfighter02.mp4   starfighter03.mp4
starfighter04.mp4   starfighter05.mp4
saber01.mp4         saber02.mp4         saber03.mp4
saber04.mp4         saber05.mp4
helmet01.mp4        helmet02.mp4        helmet03.mp4
helmet04.mp4        helmet05.mp4
```

## Review every clip before accepting it

1. Play the clip at normal speed and verify that only the object rotates.
2. Scrub slowly and check that geometry, part count, and fine details remain stable.
3. Confirm the object completes one full turn without tilting, drifting, zooming, or cropping.
4. Confirm the background remains pure black with no added environment or artifacts.
5. Play the clip on repeat and inspect the loop boundary for a jump, pause, fade, or speed change.
6. Confirm ignited sabers stay ignited and unlit hilts remain unlit.
7. Confirm `helmet02.mp4` uses the revised helmet shown in `helmet02.png`.
8. Confirm the downloaded filename matches its source PNG exactly.

If a clip fails any check, regenerate it from the original PNG. Do not approve or rename an inconsistent result merely to complete the set. AI video generation may still struggle with exact unseen geometry and mathematically perfect loops; record any remaining defect honestly.
