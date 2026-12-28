---
name: pixel-gradients
description: Create flat-colour, field-driven generative "pixel gradients" as code — tile mosaics, halftone dots, capsule bars, pinwheel shards and contour lines — plus seamless looping Canvas 2D animations and a gallery of examples. Use when asked for pixel gradients, pixel-art gradients, quantised/banded gradients, ordered or halftone-dot gradients, tiled mosaic or contour-line artwork, or procedural looping gradient backgrounds with no dependencies.
metadata:
  version: "1.1.0"
  display_name: Pixel Gradients
---

# Pixel Gradients

A **pixel gradient** is not a smooth blend. It is a scalar field sampled on a fixed grid and written in
pixels: each cell picks a flat colour band, a dot radius, a capsule length, a shard colour or a contour
weight. The result reads as a gradient because value changes across the frame — never because Canvas or
CSS interpolated a colour.

This skill ships one zero-dependency UMD engine with five forms, five finished example plates, a gallery,
and verification/capture scripts.

```
pixel-gradients/
├── SKILL.md                  ← you are here (agent instructions)
├── README.md                 ← human guide, preview media, commands
├── engine/pixel-gradients.js ← UMD engine (browser global + module.exports)
├── examples/
│   ├── index.html            ← live gallery
│   ├── gallery.css / gallery.js
│   ├── examples.js           ← the five plates as configs
│   ├── poster.png · preview.mp4 · preview.gif
└── scripts/
    ├── verify.mjs            ← 50+ browser assertions
    ├── capture.mjs           ← poster + seamless MP4 + GIF
    └── lib/cdp.mjs           ← zero-dependency Chromium driver (Node 22+)
```

## Make one new piece

Use this when creating a new gradient for a user's project. The later workflow is for adding plates to
this skill's own gallery.

1. **Copy the engine.** Copy `engine/pixel-gradients.js` into the user's project — one UMD file, no build
   step. Load it with a plain `<script>` tag or `require()` it.
2. **Size the canvas in CSS first.** Give the `<canvas>` a CSS width and height (or width +
   `aspect-ratio`) before mounting; never rely on the backing store for layout:
   ```html
   <canvas id="art" role="img" aria-label="Blue halftone pixel gradient"
     style="width:min(480px, 100%); aspect-ratio:1; display:block"></canvas>
   ```
3. **Write the config and mount it.** Pick one form, a 6–9 stop `ramp` + flat `background`, an `id`, and a
   `field` built from the recipes below. Keep the config in a JSON or JS file so it can be checked and
   captured outside the page:
   ```html
   <script src="pixel-gradients.js"></script>
   <script>
     const art = PixelGradients.mount(document.getElementById('art'), /* your config */);
   </script>
   ```
4. **Check the field before judging pixels.** From the skill folder run
   `node scripts/check.mjs /path/to/my-piece.json`. It reports median, p05/p95, min/max, clipping, field
   band shares and the loop seam in plain Node (no browser). A FAIL for a broken seam or one colour over
   85% must be fixed. Then inspect six phases with `art.setProgress(0)` … `setProgress(5/6)` at DPR 1 and 2.
5. **Export a still or loop.** From the skill folder:
   ```bash
   node scripts/capture.mjs --config /path/to/my-piece.json \
     --poster out/piece.png --video out/piece.mp4 --gif out/piece.gif \
     --width 720 --height 720
   ```
   `--width`/`--height` are the CSS canvas size (height defaults to width); `--loop` defaults to the
   config's `loop`; the encode defaults are 24 fps, CRF 32 and a seamless wrap. If the piece lives inside a
   custom HTML page, screenshot or record that page in a browser instead.

## Non-negotiables

1. **One scalar field per plate.** Every mark comes from `field(u, v, phase) → [0, 1]`. No second noise
   source, no per-mark randomness beyond static `hash2` jitter.
