#!/usr/bin/env node
// Render the pixel-gradients gallery, or one standalone config, to still + looping media.
// Usage:
//   node scripts/capture.mjs --poster poster.png --video preview.mp4 --gif preview.gif --readme-gif preview-readme.gif
//   node scripts/capture.mjs --config piece.json --poster piece.png --video piece.mp4
// Options: --width 1440  --height 720 (config mode)  --video-width 720  --crf 32  --fps 24  --gif-fps 10
//          --gif-width 720  --loop 24  --poster-time 2.4  --keep-frames
// --readme-gif writes a lightweight 420px / 8 fps / 64-colour GIF for README embedding (from the rendered frames).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './lib/cdp.mjs';
import { loadConfigFile } from './lib/config.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const skillDir = join(here, '..');
const cwd = process.env.INIT_CWD || process.cwd();
const require = createRequire(import.meta.url);
const PG = require(join(skillDir, 'engine', 'pixel-gradients.js'));

const opts = {
  config: null, poster: null, video: null, gif: null, readmeGif: null,
  width: 1440, height: 720, videoWidth: 720, crf: 32, fps: 24, gifFps: 10, gifWidth: 720, loop: 24, posterTime: 2.4, keepFrames: false
};
const flags = {
  '--config': 'config', '--width': 'width', '--height': 'height', '--video-width': 'videoWidth', '--crf': 'crf',
  '--fps': 'fps', '--gif-fps': 'gifFps', '--gif-width': 'gifWidth', '--loop': 'loop', '--poster-time': 'posterTime',
  '--poster': 'poster', '--video': 'video', '--gif': 'gif', '--readme-gif': 'readmeGif'
};
const pathFlags = new Set(['--config', '--poster', '--video', '--gif', '--readme-gif']);
const explicit = new Set();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === '--keep-frames') { opts.keepFrames = true; continue; }
  if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/capture.mjs [--poster out.png] [--video out.mp4] [--gif out.gif] [--readme-gif out.gif]');
    console.log('       node scripts/capture.mjs --config piece.json [--poster out.png] [--video out.mp4] [--gif out.gif]');
    console.log('Options: --width 1440  --height 720 (config mode, defaults to width)  --video-width 720  --crf 32  --fps 24  --gif-fps 10  --gif-width 720  --loop 24  --poster-time 2.4  --keep-frames');
    process.exit(0);
  }
  const key = flags[arg];
  if (!key || argv[i + 1] === undefined) { console.error(`Unknown or incomplete option: ${arg}`); process.exit(2); }
  explicit.add(key);
  opts[key] = pathFlags.has(arg) ? resolve(cwd, argv[++i]) : Number(argv[++i]);
}
if (!opts.poster && !opts.video && !opts.gif && !opts.readmeGif) {
  console.error('Nothing to capture. Pass at least one of --poster, --video, --gif, --readme-gif (or --help).');
  process.exit(2);
}

let piece = null;
let pieceDir = null;
if (opts.config) {
  try {
    const loaded = await loadConfigFile(opts.config);
    if (loaded.length !== 1) throw new Error(`--config expects one config object, found ${loaded.length}; run check.mjs for multi-config files`);
    piece = loaded[0] || {};
    if (!PG.forms.includes(piece.form)) throw new Error(`config.form must be one of ${PG.forms.join(', ')}`);
  } catch (err) {
    console.error(`Config error: ${err.message}`);
    process.exit(2);
  }
  if (!explicit.has('width')) opts.width = 720;
  if (!explicit.has('height')) opts.height = opts.width;
  if (!explicit.has('loop') && Number.isFinite(piece.loop) && piece.loop > 0) opts.loop = piece.loop;
  if (!explicit.has('videoWidth')) opts.videoWidth = Math.min(720, opts.width);
  if (!explicit.has('gifWidth')) opts.gifWidth = Math.min(720, opts.width);
} else if (explicit.has('height')) {
  console.error('--height is only used with --config (gallery height follows its content).');
  process.exit(2);
}
if (!(opts.width >= 320 && opts.height >= 320 && opts.videoWidth >= 320 && opts.crf >= 0 && opts.crf <= 51 && opts.fps >= 1 && opts.gifFps >= 1 && opts.gifWidth >= 240 && opts.loop > 0)) {
  console.error('Invalid numeric option.'); process.exit(2);
}

