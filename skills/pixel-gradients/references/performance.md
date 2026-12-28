# Performance notes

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

Reference measurements (headless Chromium, draw + 1×1 readback flush per frame):

- 439 px canvases at DPR 1 — tiles 6.6 ms, halftone 8.6 ms (4.2 ms without glints), bars 3.3 ms,
  pinwheel 2.9 ms, contour 12.7 ms.
- 658 px canvases at DPR 2 (contour 548 px) — tiles 5.4 ms, halftone 10.6 ms (4.4 ms without glints),
  bars 3.7 ms, pinwheel 3.9 ms, contour 15.3 ms.
- Live gallery: ~54 fps rAF at DPR 1, ~36 fps at DPR 2 (~30 fps median frame), clock locked to wall time.
