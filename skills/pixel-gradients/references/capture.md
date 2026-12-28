# Scripts and capture options

All commands run from the `pixel-gradients/` skill folder unless noted. Node 22+ is required; Chromium/Chrome
is needed for `verify.mjs` and `capture.mjs` (set `CHROMIUM=/path/to/chrome` to override discovery), and
`ffmpeg` is needed for MP4/GIF output.

## `scripts/check.mjs` — field check (plain Node, no browser)

```bash
node scripts/check.mjs my-piece.json
node scripts/check.mjs examples/examples.js
```

Accepts one or more config files in JSON, CommonJS or ESM form: a single config object, an array, or
`{ configs | examples | plates: [...] }`. With no file argument it checks the shipped examples.

Reports per config: median, p05/p95, min/max, clipping at 0 and 1, field band shares for every ramp stop
(background excluded), and the loop seam (max/mean Δ between phase 0 and phase 1). Exit code is non-zero on
clear failures: invalid form, non-finite samples, a broken seam, or one band filling more than 85% of the
field samples. Warnings cover empty fields, non-integer wave speeds, ramp length, and fewer than five bands
above 0.2%.

## `scripts/verify.mjs` — gallery test

```bash
node scripts/verify.mjs
```

Opens the real five-plate gallery in headless Chromium and asserts package/frontmatter, structure,
playback, pause/resume, per-plate seams, motion, palette usage, responsive layouts, reduced motion, engine
defaults/warnings, hi-DPI canvas sizing and zero console errors. It expects exactly five plates, so update
its counts when adding plates.

## `scripts/capture.mjs` — stills and loops

Gallery mode (default; repo-level preview media lives in `assets/`):

```bash
# from the repo root
node skills/pixel-gradients/scripts/capture.mjs \
  --poster assets/poster.png \
  --video assets/preview.mp4 \
  --gif assets/preview.gif \
  --readme-gif assets/preview-readme.gif
```

Standalone config mode:

```bash
node scripts/capture.mjs --config my-piece.json \
  --poster out/piece.png --video out/piece.mp4 --gif out/piece.gif \
  --width 720 --height 720
```

`--width`/`--height` are the CSS canvas size in config mode (height defaults to width); `--loop` defaults to
the config's `loop`; `--video-width` and `--gif-width` default to at most 720 px. The page renders only the
canvas, so the poster and frames are exact.

Options (gallery and config mode): `--width 1440` (gallery), `--height 720` (config only),
`--video-width 720`, `--crf 32`, `--fps 24`, `--gif-fps 10`, `--gif-width 720`, `--loop 24`,
`--poster-time 2.4`, `--keep-frames`.

- **Poster** — PNG at the capture viewport, `--poster-time 2.4` s.
- **MP4** — H.264, CRF 32, `yuv420p`, 24 fps, fast-start, even dimensions; gallery previews are 720×870 and
  under 1 MB so GitHub can preview them.
- **GIF** — 10 fps, 112-colour shared palette, Bayer dithering, rectangle diff mode, infinite loop.
- **README GIF** (`--readme-gif`) — 420 px, 8 fps, 64-colour shared palette, lighter loop for READMEs.
- Any single output can be captured alone by passing only that flag.

`capture.mjs` warns if `--loop` is not a multiple of every plate/config loop, because the encoded preview
would jump at the wrap. If a piece lives in a custom HTML page, screenshot or record that page with a browser
instead.