2. **Flat palette bands only.** Colour is looked up with `ramp[Math.floor(f * ramp.length)]`. Never call
   `createLinearGradient`, `createRadialGradient`, `ctx.filter`, or blend colours. The one translucent
   mark is the optional halftone corner glint: a solid ramp colour drawn at `glintAlpha` (default 0.55)
   over the background — set `glintColor` or `glintAlpha: 1` for a strictly opaque plate. Native canvas
   anti-aliasing is the only other softness allowed.
3. **6–9 ramp steps, ordered low → high field.** Plus one flat `background`. The result must show at least
   five distinct palette colours with no single colour swallowing the frame (aim for ≤ 60% share; sparse
   bar/contour forms on paper legitimately sit near 75–80%).
4. **Loop by construction.** Every time term is a periodic function of `theta = 2π · phase`:
   orbits are circles (`cos/sin(theta + phase)`), pulses use whole multiples of `theta`, waves use
   **integer** `speed` (`sin(… + speed · theta)`). `phase 0` and `phase 1` are the same frame. Never use
   per-frame `Math.random()`, accumulating drift, or non-integer wave speeds.
5. **Static grain is static.** Per-cell jitter and value-noise grain depend on `seed` and position only —
   never on `phase` — so grain locks to the grid while the field drifts through it.
6. **Grid first.** Sample at cell centres on a square lattice (`cols` across, `rows = round(cols · h / w)`).
   Changing the canvas size rescales the grid; it never changes the composition.
7. **Respect motion preferences.** The engine defaults `respectReducedMotion: true` and starts paused when
   `prefers-reduced-motion: reduce` is set; the gallery does the same and only starts on an explicit press.
8. **No dependencies, no network.** Canvas 2D + system fonts only.

## The field

```
s = Σ blobs   amp · exp(−(((uu − cx)/rx)² + ((vv − cy)/ry)²) · falloff)
  + Σ waves   amp · sin(2π·(kx·uu + ky·vv) + phase + speed·theta)
  + grain     · (valueNoise(uu·3.2 + seedU, vv·3.2 − seedU) · 2 − 1)

field = clamp01(bias + s · contrast)        theta = 2π · phase
uu, vv = u, v shifted by a two-loop periodic domain warp (amplitude `warp`)
```

| Field key | Default | Role |
|---|---|---|
| `bias` | `0.5` | Centre of the value range. Configs use `0.45–0.50`; additive blobs lift the resulting median to `0.45–0.69`. |
| `contrast` | `1.0` | Multiplier on `s`. `0.49` (contour) … `1.05` (bloom). |
| `warp` / `warpFreq` | `0.06` / `1` | Periodic domain warp that bends blobs into organic shapes. `0.06–0.09`. |
| `grain` | `0.03` | Static value-noise amplitude. `0.02–0.04`; breaks band edges into stipple. |
| `blobs[]` | — | `{ x, y, rx, ry, amp, orbit, phase, pulse, falloff }`. `amp > 0` pushes toward high ramp, `amp < 0` toward low. `orbit` 0.03–0.075 (wander radius), `pulse` 0.05–0.12 (breathing), `falloff` 1.5–1.8. |
| `waves[]` | — | `{ amp, kx, ky, phase, speed }`. `speed` must be an integer: `±1` for travelling motion, `0` for static ribs, `2` sparingly. `amp` 0.05–0.15. |

The same ingredients recur across every plate: **one main mass, one counter-mass, one or two supporting
lobes, two travelling waves and (for contour) static ribs.**
`PixelGradients.sampleField(field, u, v, phase, seed)` evaluates the field headlessly for tuning.

## The five forms

Pick the form first, then the palette, then compose the field. One form per canvas.

