// Zero-dependency Chrome DevTools Protocol driver for the pixel-gradients scripts.
// Needs only Node 22+ (built-in WebSocket + fetch) and a local Chromium/Chrome binary.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const candidates = [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/microsoft-edge',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return 'chromium';
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launch({ width = 1440, height = 1000, dpr = 1 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'pg-cdp-'));
  const proc = spawn(findChromium(), [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--disable-dev-shm-usage', '--mute-audio', '--force-color-profile=srgb',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'
  ], { stdio: 'ignore' });

  let port = 0;
  for (let i = 0; i < 150 && !port; i++) {
    try {
      const raw = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8');
      port = parseInt(raw.split('\n')[0], 10) || 0;
    } catch { /* not written yet */ }
    if (!port) await sleep(80);
  }
  if (!port) { proc.kill('SIGKILL'); throw new Error('Chromium did not start (no DevToolsActivePort)'); }

  let version;
  for (let i = 0; i < 60 && !version; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) version = await res.json();
    } catch { /* retry */ }
    if (!version) await sleep(80);
  }
  if (!version) { proc.kill('SIGKILL'); throw new Error('Chromium DevTools endpoint never answered'); }

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('CDP socket failed')); });

  let nextId = 1;
  const pending = new Map();
  const waiters = new Set();
  const consoleErrors = [];
  let sessionId = null;

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message + ' ' + JSON.stringify(msg.error.data || '')));
      else resolve(msg.result);
      return;
    }
    if (msg.method) {
      for (const w of Array.from(waiters)) {
        if (w.method === msg.method && (!w.sessionId || w.sessionId === msg.sessionId)) {
          waiters.delete(w);
          clearTimeout(w.timer);
          w.resolve(msg.params);
        }
      }
      if (sessionId && msg.sessionId === sessionId) {
        if (msg.method === 'Runtime.exceptionThrown') {
          const d = msg.params.exceptionDetails;
          consoleErrors.push('exception: ' + d.text + ' ' + (d.exception && d.exception.description || ''));
        }
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          consoleErrors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description).join(' '));
        }
        if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
          consoleErrors.push('log: ' + msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
        }
      }
    }
  };

  function send(method, params = {}, sid) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }));
    });
  }

  function waitFor(method, sid, timeout = 25000) {
    return new Promise((resolve, reject) => {
      const w = { method, sessionId: sid, resolve, timer: 0 };
      w.timer = setTimeout(() => { waiters.delete(w); reject(new Error('timeout waiting for ' + method)); }, timeout);
      waiters.add(w);
    });
  }

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const attached = await send('Target.attachToTarget', { targetId, flatten: true });
  sessionId = attached.sessionId;
  const s = (method, params) => send(method, params, sessionId);

  await s('Page.enable');
  await s('Runtime.enable');
  await s('Log.enable');
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });

  async function evaluate(expression) {
    const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error('evaluate failed: ' + (d.exception && d.exception.description || d.text));
    }
    return r.result.value;
  }

  async function goto(url) {
    const loaded = waitFor('Page.loadEventFired', sessionId);
    await s('Page.navigate', { url });
    await loaded;
  }

  async function reload() {
    const loaded = waitFor('Page.loadEventFired', sessionId);
    await s('Page.reload', { ignoreCache: true });
    await loaded;
  }

  async function waitGallery() {
    await evaluate(`new Promise((resolve, reject) => {
      const started = performance.now();
      const timer = setInterval(() => {
        if (window.__pixelGallery && window.__pixelGallery.ready) {
          clearInterval(timer);
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)));
        } else if (performance.now() - started > 15000) {
          clearInterval(timer);
          reject(new Error('__pixelGallery never became ready'));
        }
      }, 20);
    })`);
  }

  async function raf2() {
    await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  }

  async function resize(w, h, deviceScaleFactor = dpr) {
    await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor, mobile: false });
  }

  async function setReducedMotion(enabled) {
    await s('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: enabled ? 'reduce' : 'no-preference' }]
    });
  }

  async function screenshot({ format = 'png', quality, clip, optimizeForSpeed = false } = {}) {
    const params = { format, fromSurface: true, captureBeyondViewport: true };
    if (format === 'jpeg') params.quality = quality == null ? 92 : quality;
    if (clip) params.clip = clip;
    if (optimizeForSpeed) params.optimizeForSpeed = true;
    const { data } = await s('Page.captureScreenshot', params);
    return Buffer.from(data, 'base64');
  }

  async function close() {
    try { await send('Browser.close'); } catch { /* already gone */ }
    try { ws.close(); } catch { /* ignore */ }
    await sleep(100);
    proc.kill('SIGKILL');
    await sleep(100);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  return {
    send, s, evaluate, goto, reload, waitGallery, raf2, resize, setReducedMotion,
    screenshot, close, consoleErrors,
    clearErrors() { consoleErrors.length = 0; }
  };
}
