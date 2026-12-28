#!/usr/bin/env node
// Fast field-level check for any pixel-gradients config file. Runs in plain Node, no browser.
// Usage: node scripts/check.mjs <config.json|config.js|config.mjs> [...]
// With no file argument it checks the shipped examples.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { configLabel, loadConfigFile } from './lib/config.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const skillDir = join(here, '..');
const require = createRequire(import.meta.url);
const engine = require(join(skillDir, 'engine', 'pixel-gradients.js'));

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node scripts/check.mjs [config.json|config.js|config.mjs ...]');
  console.log('Accepts a single config object, an array, or { configs | examples | plates: [...] }.');
  process.exit(0);
}

const files = args.length ? args : [join(skillDir, 'examples', 'examples.js')];
const configs = [];
try {
  for (const file of files) {
    const loaded = await loadConfigFile(resolve(process.cwd(), file));
    for (const config of loaded) configs.push({ config, file });
  }
} catch (err) {
  console.error(`check: ${err.message}`);
  process.exit(1);
}
if (!configs.length) {
  console.error('check: no configs found');
  process.exit(1);
}

const GRID = 60;
const PHASES = 8;
const SEAM_TOLERANCE = 1e-6;
const TOP_SHARE_LIMIT = 0.85;
const MIN_BANDS = 5;
const MIN_BAND_SHARE = 0.002;

function pct(x) { return (x * 100).toFixed(1) + '%'; }
function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
function bandOf(f, n) {
  const idx = Math.floor(f * n);
  return idx < 0 ? 0 : idx >= n ? n - 1 : idx;
}

let failedCount = 0;
let warnedCount = 0;