| `form` | Plate | Grid default | Field → mark rule | Key params (defaults) | Loop |
|---|---|---|---|---|---|
| `tiles` | 01 Indigo Dusk | `cols: 30` | `f → colour band`; full-bleed rounded tile per cell | `gap .04`, `radius .04`, `jitter .018` | 12s |
| `halftone` | 02 Solar Bloom | `cols: 30` | `f → colour band` + dot radius `cell·(minR + (maxR−minR)·f^curve)` | `minRadius .015`, `maxRadius .74`, `radiusCurve .95`, `jitter .006`, `glints true`, `glintAlpha .55`, `glintSize .11` | 12s |
| `bars` | 03 Orchard Rows | `cols: 26` | `f < cutoff` → empty; else `e = ((f−cutoff)/(1−cutoff))^curve` drives capsule width **and** height; colour band of `f`; odd rows offset by `stagger` | `cutoff .09`, `curve .9`, `minWidth .10`, `maxWidth .90`, `minHeight .20`, `maxHeight .50`, `stagger .5`, `jitter .015` | 8s |
| `pinwheel` | 04 Rose Window | `cols: 16` | Four shards per cell; sample the field at four quadrant centroids, add `quadrantBias[q] · spin` (±1 per cell) and jitter; each shard takes its own colour band | `jitter .016`, `quadrantBias [.11, −.09, .12, −.1]` | 12s |
| `contour` | 05 Low Tide | `res: 80` | Marching squares on `cols×res` lattice; `levels` thresholds clustered toward high field; contour level sets both **stroke colour** (via `q`) and **stroke weight** | `levels 44`, `power 1.45`, `minWidth 1.1`, `maxWidth 7.2`, `widthPower 3.0` | 24s |

Form notes:

- **Tiles** — a pure colour study. Keep `gap` small (0.04) so the mosaic reads as one surface; a radius
  of 0.04 is almost square, larger radii feel like candy buttons.
- **Halftone** — the diamond glints at lattice corners sit under the dots and peek through wherever the
  field is sparse; they are the signature texture and the one declared translucent mark (`glintAlpha`,
  default 0.55). `glints: false` is available for a cleaner, faster, fully opaque plate.
- **Bars** — set `cutoff` below the field's low floor and `bias` so a calm clearing opens (~20% of the
  frame). Asymmetric caps (thin pips vs fat bricks) are what make the rows feel typeset; keep
  `maxHeight ≤ 0.5` so rows separate, and `maxWidth ≥ 0.9` so the strongest cells nearly touch.
- **Pinwheel** — smooth fields look like diamonds unless each cell gets a pinwheel twist. The `±` bias
  table plus alternating `spin` gives the confetti facets. `cols: 16` reads best; the pinwheel is drawn as
  a base fill (bottom shard) plus three triangles, no strokes.
- **Contour** — the only form that samples a lattice (marching squares with asymptotic decider) rather
  than mark centres. `levels` thresholds are `1 − (1 − q)^power` for `q = (k + 0.5)/levels`; line width is
  `scale · (minWidth + (maxWidth − minWidth) · level^widthPower)` with `scale = min(w,h)/480`. High-field
  contours bunch into heavy “tide pools”. Add two `speed: 0` waves (amp 0.07–0.10, higher `kx/ky`) so
  dense static linework persists while the travelling waves bend it. `res: 80`, `levels: 44` is the
  quality/performance sweet spot.

## Palettes

A palette is `background` + `ramp` (ordered low field → high field).

- **Build the ramp along a hue path with 2–3 pivots**, e.g. cream → coral → lilac → periwinkle → navy
  (Indigo Dusk), ember → orange → gold (Solar Bloom), orange → aubergine (Orchard Rows), blush → rose →
  aubergine (Rose Window), sage → pine (Low Tide). Step lightness *and* hue each step; avoid ramps that
  only slide grey → white.
- **6–9 steps.** 6 is right for high-contrast two-pivot ramps, 8–9 for long multi-hue journeys.
- **Background is a deliberate flat field**, not an afterthought: light paper (`#f3efe4`, `#fde7d6`,
  `#f4e9e0`) for bar/contour/shards, deep charcoal (`#1b1713`) for the halftone so gold dots glow,
  mid lilac (`#b9b9ea`) for tiles. The lightest ramp stop may equal the background (Rose Window) to fuse
  edges.
- Keep every stop fully opaque hex; the swatch strip in the caption comes from this list.
- Sanity check: ≥ 5 colours at ≥ 0.2% mean share across 8 sampled phases; top colour ≤ 85%. The five
  shipped plates land at 7–10 colours used, top share 12.9%–78.8%.

## Field recipes

