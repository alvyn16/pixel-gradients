# Pixel Gradients

**A skill for flat-colour, field-driven generative "pixel gradients" — and five animated examples built with it.**

A pixel gradient is a smooth impulse rendered in hard steps: one scalar field (drifting blobs, travelling
waves, static grain) sampled on a fixed grid, then written as flat palette bands, dots, capsules, shards or
contour lines. Nothing blends; everything moves. Every plate loops seamlessly because every motion term is
periodic in the loop phase.

![Pixel Gradients gallery poster — five animated plates and a dark notes panel](../../assets/poster.png)

*Static poster (`../../assets/poster.png`). The real thing moves: [watch the 24 s MP4](https://alvyn16.github.io/pixel-gradients/skills/pixel-gradients/examples/watch.html) ·
[open the full GIF](../../assets/preview.gif) · or open [`examples/index.html`](examples/index.html) locally.*

> **Install** (Node 22.20+) — pick your agent:
> - Claude Code: `npx skills add alvyn16/pixel-gradients -g -y -a claude-code`
> - Codex: `npx skills add alvyn16/pixel-gradients -g -y -a codex`
> - OpenCode: `npx skills add alvyn16/pixel-gradients -g -y -a opencode`
>
> See the [main README](https://github.com/alvyn16/pixel-gradients#install) for every install path and usage prompts.

## The five examples

| # | Plate | Form | Rule | Palette | Loop |
|---|---|---|---|---|---|
| 01 | **Indigo Dusk** | Tile mosaic (`tiles`, 30 cols) | field → colour band | `#b9b9ea` ground; cream → coral → lilac → periwinkle → navy (9 stops) | 12 s |
| 02 | **Solar Bloom** | Halftone dots (`halftone`, 30 cols) | field → dot radius + colour band | `#1b1713` charcoal; ember → orange → gold (6 stops) with corner glints | 12 s |
| 03 | **Orchard Rows** | Capsule rows (`bars`, 26 cols) | field → bar length + width | `#f4e9e0` paper; orange → aubergine (8 stops) around a cream clearing | 8 s |
| 04 | **Rose Window** | Pinwheel shards (`pinwheel`, 16 cols) | field → shard colour | `#fde7d6` ground; blush → rose → aubergine (9 stops, 4 shards per cell) | 12 s |
| 05 | **Low Tide** | Contour lines (`contour`, 80 res) | field → stroke weight + band | `#f3efe4` bone; sage → pine (6 stops), thick contours pooling into “tide pools” | 24 s |

All five share the same field recipe: a main mass, a counter-mass, supporting lobes, two travelling waves,
periodic domain warp and static grain. Loop lengths are 12 / 12 / 8 / 12 / 24 s — all divisors of the
24 s preview reel — so the live gallery, MP4 and GIF all loop seamlessly; staggered `startAt` offsets
keep the plates out of phase.

## Files

```
pixel-gradients/
├── SKILL.md                     agent-facing instructions: rules, maths, recipes, QA
├── README.md                    this guide
├── references/
│   ├── performance.md           per-form timings and batching notes
│   ├── gallery.md               gallery clock, DPR caps, capture hook, URL params
│   └── capture.md               check / verify / capture command reference
├── engine/pixel-gradients.js    zero-dependency UMD engine (Canvas 2D)
├── examples/
│   ├── index.html               live gallery (open directly, no build step)
│   ├── watch.html               standalone looping MP4 player for GitHub Pages
│   ├── gallery.css              editorial “field studies” layout, responsive 3 → 2 → 1 columns
│   ├── gallery.js               shared 30 fps clock, pause/play, URL params, capture hooks
│   └── examples.js              the five plates as plain config objects
└── scripts/
    ├── check.mjs                plain-Node field/seam checker for any config (no browser)
    ├── verify.mjs               headless-Chromium test suite (58 checks)
    ├── capture.mjs              renders poster/MP4/GIF for the gallery or one standalone config
    └── lib/
        ├── cdp.mjs              tiny zero-dependency CDP driver (Node 22+ built-ins)
        └── config.mjs           JSON / CommonJS / ESM config loader
```

Preview media lives in the repository-level `assets/` folder, outside the installed skill:
`poster.png` (1440×1741, ~0.8 MB), `preview.mp4` (720×870, 24 fps, 24 s H.264, ~0.94 MB), `preview.gif`
(720×870, 10 fps, ~9.4 MB) and `preview-readme.gif` (420×508, 8 fps, ~3.0 MB).

The canonical `skills/pixel-gradients/` folder is also linked at `.agents/skills/pixel-gradients`,
`.claude/skills/pixel-gradients` and `.opencode/skills/pixel-gradients` in this repository, so Codex,
Claude Code and OpenCode discover it automatically when the repo is opened directly.

## Quick start

Mount the engine on any square canvas:

```html
<style>#art { width: min(480px, 100%); aspect-ratio: 1; display: block; }</style>
<canvas id="art" role="img" aria-label="Indigo Dusk tile mosaic"></canvas>
<script src="engine/pixel-gradients.js"></script>
<script>
  const art = PixelGradients.mount(document.getElementById('art'), {
    form: 'tiles', cols: 30, seed: 11, loop: 12, startAt: 0.08,
    background: '#b9b9ea',
    ramp: ['#fbe6d4', '#f4b28f', '#ea8a62', '#d9c7e6', '#a3a3e8', '#6c81df', '#3f58bd', '#263b93', '#142260'],
    field: {
      bias: 0.48, contrast: 0.92, warp: 0.075, grain: 0.035,
      blobs: [
        { x: 0.67, y: 0.30, rx: 0.44, ry: 0.40, amp: 1.05, orbit: 0.055, phase: 0.4, pulse: 0.08, falloff: 1.6 },
        { x: 0.17, y: 0.56, rx: 0.32, ry: 0.15, amp: -0.95, orbit: 0.075, phase: 1.4, pulse: 0.12, falloff: 1.8 }
      ],
      waves: [
        { amp: 0.11, kx: 1.1, ky: 0.6, phase: 1.2, speed: 1 },
        { amp: 0.08, kx: -0.8, ky: 1.3, phase: 0.2, speed: -1 }
      ]
    },
    params: { gap: 0.04, radius: 0.04, jitter: 0.02 }
  });
  // art.pause(); art.play(); art.seek(4); art.setProgress(0.25); art.setPalette(ramp, '#111');
</script>
```

`PixelGradients.forms` → `['tiles', 'halftone', 'bars', 'pinwheel', 'contour']`. See
[`SKILL.md`](SKILL.md) for every field/form parameter, palette rules, recipes and performance notes.

## Live gallery

Open [`examples/index.html`](examples/index.html) in a browser. Features:

- Five plates rendered on Canvas 2D at up to 1.5× DPR (1.25× for contour) and driven by **one shared 30 fps
  clock**, paused by a single button (`Pause motion` / `Play motion`) with a live status readout.
- Respects `prefers-reduced-motion: reduce` — starts paused with a note, plays only when you press Play.
- Full keyboard focus styles, canvas `role="img"` labels, labelled swatches, no external assets or fonts.
- Layout: 3 columns + dark notes panel at desktop; 2 columns with notes beside plate 05 at ≤ 1080 px;
  single column at ≤ 660 px.
- URL params: `?t=12.5` freezes at a time in seconds on every plate (with paused chrome); `?freeze=4`
  sets a shared progress offset; `?autoplay=0` starts paused. `window.__pixelGallery.setTime(sec, { live: true })`
  is the capture hook that freezes a frame while showing the live status chrome.

## Verification & capture

Requires Node 22+ for `check.mjs` and a local Chromium/Chrome for `verify.mjs` / `capture.mjs`
(`CHROMIUM=/path/to/chrome` overrides discovery); media capture also needs `ffmpeg`.

```bash
# from skills/pixel-gradients
node scripts/check.mjs examples/examples.js    # field stats + loop seams, plain Node
node scripts/verify.mjs                       # 58 browser assertions
node scripts/capture.mjs --poster ../../assets/poster.png --video ../../assets/preview.mp4 --gif ../../assets/preview.gif --readme-gif ../../assets/preview-readme.gif
```

To check or capture one new piece, pass a JSON/CJS/ESM config:
`node scripts/check.mjs my-piece.json` and
`node scripts/capture.mjs --config my-piece.json --poster out/piece.png --video out/piece.mp4 --width 720`.
See [`references/capture.md`](references/capture.md) for every option.

`verify.mjs` opens the real gallery in headless Chromium and checks, with no test framework:

- **Package**: SKILL.md frontmatter, dependency-free engine, README coverage.
- **Structure**: 5 plates / 5 instances, all five forms once, unique palettes, 6+ stops each, square
  canvases at device resolution, a compact shared preview master loop (LCM of plate loops ≤ 30 s — 24 s
  for the shipped set), 3-column desktop layout, notes beside plate 04, no overflow, no console errors.
- **Playback**: clock advances in real time, every canvas visibly changes, pause freezes clock *and* pixels
  and updates the button/status, second click resumes, `?t=` pins a frame.
- **Per plate**: loop seam (`setProgress(0)` vs `setProgress(1)`) within redraw noise and far below
  half-loop difference; half-loop difference ≥ 3 (all actually move); at least 5 palette colours at ≥ 0.2%
  mean share over 8 phases, largest colour ≤ 85%.
- **Responsive**: 2-column tablet layout with notes sharing plate 05's row (no empty grid cell), 1-column
  mobile stacking, canvas resizing, zero horizontal overflow, toggle stays visible.
- **Reduced motion**: gallery starts paused under `prefers-reduced-motion: reduce`, Play overrides it and the
  clock runs; engine defaults pause under reduced motion but honour `respectReducedMotion: false`; invalid
  forms throw.
- **Engine defaults & sizing**: documented sweet-spot defaults; console warnings for empty fields and
  non-integer wave speeds; unstyled canvases stay stable at DPR 2 and sizing follows the content box under
  borders, padding and transforms.

`capture.mjs` steps the gallery at 24 fps over a 24 s master loop (576 frames), then encodes:

- **Poster** — full-page PNG at 1440 px wide, t = 2.4 s.
- **MP4** — H.264, CRF 32, `yuv420p`, 24 fps, fast-start, 720×870 (lanczos-scaled from the 1440 px capture; even height for 4:2:0; under 1 MB so GitHub previews it inline).
- **GIF** — 720×870, 10 fps (240 frames), 112-colour shared palette, Bayer dithering, rectangle diff mode, infinite loop.
- **README GIF** — 420×508, 8 fps (192 frames), 64-colour shared palette, lighter loop for embedding on the GitHub landing page.

Options: `--width 1440 --video-width 720 --crf 32 --fps 24 --gif-fps 10 --gif-width 720 --loop 24 --poster-time 2.4 --keep-frames`.
`--readme-gif out.gif` writes the lightweight 420 px / 8 fps / 64-colour GIF from the rendered frames.
Any single output can be captured alone by passing just that flag, e.g. `--poster out.png`.

## Design notes

- **Quantised, never smooth** — every fill is a flat palette stop; band edges are native Canvas
  anti-aliasing. Halftone corner glints are the one translucent mark: a solid ramp colour at 0.55 alpha over
  the background (`glintColor` overrides the colour, `glintAlpha: 1` makes it opaque). Batching cells into
  one compound path per colour band keeps five plates smooth in real time.
- **Seamless by maths** — `theta = 2π·phase`; orbited blobs close a full circle, pulses use integer
  harmonics, waves use integer speeds. 24 s is a common multiple of the plate periods (8, 12 and 24 s), so
  the MP4 and GIF wrap onto their first frame exactly like each live canvas wraps at its own loop.
- **Static grain, moving field** — per-cell and value-noise grain depend on the seed and position only,
  so texture stays anchored while the gradient flows underneath.
- **Forms are mark grammars** — `tiles` writes the field as flat colour; `halftone` as dot radius and
  colour; `bars` as capsule length/width with a cutoff clearing; `pinwheel` samples four quadrant centroids
  per cell for confetti-like shards; `contour` runs marching squares and weights stroke colour and width by
  contour level.