configs.forEach(({ config, file }, i) => {
  const label = configLabel(config, i, configs.length === 1 ? 'config' : 'config');
  const cfg = config || {};
  const failures = [];
  const warnings = [];

  if (!engine.forms.includes(cfg.form)) {
    console.log(`\n${i + 1}. ${label}`);
    console.log(`  FAIL  config.form must be one of ${engine.forms.join(', ')} (got ${JSON.stringify(cfg.form)})`);
    failedCount++;
    return;
  }

  const ramp = Array.isArray(cfg.ramp) && cfg.ramp.length ? cfg.ramp : engine.defaultRamp;
  const background = cfg.background || '#16130f';
  const seed = Number.isFinite(cfg.seed) ? Math.round(cfg.seed) : 1;
  const loop = Number.isFinite(cfg.loop) && cfg.loop > 0 ? cfg.loop : 16;
  const fieldConfig = cfg.field || {};
  const blobs = Array.isArray(fieldConfig.blobs) ? fieldConfig.blobs : [];
  const waves = Array.isArray(fieldConfig.waves) ? fieldConfig.waves : [];
  const gridLabel = cfg.form === 'contour'
    ? `res ${cfg.res || engine.formDefaults.contour.res}`
    : `cols ${cfg.cols || engine.formDefaults[cfg.form].cols}`;

  if (!blobs.length && !waves.length) warnings.push('field has no blobs or waves (flat field)');
  waves.forEach((w, wi) => {
    const speed = w && Number.isFinite(w.speed) ? w.speed : 1;
    if (Math.abs(speed - Math.round(speed)) > 1e-9) {
      warnings.push(`wave[${wi}].speed ${speed} is not an integer; it breaks the loop seam`);
    }
  });
  if (ramp.length < 6) warnings.push(`ramp has ${ramp.length} stops; aim for 6–9`);
  if (ramp.length > 9) warnings.push(`ramp has ${ramp.length} stops; more than 9 loses the banded look`);

  const field = engine._internals.makeField(fieldConfig, seed);
  const values = [];
  const bandCounts = new Array(ramp.length).fill(0);
  let nonFinite = 0;

  for (let ph = 0; ph < PHASES; ph++) {
    const phase = ph / PHASES;
    for (let r = 0; r < GRID; r++) {
      const v = (r + 0.5) / GRID;
      for (let c = 0; c < GRID; c++) {
        const u = (c + 0.5) / GRID;
        const f = field(u, v, phase);
        if (!Number.isFinite(f)) { nonFinite++; continue; }
        values.push(f);
        bandCounts[bandOf(f, ramp.length)]++;
      }
    }
  }

  let seamMax = 0, seamMean = 0;
  for (let r = 0; r < GRID; r++) {
    const v = (r + 0.5) / GRID;
    for (let c = 0; c < GRID; c++) {
      const u = (c + 0.5) / GRID;
      const d = Math.abs(field(u, v, 0) - field(u, v, 1));
      if (Number.isFinite(d)) { seamMax = Math.max(seamMax, d); seamMean += d; }
      else nonFinite++;
    }
  }
  seamMean /= GRID * GRID;

  if (nonFinite > 0) failures.push(`field produced ${nonFinite} non-finite sample(s)`);
  if (seamMax > SEAM_TOLERANCE || seamMean > SEAM_TOLERANCE) {
    failures.push(`loop seam is broken (max Δ ${seamMax.toFixed(4)} > ${SEAM_TOLERANCE})`);
  }

  const sorted = values.slice().sort((a, b) => a - b);
  const total = values.length || 1;
  const median = quantile(sorted, 0.5);
  const p05 = quantile(sorted, 0.05);
  const p95 = quantile(sorted, 0.95);
  const min = sorted[0], max = sorted[sorted.length - 1];
  let clip0 = 0, clip1 = 0;
  for (const f of values) { if (f <= 0) clip0++; else if (f >= 1) clip1++; }
  clip0 /= total; clip1 /= total;

  const shares = bandCounts.map((n) => n / total);
  const used = shares.filter((s) => s >= MIN_BAND_SHARE).length;
  let topIndex = 0;
  for (let k = 1; k < shares.length; k++) if (shares[k] > shares[topIndex]) topIndex = k;
  const topShare = shares[topIndex];

  if (topShare > TOP_SHARE_LIMIT) {
    failures.push(`one colour fills ${pct(topShare)} of field samples (> ${pct(TOP_SHARE_LIMIT)}): ${ramp[topIndex]}`);
  }
  if (used < MIN_BANDS) {
    warnings.push(`only ${used}/${ramp.length} bands hold ≥ ${pct(MIN_BAND_SHARE)} of field samples (aim for ${MIN_BANDS}+)`);
  }

  console.log(`\n${i + 1}. ${label}  [${cfg.form} · ${gridLabel} · loop ${loop}s · seed ${seed} · ${file}]`);
  console.log(`  field   median ${median.toFixed(3)} · p05 ${p05.toFixed(3)} · p95 ${p95.toFixed(3)} · min ${min.toFixed(3)} · max ${max.toFixed(3)}`);
  console.log(`  clip    at 0 ${pct(clip0)} · at 1 ${pct(clip1)} · total ${pct(clip0 + clip1)}`);
  console.log(`  seam    max Δ ${seamMax.toExponential(2)} · mean Δ ${seamMean.toExponential(2)} · ${seamMax <= SEAM_TOLERANCE && seamMean <= SEAM_TOLERANCE ? 'OK' : 'BROKEN'}`);
  console.log(`  bands   ${used}/${ramp.length} used · top ${ramp[topIndex]} at ${pct(topShare)} · ground ${background} (excluded)`);
  console.log(`          ` + ramp.map((hex, k) => `${hex} ${pct(shares[k])}`).join(' · '));
  for (const w of warnings) console.log(`  warn    ${w}`);
  for (const f of failures) console.log(`  FAIL    ${f}`);
  if (!failures.length) console.log('  PASS');
  warnedCount += warnings.length;
  failedCount += failures.length ? 1 : 0;
});

console.log(`\n${configs.length - failedCount}/${configs.length} configs passed${warnedCount ? ` (${warnedCount} warning${warnedCount === 1 ? '' : 's'})` : ''}${failedCount ? ` — ${failedCount} FAILED` : ''}`);
process.exit(failedCount ? 1 : 0);
