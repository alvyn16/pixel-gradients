# Gallery details

The shipped gallery lives at [`../examples/index.html`](../examples/index.html). It mounts the five plates
with `autoplay: false, respectReducedMotion: false` and drives them from one shared 30 fps rAF clock with
`inst.setProgress((startAt + elapsed / loop) % 1)`.

- The gallery caps DPR at 1.5 (1.25 for contour) and exposes `window.__pixelGallery`.
- `window.__pixelGallery.setTime(seconds, { live: true })` freezes a frame while keeping the live-looking
  chrome for captures.
- URL params: `?t=12.5` freezes at a time in seconds on every plate, `?freeze=4` sets a shared progress
  offset, and `?autoplay=0` starts paused.
- [`../examples/watch.html`](../examples/watch.html) is the standalone looping MP4 player used by GitHub
  Pages. Preview media lives in the repository-level `assets/` folder, outside the installed skill.
- Responsive layout: 3 columns + notes panel at desktop, 2 columns with notes beside plate 05 at ≤ 1080 px,
  single column at ≤ 660 px.