| Intent | Composition |
|---|---|
| **Diagonal sweep** (tiles) | Big `+` blob in one quadrant (rx/ry ≈ 0.44, amp ≈ 1.05), a thin `−` blob across a mid-line (rx 0.32, ry 0.15), two corner supports; bias 0.48, contrast 0.92. |
| **Bloom** (halftone) | `+` blob low-centre (amp 1.18, rx 0.42), `−` bays at mid-left and lower-right, two minor `+` pockets; contrast 1.05 so the bloom maxes out and the bay drops to shadow. |
| **Clearing** (bars / contour) | Bias 0.45–0.48, one broad `+` mass along a base edge, `−` blob across the centre; thin the field so `f < cutoff` opens a calm region. |
| **Heart** (pinwheel) | One `+` blob right of centre (amp ~0.92, rx 0.36, ry 0.42) and two `−` corner blobs; contrast only 0.72 so the field stays mid-range and the per-shard biases do the faceting. |
| **Topography** (contour) | Contrast ≈ 0.49: `+` blob (amp ~1.0) and second `+` pool, one `−` valley (amp −0.42) to keep lines flowing; 3 travelling waves + 2 static high-frequency waves; grain 0.032. |

Tuning loop: read the field, not a clipping target. Sample on a 60×60 grid over 8 phases (or run
`node scripts/check.mjs <config>`), then tune `bias` and `contrast` from plain field samples before adding
cell jitter.

- **Median.** The shipped plates land at 0.45–0.69: Low Tide 0.45, Rose Window 0.53, Orchard Rows 0.60,
  Solar Bloom 0.67, Indigo Dusk 0.69. Contour wants a lower median; tiles, halftone, bars and pinwheel let
  positive blobs lift the middle above 0.5.
- **Clipping is intentional on the saturation forms.** Low Tide clips only 0.1% of samples
  (p05–p95 ≈ 0.25–0.85), keeping contours crossing the whole frame. Tiles, halftone, bars and pinwheel
  deliberately clip 11–38% in total (Indigo Dusk 26%, Solar Bloom 36%, Orchard Rows 38%, Rose Window 11%)
  to open flat colour at both ends of the ramp. Do not chase a 0.2% clipping cap on those forms.
- **Judge balance by palette coverage.** Aim for ≥ 5 ramp bands each at ≥ 0.2% mean share and no colour
  over 85%. If heavy clipping leaves fewer bands or one dominant colour, lower `contrast` or rebalance blob
  `amp`s. Sparse bars/contours on paper legitimately let the ground colour cover most pixels.
- **Seam.** Field samples at phase 0 and phase 1 must match; a visible jump means a non-integer wave speed.

## Motion rules

- `phase = (time / loop) mod 1`; `loop` 8–24s. Pick lengths with a small common multiple so one preview
  reel closes cleanly: the shipped plates use `12 / 12 / 8 / 12 / 24` s, all dividing the 24 s reel. All
  blobs on a plate share its period; their `phase` offsets stagger when each leans in.
- Orbit radius 0.03–0.075 of the frame, pulse 0.05–0.12 — the eye should read drift, not jitter.
- Waves: two travelling waves (`speed: 1` and `-1`, `amp` 0.06–0.15) plus optional `speed: 0` static
  ribs and a rare `speed: ±2`. Frequencies `kx, ky` 0.6–2.4 cycles per frame.
- Vary periods across the set (12 / 12 / 8 / 12 / 24 s) and give each plate a `startAt` of 0.08–0.22 so
  the gallery never pulses in unison and every plate opens mid-composition. 24 s is `lcm(12, 12, 8, 12, 24)`;
  if you change a loop, either pick another divisor of the reel or update `--loop` when capturing.
- Seam check: frame at `setProgress(0)` equals `setProgress(1)` (same wrapped time). Anti-aliasing adds
  ±1-byte redraw noise; compare mean absolute pixel difference against a redraw-noise baseline, never a
  strict hash.

## Engine API