const galleryUrl = pathToFileURL(join(skillDir, 'examples', 'index.html')).href + '?autoplay=0&t=0';
const fmtMB = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' MB';
const fmtBytes = (n) => n >= 1024 * 1024 ? fmtMB(n) : (n / 1024).toFixed(0) + ' KB';
function ensureDir(file) { mkdirSync(dirname(file), { recursive: true }); }

function pngSize(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function run(cmd, args, label) {
  const started = Date.now();
  const res = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0) {
    console.error(`${label} failed (exit ${res.status}):\n${res.stderr.toString().split('\n').slice(-14).join('\n')}`);
    throw new Error(label + ' failed');
  }
  return ((Date.now() - started) / 1000).toFixed(1);
}

function pageUrl() {
  if (!piece) return galleryUrl;
  pieceDir = mkdtempSync(join(tmpdir(), 'pg-piece-'));
  const engineHref = pathToFileURL(join(skillDir, 'engine', 'pixel-gradients.js')).href;
  const cfg = JSON.stringify(piece).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000}
#piece{display:block;width:${opts.width}px;height:${opts.height}px}
</style></head><body><canvas id="piece"></canvas><script src="${engineHref}"></script><script>
var config = ${cfg};
window.__pieceInst = PixelGradients.mount(document.getElementById('piece'), Object.assign({}, config, {
  autoplay: false, motion: false, respectReducedMotion: false
}));
window.__pieceReady = true;
</script></body></html>`;
  const file = join(pieceDir, 'index.html');
  writeFileSync(file, html);
  return pathToFileURL(file).href;
}

const baseLoop = piece && Number.isFinite(piece.loop) && piece.loop > 0 ? piece.loop : 16;
const startAt = piece && Number.isFinite(piece.startAt) ? piece.startAt : 0;
const setFrame = (seconds) => piece
  ? `window.__pieceInst.setProgress(${(((startAt + seconds / baseLoop) % 1) + 1) % 1}); true`
  : `window.__pixelGallery.setTime(${seconds}, { live: true }); true`;

const browser = await launch({ width: opts.width, height: piece ? opts.height : 1000, dpr: 1 });
let framesDir = null;
try {
  const url = pageUrl();
  await browser.goto(url);
  if (piece) {
    await browser.evaluate(`new Promise((resolve, reject) => {
      const started = performance.now();
      const timer = setInterval(() => {
        if (window.__pieceReady) { clearInterval(timer); requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))); }
        else if (performance.now() - started > 15000) { clearInterval(timer); reject(new Error('piece never became ready')); }
      }, 20);
    })`);
    if (browser.consoleErrors.length) throw new Error('piece page error: ' + browser.consoleErrors.join(' | '));
  } else {
    await browser.waitGallery();
  }
  const dims = piece
    ? { height: opts.height, width: opts.width, loops: [baseLoop], count: 1 }
    : await browser.evaluate(`(() => {
        const colophon = document.querySelector('.colophon').getBoundingClientRect();
        const g = window.__pixelGallery;
        return {
          height: Math.ceil(Math.max(document.documentElement.scrollHeight, colophon.bottom + window.scrollY + 22)),
          width: window.innerWidth,
          loops: g.items.map((it) => it.ex.loop), count: g.items.length
        };
      })()`);
  const height = dims.height;
  if (!piece) {
    await browser.resize(opts.width, height, 1);
    await browser.raf2();
  }
  console.log(piece
    ? `Piece: ${opts.width}x${height} CSS px, ${piece.name || piece.id || piece.form}, loop ${baseLoop}s`
    : `Gallery: ${opts.width}×${height} CSS px, ${dims.count} plates, loops ${dims.loops.join('/')}s`);

  if (opts.video || opts.gif || opts.readmeGif) {
    const misaligned = dims.loops.filter((l) => Math.abs(opts.loop / l - Math.round(opts.loop / l)) > 1e-9);
    if (misaligned.length) {
      console.warn(`Warning: --loop ${opts.loop} is not a multiple of every loop (${dims.loops.join(', ')}); the preview will jump at the wrap.`);
    }
  }

  if (opts.poster) {
    await browser.evaluate(setFrame(opts.posterTime));
    await browser.raf2();
    const png = await browser.screenshot({ format: 'png' });
    ensureDir(opts.poster);
    writeFileSync(opts.poster, png);
    const size = pngSize(png);
    console.log(`Poster: ${opts.poster} (${size.width}×${size.height}, ${fmtBytes(png.length)}, t=${opts.posterTime}s)`);
  }

  if (opts.video || opts.gif || opts.readmeGif) {
    framesDir = mkdtempSync(join(tmpdir(), 'pg-frames-'));
    const total = Math.round(opts.loop * opts.fps);
    const t0 = Date.now();
    for (let i = 0; i < total; i++) {
      const t = i / opts.fps;
      await browser.evaluate(setFrame(t));
      await browser.raf2();
      const png = await browser.screenshot({ format: 'png' });
      writeFileSync(join(framesDir, `frame-${String(i).padStart(5, '0')}.png`), png);
      if (i === 0 || i === total - 1 || (i + 1) % 60 === 0) process.stdout.write(`\rFrames: ${i + 1}/${total} (${((Date.now() - t0) / 1000).toFixed(0)}s)   `);
    }
    process.stdout.write('\n');

    const input = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(opts.fps), '-i', join(framesDir, 'frame-%05d.png')];

    if (opts.video) {
      ensureDir(opts.video);
      const videoW = Math.trunc(opts.videoWidth / 2) * 2;
      const videoH = Math.round(videoW * height / opts.width / 2) * 2;
      const scale = `scale=${videoW}:${videoH}:flags=lanczos`;
      const secs = run('ffmpeg', [...input, '-vf', scale, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(opts.crf), '-pix_fmt', 'yuv420p', '-r', String(opts.fps), '-movflags', '+faststart', '-an', opts.video], 'MP4 encode');
      console.log(`Video:  ${opts.video} (${videoW}×${videoH}, ${opts.fps} fps, ${total} frames, CRF ${opts.crf}, ${fmtMB(statSync(opts.video).size)}, ffmpeg ${secs}s)`);
    }

    if (opts.gif) {
      ensureDir(opts.gif);
      const gifRate = Math.min(opts.gifFps, opts.fps);
      const gifH = Math.round(opts.gifWidth * height / opts.width / 2) * 2;
      const filter = [
        `fps=${gifRate}`,
        `scale=${opts.gifWidth}:${gifH}:flags=lanczos`,
        'split[s0][s1]',
        '[s0]palettegen=max_colors=112:stats_mode=diff:reserve_transparent=0[p]',
        '[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle'
      ].join(',');
      const secs = run('ffmpeg', [...input, '-vf', filter, '-loop', '0', opts.gif], 'GIF encode');
      console.log(`GIF:    ${opts.gif} (${opts.gifWidth}×${gifH}, ${gifRate} fps, ${Math.round(opts.loop * gifRate)} frames, ${fmtMB(statSync(opts.gif).size)}, ffmpeg ${secs}s)`);
    }

    if (opts.readmeGif) {
      ensureDir(opts.readmeGif);
      const rate = 8, width = 420, gifH = Math.round(width * height / opts.width / 2) * 2;
      const filter = [
        `fps=${rate}`,
        `scale=${width}:${gifH}:flags=lanczos`,
        'split[s0][s1]',
        '[s0]palettegen=max_colors=64:stats_mode=diff:reserve_transparent=0[p]',
        '[s1][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle'
      ].join(',');
      const secs = run('ffmpeg', [...input, '-vf', filter, '-loop', '0', opts.readmeGif], 'README GIF encode');
      console.log(`README GIF: ${opts.readmeGif} (${width}×${gifH}, ${rate} fps, ${Math.round(opts.loop * rate)} frames, ${fmtMB(statSync(opts.readmeGif).size)}, ffmpeg ${secs}s)`);
    }
  }
} finally {
  await browser.close();
  if (framesDir) {
    if (opts.keepFrames) console.log(`Frames kept in ${framesDir}`);
    else try { rmSync(framesDir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
  if (pieceDir) try { rmSync(pieceDir, { recursive: true, force: true }); } catch { /* best effort */ }
}
