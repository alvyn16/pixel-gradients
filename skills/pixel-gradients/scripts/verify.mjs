#!/usr/bin/env node
// End-to-end verification for the pixel-gradients skill.
// Drives the real gallery in headless Chromium over the DevTools protocol.
// Usage: node scripts/verify.mjs [--url file:///.../examples/index.html]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './lib/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const skillDir = join(here, '..');
const args = process.argv.slice(2);
const urlFlag = args.indexOf('--url');
const galleryUrl = urlFlag !== -1 && args[urlFlag + 1]
  ? args[urlFlag + 1]
  : pathToFileURL(join(skillDir, 'examples', 'index.html')).href;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const round = (v, n = 2) => Number(v.toFixed(n));
const sleepInPage = (ms) => `new Promise((r) => setTimeout(() => r(true), ${ms}))`;

/* ------------------------------------------------------------------ */
/* 1. Package integrity (static, no browser)                           */
/* ------------------------------------------------------------------ */
const engineSrc = readFileSync(join(skillDir, 'engine', 'pixel-gradients.js'), 'utf8');
const skillMd = existsSync(join(skillDir, 'SKILL.md')) ? readFileSync(join(skillDir, 'SKILL.md'), 'utf8') : '';
const readmeMd = existsSync(join(skillDir, 'README.md')) ? readFileSync(join(skillDir, 'README.md'), 'utf8') : '';
check('skill file exists with YAML frontmatter name: pixel-gradients', /^---\r?\n[\s\S]*?\bname:\s*pixel-gradients\b[\s\S]*?\r?\n---/.test(skillMd));
check('engine has no runtime dependencies (UMD, no import/require calls)', !/\brequire\s*\(|\bfrom\s+['"]/.test(engineSrc.replace(/module\.exports\s*=\s*factory\(\)/, '')));
check('README documents the gallery and five examples', /Indigo Dusk/.test(readmeMd) && /Low Tide/.test(readmeMd) && /preview\.mp4|poster\.png/.test(readmeMd));

/* ------------------------------------------------------------------ */
/* 2. Desktop gallery: structure + live playback                       */
/* ------------------------------------------------------------------ */
const browser = await launch({ width: 1440, height: 1000, dpr: 1 });
let fatal = null;
try {
  await browser.goto(galleryUrl);
  await browser.waitGallery();

  const structure = await browser.evaluate(`(() => {
    const g = window.__pixelGallery;
    const toggle = document.getElementById('motion-toggle');
    const notes = document.querySelector('.notes');
    const cards = g.items.map((it) => {
      const r = it.article.getBoundingClientRect();
      const c = it.canvas.getBoundingClientRect();
      const inst = it.inst;
      return {
        id: it.ex.id, form: it.ex.form, index: it.ex.index, name: it.ex.name,
        card: { x: r.x, y: r.y, w: r.width, h: r.height },
        canvas: { x: c.x, y: c.y, w: c.width, h: c.height, bw: it.canvas.width, bh: it.canvas.height },
        ramp: inst.config.ramp, background: inst.config.background, cols: inst.config.cols, res: inst.config.res,
        loop: inst.loop, playing: inst.isPlaying()
      };
    });
    const nr = notes.getBoundingClientRect();
    return {
      version: window.PixelGradients.version,
      forms: window.PixelGradients.forms,
      count: g.items.length,
      cards,
      notes: { x: nr.x, y: nr.y, w: nr.width, h: nr.height },
      gridCols: getComputedStyle(document.getElementById('gallery')).gridTemplateColumns.split(' ').length,
      button: { label: toggle.querySelector('.toggle-label').textContent, state: toggle.dataset.state, status: document.getElementById('motion-status-text').textContent, aria: toggle.getAttribute('aria-label') },
      playing: g.isPlaying(),
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth
    };
  })()`);

  check('engine version is reported', /^\d+\.\d+\.\d+$/.test(structure.version || ''), `v${structure.version}`);
  check('five plates and five live instances are mounted', structure.count === 5 && structure.cards.length === 5, `${structure.count} plates`);
  check('all five forms are used exactly once', new Set(structure.cards.map((c) => c.form)).size === 5 && structure.forms.length === 5, structure.cards.map((c) => `${c.index} ${c.form}`).join(', '));
  const palettes = structure.cards.map((c) => c.background + '|' + c.ramp.join(','));
  check('every plate uses a distinct palette', new Set(palettes).size === 5);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const masterLoop = structure.cards.reduce((acc, c) => acc / gcd(acc, c.loop) * c.loop, 1);
  check('plate loops share a compact preview master loop (≤ 30 s)', masterLoop <= 30, `lcm(${structure.cards.map((c) => c.loop).join(', ')}) = ${masterLoop}s`);
  check('every palette has 6+ ramp steps', structure.cards.every((c) => c.ramp.length >= 6), structure.cards.map((c) => `${c.id}:${c.ramp.length}`).join(' '));
  check('plate canvases are square and backed at device resolution', structure.cards.every((c) => Math.abs(c.canvas.w - c.canvas.h) < 1.5 && c.canvas.bw === Math.round(c.canvas.w) && c.canvas.bh === Math.round(c.canvas.h)));
  check('desktop gallery lays out in 3 columns', structure.gridCols === 3, `columns=${structure.gridCols}`);
  check('notes panel shares the second row with plate 04', Math.abs(structure.notes.y - structure.cards[3].card.y) < 4 && structure.notes.x > structure.cards[3].card.x, `notes.y=${round(structure.notes.y, 1)} plate04.y=${round(structure.cards[3].card.y, 1)}`);
  check('gallery starts playing with live controls', structure.playing && structure.button.label === 'Pause motion' && structure.button.state === 'playing' && /^Live/.test(structure.button.status), `"${structure.button.label}" / "${structure.button.status}" / ${structure.cards.filter((c) => c.playing).length} instances self-driven`);
  check('desktop has no horizontal overflow', structure.scrollW <= structure.innerW, `${structure.scrollW} <= ${structure.innerW}`);
  check('gallery load produced no console errors', browser.consoleErrors.length === 0, browser.consoleErrors.join(' | '));

  /* Live playback: clock advances at ~1 s/s and every canvas visibly changes. */
  const snapshotExpr = `(() => window.__pixelGallery.items.map((it) => {
    const inst = it.inst, ctx = inst.canvas.getContext('2d');
    const d = ctx.getImageData(0, 0, inst.canvas.width, inst.canvas.height).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 37) { sum += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; n++; }
    return Math.round(sum / n * 100) / 100;
  }))()`;
  const t0 = await browser.evaluate('window.__pixelGallery.getElapsed()');
  const sig0 = await browser.evaluate(snapshotExpr);
  await browser.evaluate(sleepInPage(1300));
  const t1 = await browser.evaluate('window.__pixelGallery.getElapsed()');
  const sig1 = await browser.evaluate(snapshotExpr);
  const dElapsed = t1 - t0;
  check('playback clock advances in real time', dElapsed > 0.85 && dElapsed < 1.75, `+${round(dElapsed, 2)}s over ~1.3s wall`);
  const changed = sig0.map((v, i) => Math.abs(v - sig1[i]) > 0.02);
  check('every plate visibly animates while playing', changed.every(Boolean), changed.map((v, i) => `${structure.cards[i].id}:${v ? 'moved' : 'STATIC'}`).join(' '));

  /* Pause button: freezes clock and pixels, updates chrome; second click resumes. */
  const paused = await browser.evaluate(`(() => {
    const g = window.__pixelGallery, b = document.getElementById('motion-toggle');
    b.click();
    return { playing: g.isPlaying(), label: b.querySelector('.toggle-label').textContent, state: b.dataset.state, status: document.getElementById('motion-status-text').textContent, t: g.getElapsed() };
  })()`);
  const sigPaused0 = await browser.evaluate(snapshotExpr);
  await browser.evaluate(sleepInPage(650));
  const sigPaused1 = await browser.evaluate(snapshotExpr);
  const tPaused1 = await browser.evaluate('window.__pixelGallery.getElapsed()');
  check('pause button stops playback and updates chrome', !paused.playing && paused.label === 'Play motion' && paused.state === 'paused' && /^Paused/.test(paused.status), `"${paused.label}" / "${paused.status}"`);
  check('paused clock and pixels stay frozen', tPaused1 === paused.t && sigPaused0.every((v, i) => v === sigPaused1[i]), `dt=${round(tPaused1 - paused.t, 4)}s`);

  const resumed = await browser.evaluate(`(() => {
    const g = window.__pixelGallery, b = document.getElementById('motion-toggle');
    b.click();
    return { playing: g.isPlaying(), label: b.querySelector('.toggle-label').textContent, state: b.dataset.state, t: g.getElapsed() };
  })()`);
  await browser.evaluate(sleepInPage(1000));
  const sigResumed = await browser.evaluate(snapshotExpr);
  const tResumed = await browser.evaluate('window.__pixelGallery.getElapsed()');
  check('second click resumes playback', resumed.playing && resumed.label === 'Pause motion' && resumed.state === 'playing' && tResumed - resumed.t > 0.6 && sigResumed.some((v, i) => Math.abs(v - sigPaused1[i]) > 0.02), `+${round(tResumed - resumed.t, 2)}s`);

  /* Keyboard activation should toggle too (button is a real <button>). */
  const isButton = await browser.evaluate(`(() => { const b = document.getElementById('motion-toggle'); return b.tagName === 'BUTTON' && b.type === 'button' && b.tabIndex >= 0; })()`);
  check('motion toggle is a keyboard-focusable button', isButton);

  /* Loop seam, motion range and palette usage per PIXEL_GRADIENT_EXAMPLES. */
  await browser.evaluate('window.__pixelGallery.pause()');
  const visual = await browser.evaluate(`(() => {
    const g = window.__pixelGallery, out = {};
    const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    for (const item of g.items) {
      const inst = item.inst, ctx = inst.canvas.getContext('2d');
      const grab = (p) => { inst.setProgress(p); return ctx.getImageData(0, 0, inst.canvas.width, inst.canvas.height); };
      const diff = (a, b) => {
        let sum = 0, big = 0; const n = a.width * a.height;
        for (let i = 0; i < a.data.length; i += 4) {
          const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
          sum += d; if (d > 12) big++;
        }
        return { mean: sum / (n * 3), bigPct: big / n * 100 };
      };
      const a0 = grab(0), a1 = grab(1), a0b = grab(0), mid = grab(0.5);
      const seam = diff(a0, a1), noise = diff(a0, a0b), motion = diff(a0, mid);

      /* Deduplicate palette (Rose Window's lightest shard equals its background). */
      const seen = new Set(), pal = [];
      for (const c of [item.ex.background, ...item.ex.ramp]) if (!seen.has(c.toLowerCase())) { seen.add(c.toLowerCase()); pal.push(hex(c)); }
      const shares = new Array(pal.length).fill(0), present = new Array(pal.length).fill(0);
      const PHASES = 8;
      for (let pi = 0; pi < PHASES; pi++) {
        const img = grab(pi / PHASES), w = img.width, h = img.height, counts = new Array(pal.length).fill(0);
        let total = 0;
        for (let y = 1; y < h; y += 3) for (let x = 1; x < w; x += 3) {
          const i = (y * w + x) * 4, r = img.data[i], gg = img.data[i + 1], b = img.data[i + 2];
          let best = 0, bd = 1e9;
          for (let k = 0; k < pal.length; k++) { const d = Math.abs(pal[k][0] - r) + Math.abs(pal[k][1] - gg) + Math.abs(pal[k][2] - b); if (d < bd) { bd = d; best = k; } }
          counts[best]++; total++;
        }
        for (let k = 0; k < pal.length; k++) { const s = counts[k] / total; shares[k] += s / PHASES; if (s >= 0.004) present[k]++; }
      }
      out[item.ex.id] = {
        loop: inst.loop,
        seamMean: seam.mean, seamBig: seam.bigPct, noiseMean: noise.mean, noiseBig: noise.bigPct, motionMean: motion.mean,
        paletteSize: pal.length, bandsUsed: shares.filter((s) => s >= 0.002).length,
        bandsPerPhase: Math.min(...present.map((p, k) => (shares[k] >= 0.002 ? p : PHASES))),
        maxShare: Math.max(...shares)
      };
    }
    return out;
  })()`);
  for (const card of structure.cards) {
    const v = visual[card.id];
    const seamOk = v.seamMean <= Math.max(0.25, v.noiseMean * 3 + 0.05) && v.seamBig <= v.noiseBig * 2 + 0.05 && v.seamMean < v.motionMean * 0.03;
    check(`${card.index} ${card.id}: loop seam matches first frame`, seamOk, `seam Δ=${v.seamMean.toFixed(3)} vs redraw noise ${v.noiseMean.toFixed(3)} (mid-loop Δ=${v.motionMean.toFixed(1)})`);
    check(`${card.index} ${card.id}: visible motion across the loop`, v.motionMean >= 3, `half-loop mean Δ=${v.motionMean.toFixed(1)}`);
    check(`${card.index} ${card.id}: gradient uses 5+ palette colours with no dominant flat fill`, v.bandsUsed >= 5 && v.maxShare <= 0.85, `${v.bandsUsed}/${v.paletteSize} colours ≥0.2% mean, top colour ${(v.maxShare * 100).toFixed(1)}%`);
  }

  /* URL capture modes: fixed time frame */
  await browser.goto(galleryUrl + '?t=4.2');
  await browser.waitGallery();
  const fixed = await browser.evaluate(`(async () => {
    const g = window.__pixelGallery; const a = g.getElapsed();
    await new Promise((r) => setTimeout(r, 450));
    return { t: a, t2: g.getElapsed(), playing: g.isPlaying(), label: document.getElementById('motion-toggle').querySelector('.toggle-label').textContent };
  })()`);
  check('?t= pins the gallery to one frame', Math.abs(fixed.t - 4.2) < 1e-6 && fixed.t2 === fixed.t && !fixed.playing && fixed.label === 'Play motion', `t=${fixed.t}`);

  /* ------------------------------------------------------------------ */
  /* 3. Responsive layout at 900px (tablet) and 390px (mobile)           */
  /* ------------------------------------------------------------------ */
  for (const cfg of [{ w: 900, h: 1000, cols: 2, label: 'tablet 900px' }, { w: 390, h: 844, cols: 1, label: 'mobile 390px' }]) {
    await browser.resize(cfg.w, cfg.h, 1);
    await browser.raf2();
    const layout = await browser.evaluate(`(() => {
      const g = window.__pixelGallery, toggle = document.getElementById('motion-toggle');
      const cards = g.items.map((it) => { const r = it.article.getBoundingClientRect(), c = it.canvas.getBoundingClientRect(); return { y: r.top, bottom: r.bottom, x: r.left, w: r.width, cw: c.width, ch: c.height, bw: it.canvas.width, bh: it.canvas.height }; });
      const n = document.querySelector('.notes').getBoundingClientRect();
      return {
        cols: getComputedStyle(document.getElementById('gallery')).gridTemplateColumns.split(' ').length,
        cards, notes: { x: n.left, y: n.top, w: n.width, h: n.height, bottom: n.bottom },
        scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
        toggleVisible: toggle.getBoundingClientRect().width > 0 && toggle.getBoundingClientRect().left >= 0,
        pageH: document.documentElement.scrollHeight
      };
    })()`);
    check(`${cfg.label}: ${cfg.cols}-column grid, no horizontal overflow`, layout.cols === cfg.cols && layout.scrollW <= layout.innerW, `cols=${layout.cols} scrollW=${layout.scrollW} innerW=${layout.innerW} pageH=${layout.pageH}`);
    check(`${cfg.label}: canvases resize and stay square`, layout.cards.every((c) => Math.abs(c.cw - c.ch) < 1.5 && c.cw > 200 && Math.abs(c.bw - Math.round(c.cw)) <= 1 && Math.abs(c.bh - Math.round(c.ch)) <= 1), layout.cards.map((c) => `${Math.round(c.cw)}px`).join(' '));
    check(`${cfg.label}: motion toggle remains visible`, layout.toggleVisible);
    if (cfg.cols === 2) {
      const p5 = layout.cards[4];
      check('tablet: notes panel shares a row with plate 05 (no empty grid cell)', Math.abs(layout.notes.y - p5.y) < 4 && layout.notes.x > p5.x && Math.abs(layout.notes.w - p5.w) < 2.5, `notes.y=${round(layout.notes.y, 1)} plate05.y=${round(p5.y, 1)} | widths ${round(layout.notes.w, 1)} / ${round(p5.w, 1)}`);
      check('tablet: notes panel fits inside row 3 height', layout.notes.bottom <= p5.bottom + 6 && layout.notes.h > 300, `notes bottom ${round(layout.notes.bottom, 1)} vs card bottom ${round(p5.bottom, 1)}`);
    } else {
      const p5 = layout.cards[4];
      check('mobile: notes panel stacks directly below plate 05', layout.notes.y >= p5.bottom - 2 && Math.abs(layout.notes.x - p5.x) < 2 && layout.notes.bottom <= layout.pageH && layout.notes.h > 300, `notes.y=${round(layout.notes.y, 1)} vs card bottom ${round(p5.bottom, 1)}`);
    }
    check(`${cfg.label}: no console errors after resize`, browser.consoleErrors.length === 0, browser.consoleErrors.join(' | '));
  }

  /* ------------------------------------------------------------------ */
  /* 4. Reduced motion: gallery + engine defaults                        */
  /* ------------------------------------------------------------------ */
  await browser.resize(1440, 1000, 1);
  await browser.setReducedMotion(true);
  await browser.goto(galleryUrl);
  await browser.waitGallery();
  const rm = await browser.evaluate(`(() => {
    const g = window.__pixelGallery, b = document.getElementById('motion-toggle');
    return { playing: g.isPlaying(), label: b.querySelector('.toggle-label').textContent, state: b.dataset.state, status: document.getElementById('motion-status-text').textContent, t: g.getElapsed() };
  })()`);
  check('prefers-reduced-motion: gallery starts paused and says why', !rm.playing && rm.label === 'Play motion' && rm.state === 'paused' && /reduced-motion/.test(rm.status), `"${rm.status}"`);
  await browser.evaluate(`document.getElementById('motion-toggle').click()`);
  await browser.evaluate(sleepInPage(900));
  const rmAfter = await browser.evaluate(`(() => { const g = window.__pixelGallery, b = document.getElementById('motion-toggle'); return { playing: g.isPlaying(), label: b.querySelector('.toggle-label').textContent, state: b.dataset.state, status: document.getElementById('motion-status-text').textContent, t: g.getElapsed() }; })()`);
  check('prefers-reduced-motion: pressing Play overrides the preference', rmAfter.playing && rmAfter.t > rm.t + 0.5 && rmAfter.label === 'Pause motion' && rmAfter.state === 'playing', `elapsed +${round(rmAfter.t - rm.t, 2)}s`);

  const engineRm = await browser.evaluate(`(() => {
    const PG = window.PixelGradients;
    const mk = () => { const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;left:-2000px;top:0;width:200px;height:200px'; document.body.appendChild(c); return c; };
    const c1 = mk(), c2 = mk();
    const a = PG.mount(c1, { form: 'tiles' });
    const b = PG.mount(c2, { form: 'tiles', respectReducedMotion: false });
    const res = { defaultAutoplay: a.isPlaying(), forcedAutoplay: b.isPlaying(), alias: PG.create === PG.mount, forms: PG.forms.join(','), badFormThrows: false };
    try { PG.mount(mk(), { form: 'nope' }); } catch (e) { res.badFormThrows = /form must be one of/.test(String(e)); }
    a.destroy(); b.destroy(); a.pause();
    return res;
  })()`);
  check('engine honours reduced-motion by default', engineRm.defaultAutoplay === false);
  check('engine allows explicit override (respectReducedMotion:false)', engineRm.forcedAutoplay === true);
  check('engine validates form ids and exposes create alias', engineRm.alias && engineRm.badFormThrows && engineRm.forms === 'tiles,halftone,bars,pinwheel,contour', engineRm.forms);

  const engineWarn = await browser.evaluate(`(() => {
    const PG = window.PixelGradients;
    const warnings = [];
    const origWarn = console.warn;
    console.warn = function (...args) { warnings.push(args.map(String).join(' ')); };
    const mk = () => { const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;left:-2000px;top:0;width:200px;height:200px'; document.body.appendChild(c); return c; };
    try {
      const c1 = mk(); const a = PG.mount(c1, { form: 'tiles' }); a.destroy(); c1.remove();
      const empty = warnings.slice();
      warnings.length = 0;
      const c2 = mk(); const b = PG.mount(c2, { form: 'tiles', field: { waves: [{ amp: 0.2, kx: 1, ky: 0, speed: 0.5 }] } }); b.destroy(); c2.remove();
      const fractional = warnings.slice();
      warnings.length = 0;
      const c3 = mk(); const d = PG.mount(c3, { form: 'tiles', field: { blobs: [{ amp: 1, x: 0.5, y: 0.5 }], waves: [{ amp: 0.1, kx: 1, ky: 0, speed: 1 }] } }); d.destroy(); c3.remove();
      const clean = warnings.slice();
      return { empty, fractional, clean };
    } finally { console.warn = origWarn; }
  })()`);
  check('engine warns on empty fields and non-integer wave speeds', engineWarn.empty.some((w) => /no blobs or waves/.test(w)) && engineWarn.fractional.some((w) => /speed must be an integer/.test(w)) && engineWarn.clean.length === 0, `empty=${engineWarn.empty.length} fractional=${engineWarn.fractional.length} clean=${engineWarn.clean.length}`);
  await browser.setReducedMotion(false);

  /* Backing-store sizing under DPR 2: unstyled canvases must not feed ResizeObserver forever,
     and borders/padding/transforms must not inflate the canvas bitmap. */
  {
    const hidpi = await launch({ width: 900, height: 700, dpr: 2 });
    try {
      await hidpi.goto('data:text/html,<!doctype html><body style="margin:0"></body>');
      await hidpi.evaluate(engineSrc + '\n;true');
      const sizing = await hidpi.evaluate(`(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const make = (css) => { const c = document.createElement('canvas'); if (css) c.style.cssText = css; document.body.appendChild(c); return c; };
        const measure = (c) => { const r = c.getBoundingClientRect(); return { bw: c.width, bh: c.height, w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
        const c0 = make('');
        const a0 = PixelGradients.mount(c0, { form: 'tiles' });
        await wait(300);
        const unstable = measure(c0);
        a0.destroy(); c0.remove();
        const c1 = make('width:300px;height:150px;border:10px solid;padding:20px;box-sizing:border-box');
        const a1 = PixelGradients.mount(c1, { form: 'tiles' });
        await wait(80); const bordered = measure(c1); a1.destroy(); c1.remove();
        const c2 = make('width:300px;height:150px;border:10px solid;padding:20px');
        const a2 = PixelGradients.mount(c2, { form: 'tiles' });
        await wait(80); const padded = measure(c2); a2.destroy(); c2.remove();
        const c3 = make('width:300px;height:150px;transform:scale(.5);transform-origin:0 0');
        const a3 = PixelGradients.mount(c3, { form: 'tiles' });
        await wait(80); const transformed = measure(c3); a3.destroy(); c3.remove();
        return { unstable, bordered, padded, transformed };
      })()`);
      check('unstyled canvas stops growing at DPR 2', sizing.unstable.bw === 600 && sizing.unstable.bh === 300 && Math.abs(sizing.unstable.w - 300) < 1 && Math.abs(sizing.unstable.h - 150) < 1, `backing ${sizing.unstable.bw}×${sizing.unstable.bh}, box ${sizing.unstable.w}×${sizing.unstable.h}`);
      check('canvas sizing uses content box under borders, padding and transforms at DPR 2', sizing.bordered.bw === 480 && sizing.bordered.bh === 180 && Math.abs(sizing.bordered.w - 300) < 1 && sizing.padded.bw === 600 && sizing.padded.bh === 300 && Math.abs(sizing.padded.w - 360) < 1 && sizing.transformed.bw === 600 && sizing.transformed.bh === 300 && Math.abs(sizing.transformed.w - 150) < 1, JSON.stringify(sizing));
      check('hi-DPI sizing checks produced no console errors', hidpi.consoleErrors.length === 0, hidpi.consoleErrors.slice(0, 3).join(' | '));
    } finally {
      await hidpi.close();
    }
  }

  check('no console errors across the whole run', browser.consoleErrors.length === 0, browser.consoleErrors.slice(0, 4).join(' | '));
} catch (err) {
  fatal = err;
  check('verification run completed without exceptions', false, String(err && err.stack || err));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? ` — ${failed.length} FAILED` : ''}`);
if (failed.length) console.log(failed.map((f) => `  ✗ ${f.name}`).join('\n'));
process.exit(failed.length || fatal ? 1 : 0);