```html
<canvas id="art" style="width:480px;aspect-ratio:1;display:block"></canvas>
<script src="engine/pixel-gradients.js"></script>
<script>
  var art = PixelGradients.mount(document.getElementById('art'), {
    form: 'tiles',
    cols: 30,
    seed: 11,
    loop: 12,
    startAt: 0.08,
    background: '#b9b9ea',
    ramp: ['#fbe6d4', '#f4b28f', '#ea8a62', '#d9c7e6', '#a3a3e8', '#6c81df', '#3f58bd', '#263b93', '#142260'],
    field: {
      bias: 0.48, contrast: 0.92, warp: 0.075, grain: 0.035,
      blobs: [
        { x: 0.67, y: 0.30, rx: 0.44, ry: 0.40, amp: 1.05, orbit: 0.055, phase: 0.4, pulse: 0.08, falloff: 1.6 },
        { x: 0.17, y: 0.56, rx: 0.32, ry: 0.15, amp: -0.95, orbit: 0.075, phase: 1.4, pulse: 0.12, falloff: 1.8 },
        { x: 0.86, y: 0.84, rx: 0.24, ry: 0.26, amp: 0.35, orbit: 0.04, phase: 2.2, pulse: 0.06 },
        { x: 0.06, y: 0.14, rx: 0.28, ry: 0.32, amp: -0.22, orbit: 0.035, phase: 0.3 }
      ],
      waves: [
        { amp: 0.11, kx: 1.1, ky: 0.6, phase: 1.2, speed: 1 },
        { amp: 0.08, kx: -0.8, ky: 1.3, phase: 0.2, speed: -1 }
      ]
    },
    params: { gap: 0.04, radius: 0.04, jitter: 0.02 }
  });
</script>
```

Top-level config: `form` (required: `tiles|halftone|bars|pinwheel|contour`), `ramp`, `background`,
`field`, `params`, `cols` / `res`, `seed`, `loop`, `speed`, `fps` (30), `startAt`, `motion` (true),
`autoplay` (true), `respectReducedMotion` (true), `maxDpr` (2), `ariaLabel`.

| Instance member | Behaviour |
|---|---|
| `play() / pause() / toggle() / isPlaying()` | rAF playback at `fps`; pauses when offscreen (IntersectionObserver) or tab hidden. |
| `seek(seconds) / setProgress(phase) / getProgress()` | Jump to time or normalised phase and draw once synchronously. `setProgress(0)` ≡ `setProgress(1)`. |
| `setSpeed(x)`, `setPalette(ramp, background)`, `redraw()`, `destroy()` | Live controls; `destroy()` disconnects observers and cancels rAF. |
| `onFrame(phase)` | Optional callback fired after each autoplay draw. |
| `PixelGradients` statics | `mount` / `create`, `sampleField`, `forms`, `formDefaults`, `defaultRamp`, `version`. |

**Shared-clock galleries:** mount instances with `autoplay: false, respectReducedMotion: false` and drive
them yourself with `inst.setProgress((startAt + elapsed / loop) % 1)` on one rAF loop (30 fps is plenty).
The shipped `examples/gallery.js` does this, caps DPR at 1.5 (1.25 for contour) and exposes
`window.__pixelGallery` (`setTime(seconds, { live: true })` freezes a frame with live-looking chrome for
capture; `?t=`, `?freeze=`, `?autoplay=0` URL params also exist).

## Performance budget

Target budget: under ~16 ms per plate per frame at DPR 1.5 on an integrated GPU.

- **Batch by colour band.** Tiles, bars, halftone dots and glints accumulate one compound path per band,
  then fill once per colour. Never call `fill()` per cell.
- **Halftone glints** cost roughly half the form's draw time; disable with `glints: false` for tiny
  widgets or low-power targets.
- **Pinwheel** draws a base `fillRect` (bottom shard) plus three triangles — no strokes, no seams.
  Keep `cols` ≤ 18.
- **Contour** is the heavy form: use `res: 80`, `levels: 44`, measured DPR cap 1.25 in galleries.
  Square caps + miter joins seal segment ends far cheaper than round caps.
- Cap `maxDpr` at 1.5 in multi-canvas pages; skip pills < 0.35 px in halftone.
- Reference (headless Chromium, draw + 1×1 readback flush per frame): at 439 px canvases DPR 1 —
  tiles 6.6 ms, halftone 8.6 ms (4.2 ms without glints), bars 3.3 ms, pinwheel 2.9 ms, contour 12.7 ms;
  at 658 px DPR 2 (contour 548 px) — 5.4 / 10.6 (4.4) / 3.7 / 3.9 / 15.3 ms. Live gallery: ~54 fps rAF at
  DPR 1, ~36 fps at DPR 2 (~30 fps median frame), clock locked to wall time.

## Workflow: add or adapt a plate

1. Copy the nearest config in `examples/examples.js`; give it a new `id`, next `index`, `name`,
   `formLabel`, `rule` (`field → colour band`, `field → dot radius`, `field → bar length`,
   `field → shard colour`, `field → stroke weight`), `blurb`, `loopLabel`, `loop`, `startAt`, `seed`.
2. Write the palette first (`background` + 6–9 `ramp` stops) and pick `form` and grid density.
3. Compose the field: main blob, counter blob, supports, two travelling waves, optional static waves,
   grain. Tune `bias` / `contrast` (use `sampleField` or a quick Node script), then form `params`.
4. Preview six phases (`inst.setProgress(0 … 5/6)`) at DPR 1 and 2. Look for: a legible light-to-dark
   journey, no dead region > ~80%, crisp facets, no marks merging into mud at the dense end.
5. Verify motion: half-loop frame must differ substantially; seam frames must match within redraw noise.
6. Run `node scripts/verify.mjs` and regenerate previews with `node scripts/capture.mjs --poster ../../assets/poster.png --video ../../assets/preview.mp4 --gif ../../assets/preview.gif`.
   (Verify asserts exactly five plates/forms; update those counts if you add plates.)
7. Open `examples/index.html` at 1440, 900 and 390 px widths — no overflow, notes share a row at tablet.

## QA checklist

- [ ] `node scripts/verify.mjs` → all checks pass (package, structure, live clock, pause/play, seam,
      motion, palette usage, `?t=`, responsive 1440/900/390, reduced motion, engine defaults, no console errors).
- [ ] Poster and sampled GIF/MP4 frames inspected: typography crisp, all five plates rich, no clipping.
- [ ] Every plate shows 5+ palette colours; no colour > 85% mean share.
- [ ] Motion is visible in every plate over half a loop, and the seam is indistinguishable.
- [ ] Preview loop length is a common multiple of every plate's `loop` (24 s for the shipped five), so the
      MP4/GIF wrap seamlessly as well as the live plates.
- [ ] Reduced-motion starts paused; pressing Play animates.
- [ ] No external requests, fonts, or libraries.

## Avoid

- Canvas/CSS gradient fills, `globalCompositeOperation` blends, blur filters, or alpha-stacking colours to
  fake intermediate shades — quantise the palette instead. Halftone corner glints are the single documented
  alpha exception; do not add more.
- `Math.random()` / `Date.now()` in draw code; non-integer wave `speed`; phase-driven noise (causes flicker
  and breaks the seam).
- Per-cell `fill()` loops, round line caps on dense contours, or uncapped DPR across many canvases.
- Palettes that are monotone grey, neon on pure black, or more than ~9 ramp steps (you lose the banded look).
- Mixing two forms on one canvas or letting blobs drift off-frame so a corner dies to background all loop.

## Commands

```bash
# from skills/pixel-gradients (needs Node 22+ and Chromium/Chrome; ffmpeg for media)
node scripts/verify.mjs
node scripts/capture.mjs --poster ../../assets/poster.png --video ../../assets/preview.mp4 --gif ../../assets/preview.gif
# open examples/index.html in a browser, or serve statically:
python3 -m http.server 8080   # → http://localhost:8080/examples/index.html
```

`CHROMIUM=/path/to/chrome` overrides browser discovery. `capture.mjs` options: `--width 1440
--video-width 720 --crf 32 --fps 24 --gif-fps 10 --gif-width 720 --loop 24 --poster-time 2.4 --keep-frames`.
