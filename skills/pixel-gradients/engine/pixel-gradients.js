/*!
 * pixel-gradients.js — v1.0.0
 * Five field-driven, seamlessly looping pixel-gradient renderers.
 * Zero dependencies. UMD: window.PixelGradients or module.exports.
 *
 *   const art = PixelGradients.mount(canvas, config);
 *   art.play(); art.pause(); art.toggle(); art.seek(seconds); art.setProgress(0.25);
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PixelGradients = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TAU = Math.PI * 2;
  var VERSION = '1.0.0';

  var FORM_IDS = ['tiles', 'halftone', 'bars', 'pinwheel', 'contour'];
  var FORM_DEFAULTS = {
    tiles: { cols: 30 },
    halftone: { cols: 30 },
    bars: { cols: 26 },
    pinwheel: { cols: 18 },
    contour: { res: 100 }
  };

  var DEFAULT_RAMP = ['#f6e8d5', '#e8b796', '#c9856d', '#7f5b6c', '#2b1e35'];
  var DEFAULT_BACKGROUND = '#16130f';

  /* ------------------------------------------------------------------ */
  /* Math helpers                                                        */
  /* ------------------------------------------------------------------ */

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  function num(v, fallback) { return typeof v === 'number' && isFinite(v) ? v : fallback; }
  function px(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }

  /* Layout content box in CSS px: ignores transforms and excludes border/padding. */
  function measureContentBox(canvas) {
    if (typeof getComputedStyle === 'function') {
      var cs = getComputedStyle(canvas);
      if (cs && cs.display === 'none') return null;
      var w = parseFloat(cs.width), h = parseFloat(cs.height);
      if (isFinite(w) && isFinite(h) && w > 0 && h > 0) {
        if (cs.boxSizing === 'border-box') {
          w -= px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
          h -= px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
        }
        if (w > 0 && h > 0) return { w: w, h: h };
      }
    }
    var rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return { w: rect.width, h: rect.height };
    return null;
  }

  /* Deterministic 2D hash in [0, 1). Used for static per-cell grain, never per frame. */
  function hash2(x, y, seed) {
    var h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul((seed | 0) + 0x9e37, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  /* Smooth value noise in [0, 1) for static organic grain. */
  function valueNoise(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf);
    var v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi, seed);
    var b = hash2(xi + 1, yi, seed);
    var c = hash2(xi, yi + 1, seed);
    var d = hash2(xi + 1, yi + 1, seed);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  /* ------------------------------------------------------------------ */
  /* Scalar field                                                        */
  /* ------------------------------------------------------------------ */

  /*
   * The field is a scalar in [0, 1] built from three ingredients:
   *   blobs  — gaussian masses (amp > 0 → high end of ramp, amp < 0 → low end)
   *   waves  — travelling sine waves
   *   grain  — static value noise that breaks up band edges
   * Every time-dependent term uses theta = 2π·phase, so phase 0 and 1 match exactly.
   */
  function warnField(fc) {
    if (typeof console === 'undefined' || !console.warn) return;
    var blobs = Array.isArray(fc.blobs) ? fc.blobs : [];
    var waves = Array.isArray(fc.waves) ? fc.waves : [];
    if (!blobs.length && !waves.length) {
      console.warn('PixelGradients: field has no blobs or waves; the plate will render as a flat fill.');
    }
    for (var i = 0; i < waves.length; i++) {
      var speed = waves[i] && waves[i].speed;
      if (typeof speed === 'number' && isFinite(speed) && Math.abs(speed - Math.round(speed)) > 1e-9) {
        console.warn('PixelGradients: field.waves[' + i + '].speed must be an integer (got ' + speed + '); a fractional speed breaks the loop seam.');
      }
    }
  }

  function makeField(fieldConfig, seed) {
    var fc = fieldConfig || {};
    warnField(fc);
    var blobs = Array.isArray(fc.blobs) ? fc.blobs : [];
    var waves = Array.isArray(fc.waves) ? fc.waves : [];
    var warp = num(fc.warp, 0.06);
    var warpFreq = num(fc.warpFreq, 1.0);
    var grain = num(fc.grain, 0.03);
    var bias = num(fc.bias, 0.5);
    var contrast = num(fc.contrast, 1.0);
    var seedU = ((seed % 97) + 1) * 0.173 + 3.1;

    return function field(u, v, phase) {
      var th = phase * TAU;

      /* Two-loop domain warp: periodic in phase, so it never snaps at the loop seam. */
      var wa = Math.sin(TAU * (v * warpFreq + 0.13) + th + 0.4) * 0.62
             + Math.sin(TAU * (v * warpFreq * 2.1 - u * 0.75) - th + 1.3) * 0.38;
      var wb = Math.cos(TAU * (u * warpFreq - 0.09) + th + 0.7) * 0.62
             + Math.cos(TAU * (u * warpFreq * 1.8 + v * 0.85) - th + 2.2) * 0.38;
      var uu = u + warp * wa;
      var vv = v + warp * wb;

      var s = 0;
      var i, b, ph, orbit, pulse, rx, ry, dx, dy;

      for (i = 0; i < blobs.length; i++) {
        b = blobs[i];
        ph = num(b.phase, 0);
        orbit = num(b.orbit, 0);
        pulse = num(b.pulse, 0);
        var cx = num(b.x, 0.5) + orbit * Math.cos(th + ph);
        var cy = num(b.y, 0.5) + orbit * Math.sin(th + ph);
        rx = Math.max(0.02, num(b.rx, 0.3) * (1 + pulse * Math.sin(th + ph * 1.3 + 0.5)));
        ry = Math.max(0.02, num(b.ry, 0.3) * (1 + pulse * Math.cos(th + ph * 0.8)));
        dx = (uu - cx) / rx;
        dy = (vv - cy) / ry;
        s += num(b.amp, 0) * Math.exp(-(dx * dx + dy * dy) * num(b.falloff, 1.6));
      }

      for (i = 0; i < waves.length; i++) {
        var w = waves[i];
        s += num(w.amp, 0) * Math.sin(
          TAU * (num(w.kx, 1) * uu + num(w.ky, 0) * vv)
          + num(w.phase, 0)
          + num(w.speed, 1) * th
        );
      }

      if (grain) {
        s += grain * (valueNoise(uu * 3.2 + seedU, vv * 3.2 - seedU, seed) * 2 - 1);
      }

      return clamp01(bias + s * contrast);
    };
  }

  /* ------------------------------------------------------------------ */
  /* Drawing helpers                                                     */
  /* ------------------------------------------------------------------ */

  function addRoundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    if (r < 0.05) { ctx.rect(x, y, w, h); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function addSeg(path, ax, ay, bx, by) {
    path.moveTo(ax, ay);
    path.lineTo(bx, by);
  }

  function fillBackground(ctx, inst) {
    ctx.fillStyle = inst.config.background;
    ctx.fillRect(0, 0, inst.cssW, inst.cssH);
  }

  function band(f, n) {
    var idx = Math.floor(f * n);
    return idx < 0 ? 0 : idx >= n ? n - 1 : idx;
  }

  /* ------------------------------------------------------------------ */
  /* Form 1 — Tile mosaic                                                */
  /* ------------------------------------------------------------------ */

  function renderTiles(ctx, inst, phase) {
    var cfg = inst.config, p = cfg.params, ramp = cfg.ramp, n = ramp.length;
    var w = inst.cssW, h = inst.cssH;
    var cols = inst.gridCols, rows = inst.gridRows;
    var cw = w / cols, ch = h / rows;
    var gap = num(p.gap, 0.04);
    var radius = num(p.radius, 0.04);
    var jitter = num(p.jitter, 0.018);
    var field = inst.field, seed = cfg.seed;

    fillBackground(ctx, inst);

    /* Collect tiles by colour band, then fill one compound path per band. */
    var buckets = new Array(n);
    for (var k = 0; k < n; k++) buckets[k] = [];
    for (var r = 0; r < rows; r++) {
      var v = (r + 0.5) / rows;
      var y = r * ch + (ch * gap) / 2;
      var th = ch * (1 - gap);
      for (var c = 0; c < cols; c++) {
        var u = (c + 0.5) / cols;
        var f = clamp01(field(u, v, phase) + (hash2(c, r, seed) - 0.5) * jitter);
        buckets[band(f, n)].push(c * cw + (cw * gap) / 2, y, cw * (1 - gap), th);
      }
    }
    for (k = 0; k < n; k++) {
      var tiles = buckets[k];
      if (!tiles.length) continue;
      ctx.fillStyle = ramp[k];
      ctx.beginPath();
      for (var t = 0; t < tiles.length; t += 4) {
        addRoundRect(ctx, tiles[t], tiles[t + 1], tiles[t + 2], tiles[t + 3], Math.min(tiles[t + 2], tiles[t + 3]) * radius);
      }
      ctx.fill();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Form 2 — Halftone dots                                              */
  /* ------------------------------------------------------------------ */

  function renderHalftone(ctx, inst, phase) {
    var cfg = inst.config, p = cfg.params, ramp = cfg.ramp, n = ramp.length;
    var w = inst.cssW, h = inst.cssH;
    var cols = inst.gridCols, rows = inst.gridRows;
    var cw = w / cols, ch = h / rows;
    var cell = Math.min(cw, ch);
    var minR = num(p.minRadius, 0.015);
    var maxR = num(p.maxRadius, 0.74);
    var curve = num(p.radiusCurve, 0.95);
    var jitter = num(p.jitter, 0.006);
    var field = inst.field, seed = cfg.seed;

    fillBackground(ctx, inst);

    /* Small diamonds live at lattice corners; dots cover them wherever the field is dense.
       These glints are the engine's only translucent mark (solid ramp colour at glintAlpha). */
    if (p.glints !== false) {
      ctx.save();
      ctx.globalAlpha = num(p.glintAlpha, 0.55);
      ctx.fillStyle = p.glintColor || ramp[Math.min(2, n - 1)];
      var gx = cw * num(p.glintSize, 0.11);
      var gy = ch * num(p.glintSize, 0.14);
      ctx.beginPath();
      for (var gr = 0; gr <= rows; gr++) {
        for (var gc = 0; gc <= cols; gc++) {
          var gxp = gc * cw, gyp = gr * ch;
          ctx.moveTo(gxp, gyp - gy);
          ctx.lineTo(gxp + gx, gyp);
          ctx.lineTo(gxp, gyp + gy);
          ctx.lineTo(gxp - gx, gyp);
          ctx.closePath();
        }
      }
      ctx.fill();
      ctx.restore();
    }

    /* Collect dots by colour band, then fill one path per band. */
    var buckets = new Array(n);
    for (var k = 0; k < n; k++) buckets[k] = [];
    for (var r = 0; r < rows; r++) {
      var v = (r + 0.5) / rows;
      var cy = (r + 0.5) * ch;
      for (var c = 0; c < cols; c++) {
        var u = (c + 0.5) / cols;
        var f = clamp01(field(u, v, phase) + (hash2(c, r, seed) - 0.5) * jitter);
        var radius = cell * (minR + (maxR - minR) * Math.pow(f, curve));
        if (radius < 0.35) continue;
        var bucket = buckets[band(f, n)];
        bucket.push((c + 0.5) * cw, cy, radius);
      }
    }
    for (k = 0; k < n; k++) {
      var dots = buckets[k];
      if (!dots.length) continue;
      ctx.fillStyle = ramp[k];
      ctx.beginPath();
      for (var d = 0; d < dots.length; d += 3) {
        ctx.moveTo(dots[d] + dots[d + 2], dots[d + 1]);
        ctx.arc(dots[d], dots[d + 1], dots[d + 2], 0, TAU);
      }
      ctx.fill();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Form 3 — Staggered capsule bars                                     */
  /* ------------------------------------------------------------------ */

  function renderBars(ctx, inst, phase) {
    var cfg = inst.config, p = cfg.params, ramp = cfg.ramp, n = ramp.length;
    var w = inst.cssW, h = inst.cssH;
    var cols = inst.gridCols, rows = inst.gridRows;
    var cw = w / cols, ch = h / rows;
    var cutoff = num(p.cutoff, 0.09);
    var curve = num(p.curve, 0.9);
    var minW = num(p.minWidth, 0.1);
    var maxW = num(p.maxWidth, 0.88);
    var minH = num(p.minHeight, 0.2);
    var maxH = num(p.maxHeight, 0.64);
    var stagger = num(p.stagger, 0.5);
    var jitter = num(p.jitter, 0.015);
    var field = inst.field, seed = cfg.seed;

    fillBackground(ctx, inst);

    /* Collect capsules by colour band, then fill one compound path per band. */
    var buckets = new Array(n);
    for (var k = 0; k < n; k++) buckets[k] = [];
    for (var r = 0; r < rows; r++) {
      var v = (r + 0.5) / rows;
      var cy = (r + 0.5) * ch;
      var offset = (r % 2 ? stagger : 0) * cw;
      /* One extra cell each side keeps staggered rows full-bleed. */
      for (var c = -1; c <= cols; c++) {
        var cx = (c + 0.5) * cw + offset;
        var u = cx / w;
        var f = clamp01(field(u, v, phase) + (hash2(c, r, seed) - 0.5) * jitter);
        if (f < cutoff) continue;
        var e = Math.pow((f - cutoff) / (1 - cutoff), curve);
        var bw = cw * (minW + (maxW - minW) * e);
        var bh = ch * (minH + (maxH - minH) * e);
        buckets[band(f, n)].push(cx - bw / 2, cy - bh / 2, bw, bh);
      }
    }
    for (k = 0; k < n; k++) {
      var bars = buckets[k];
      if (!bars.length) continue;
      ctx.fillStyle = ramp[k];
      ctx.beginPath();
      for (var b = 0; b < bars.length; b += 4) {
        addRoundRect(ctx, bars[b], bars[b + 1], bars[b + 2], bars[b + 3], Math.min(bars[b + 2], bars[b + 3]) / 2);
      }
      ctx.fill();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Form 4 — Pinwheel shards (four triangles per cell)                  */
  /* ------------------------------------------------------------------ */

  function renderPinwheel(ctx, inst, phase) {
    var cfg = inst.config, p = cfg.params, ramp = cfg.ramp, n = ramp.length;
    var w = inst.cssW, h = inst.cssH;
    var cols = inst.gridCols, rows = inst.gridRows;
    var cw = w / cols, ch = h / rows;
    var jitter = num(p.jitter, 0.016);
    var field = inst.field, seed = cfg.seed;

    fillBackground(ctx, inst);

    for (var r = 0; r < rows; r++) {
      var y = r * ch;
      var v = (r + 0.5) / rows;
      for (var c = 0; c < cols; c++) {
        var x = c * cw;
        var u = (c + 0.5) / cols;
        var cx = x + cw / 2, cy = y + ch / 2;

        /* Quadrant centroids: top, right, bottom, left. */
        var su = [u, u + cw * (1 / 3) / w, u, u - cw * (1 / 3) / w];
        var sv = [v - ch * (1 / 3) / h, v, v + ch * (1 / 3) / h, v];
        /* Each cell gets a small pinwheel bias plus static grain so smooth fields still facet. */
        var spin = hash2(c, r, seed + 7) < 0.5 ? -1 : 1;
        var qBias = p.quadrantBias || [0.11, -0.09, 0.12, -0.1];
        var colors = [null, null, null, null];
        for (var q = 0; q < 4; q++) {
          var f = clamp01(
            field(su[q], sv[q], phase)
            + qBias[q] * spin
            + (hash2(c * 4 + q, r, seed) - 0.5) * jitter
          );
          colors[q] = ramp[band(f, n)];
        }

        /* Base fill seals the whole cell in the bottom shard's colour; three shards go on top. */
        ctx.fillStyle = colors[2];
        ctx.fillRect(x, y, cw + 0.5, ch + 0.5);

        for (var t = 0; t < 3; t++) {
          ctx.beginPath();
          if (t === 0) {          /* top */
            ctx.moveTo(x, y); ctx.lineTo(x + cw, y); ctx.lineTo(cx, cy);
          } else if (t === 1) {   /* right */
            ctx.moveTo(x + cw, y); ctx.lineTo(x + cw, y + ch); ctx.lineTo(cx, cy);
          } else {                /* left */
            ctx.moveTo(x, y + ch); ctx.lineTo(x, y); ctx.lineTo(cx, cy);
          }
          ctx.closePath();
          ctx.fillStyle = colors[t];
          ctx.fill();
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Form 5 — Marching-squares contour lines                             */
  /* ------------------------------------------------------------------ */

  function renderContour(ctx, inst, phase) {
    var cfg = inst.config, p = cfg.params, ramp = cfg.ramp, n = ramp.length;
    var w = inst.cssW, h = inst.cssH;
    var cols = inst.gridCols, rows = inst.gridRows;
    var nx = cols + 1;
    var cw = w / cols, ch = h / rows;
    var field = inst.field;
    var L = Math.max(2, Math.round(num(p.levels, 24)));
    var power = Math.max(0.2, num(p.power, 1.45));
    var minWidth = num(p.minWidth, 1.1);
    var maxWidth = num(p.maxWidth, 7.2);
    var widthPower = Math.max(0.2, num(p.widthPower, 3.0));
    var scale = Math.min(w, h) / 480;

    /* Sample the field on a regular lattice. */
    var count = nx * (rows + 1);
    var vals = inst._buf && inst._buf.length === count ? inst._buf : (inst._buf = new Float32Array(count));
    for (var r0 = 0; r0 <= rows; r0++) {
      var vv = r0 / rows;
      var off = r0 * nx;
      for (var c0 = 0; c0 <= cols; c0++) {
        vals[off + c0] = field(c0 / cols, vv, phase);
      }
    }

    fillBackground(ctx, inst);

    /* Levels cluster towards the top of the field, which lets thick strokes merge into pools. */
    var levels = new Array(L);
    var qs = new Array(L);
    for (var k = 0; k < L; k++) {
      var q = (k + 0.5) / L;
      qs[k] = q;
      levels[k] = 1 - Math.pow(1 - q, power);
    }

    var paths = new Array(L);
    for (k = 0; k < L; k++) paths[k] = new Path2D();

    /* Marching squares, one pass per cell; only levels inside the cell's range are visited. */
    for (var r = 0; r < rows; r++) {
      var y0 = r * ch, y1 = y0 + ch;
      var rowA = r * nx, rowB = rowA + nx;
      for (var c = 0; c < cols; c++) {
        var va = vals[rowA + c];
        var vb = vals[rowA + c + 1];
        var vc = vals[rowB + c + 1];
        var vd = vals[rowB + c];
        var mn = Math.min(va, vb, vc, vd);
        var mx = Math.max(va, vb, vc, vd);
        if (mx - mn < 1e-7) continue;

        var x0 = c * cw, x1 = x0 + cw;
        var center = (va + vb + vc + vd) * 0.25;

        for (k = 0; k < L; k++) {
          var lvl = levels[k];
          if (lvl <= mn || lvl >= mx) continue;

          var bits = 0;
          if (va >= lvl) bits |= 1;
          if (vb >= lvl) bits |= 2;
          if (vc >= lvl) bits |= 4;
          if (vd >= lvl) bits |= 8;
          if (bits === 0 || bits === 15) continue;

          var path = paths[k];
          var tx = x0 + ((lvl - va) / (vb - va)) * cw;
          var ry = y0 + ((lvl - vb) / (vc - vb)) * ch;
          var bx = x0 + ((lvl - vd) / (vc - vd)) * cw;
          var ly = y0 + ((lvl - va) / (vd - va)) * ch;

          switch (bits) {
            case 1: case 14:
              addSeg(path, x0, ly, tx, y0); break;
            case 2: case 13:
              addSeg(path, tx, y0, x1, ry); break;
            case 3: case 12:
              addSeg(path, x0, ly, x1, ry); break;
            case 4: case 11:
              addSeg(path, x1, ry, bx, y1); break;
            case 6: case 9:
              addSeg(path, tx, y0, bx, y1); break;
            case 7: case 8:
              addSeg(path, x0, ly, bx, y1); break;
            case 5:
              if (center >= lvl) {
                addSeg(path, tx, y0, x1, ry);
                addSeg(path, x0, ly, bx, y1);
              } else {
                addSeg(path, x0, ly, tx, y0);
                addSeg(path, x1, ry, bx, y1);
              }
              break;
            case 10:
              if (center >= lvl) {
                addSeg(path, x0, ly, tx, y0);
                addSeg(path, x1, ry, bx, y1);
              } else {
                addSeg(path, tx, y0, x1, ry);
                addSeg(path, x0, ly, bx, y1);
              }
              break;
          }
        }
      }
    }

    /* Square caps overlap at segment ends, sealing corners for much less than round-cap cost. */
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    for (k = 0; k < L; k++) {
      ctx.strokeStyle = ramp[band(qs[k], n)];
      ctx.lineWidth = scale * (minWidth + (maxWidth - minWidth) * Math.pow(levels[k], widthPower));
      ctx.stroke(paths[k]);
    }
  }

  var RENDERERS = {
    tiles: renderTiles,
    halftone: renderHalftone,
    bars: renderBars,
    pinwheel: renderPinwheel,
    contour: renderContour
  };

  /* ------------------------------------------------------------------ */
  /* Config + instance                                                   */
  /* ------------------------------------------------------------------ */

  function normalizeConfig(config) {
    var c = config || {};
    if (FORM_IDS.indexOf(c.form) === -1) {
      throw new Error('PixelGradients: config.form must be one of ' + FORM_IDS.join(', '));
    }
    var ramp = Array.isArray(c.ramp) && c.ramp.length ? c.ramp.slice() : DEFAULT_RAMP.slice();
    var loop = num(c.loop, 16);
    if (loop <= 0) loop = 16;
    var startAt = num(c.startAt, 0);
    startAt = ((startAt % 1) + 1) % 1;

    return {
      form: c.form,
      ramp: ramp,
      background: c.background || DEFAULT_BACKGROUND,
      field: c.field || {},
      params: c.params || {},
      seed: Math.round(num(c.seed, 1)),
      cols: num(c.cols, FORM_DEFAULTS[c.form].cols),
      res: num(c.res, FORM_DEFAULTS[c.form].res),
      loop: loop,
      speed: num(c.speed, 1),
      fps: Math.max(1, num(c.fps, 30)),
      startAt: startAt,
      motion: c.motion !== false,
      autoplay: c.autoplay !== false,
      respectReducedMotion: c.respectReducedMotion !== false,
      maxDpr: Math.max(1, num(c.maxDpr, 2)),
      ariaLabel: c.ariaLabel || ''
    };
  }

  function PixelGradient(canvas, config) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new Error('PixelGradients.mount(canvas, config): canvas must be a <canvas> element');
    }
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = normalizeConfig(config);
    this.field = makeField(this.config.field, this.config.seed);

    this.cssW = 0;
    this.cssH = 0;
    this.dpr = 1;
    this.gridCols = 0;
    this.gridRows = 0;
    this._buf = null;

    this.loop = this.config.loop;
    this.time = this.config.startAt * this.loop;
    this.playing = false;
    this.visible = true;
    this._raf = 0;
    this._lastTs = 0;
    this._lastDraw = 0;
    this._destroyed = false;

    var reduced = false;
    try {
      reduced = typeof window !== 'undefined' && window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (err) { /* matchMedia unavailable: treat as no preference */ }
    this.reducedMotion = !!reduced;

    this._tick = this._tick.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onVisibility = this._onVisibility.bind(this);

    this._resize();
    this._draw();

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(canvas);
    } else if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', this._onResize);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      var self = this;
      this._io = new IntersectionObserver(function (entries) {
        if (!entries.length) return;
        self.visible = entries[0].isIntersecting;
        if (self.visible) self._lastTs = 0;
      }, { threshold: 0.01 });
      this._io.observe(canvas);
    }

    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', this._onVisibility);
    }

    var auto = this.config.autoplay && this.config.motion
      && !(this.reducedMotion && this.config.respectReducedMotion);
    if (auto) this.play();
  }

  PixelGradient.prototype._onVisibility = function () {
    this._lastTs = 0;
  };

  PixelGradient.prototype._onResize = function () {
    if (this._destroyed) return;
    this._resize();
    this._draw();
  };

  PixelGradient.prototype._resize = function () {
    var canvas = this.canvas;
    var w = 0, h = 0, box = null;
    try {
      box = measureContentBox(canvas);
    } catch (err) { /* detached canvas */ }
    /* Hidden canvases have no layout box yet; ResizeObserver will call us when shown. */
    if (box === null && typeof getComputedStyle === 'function') {
      try {
        var cs = getComputedStyle(canvas);
        if (cs && cs.display === 'none') return;
      } catch (err) { /* detached canvas */ }
    }
    if (box) { w = box.w; h = box.h; }
    if (!w) w = this.cssW || 480;
    if (!h) h = this.cssH || w;

    var dpr = Math.min(Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1), this.config.maxDpr);
    var bw = Math.max(1, Math.round(w * dpr));
    var bh = Math.max(1, Math.round(h * dpr));

    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;

    var oldBw = canvas.width, oldBh = canvas.height;
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;

    /* A canvas with no CSS size takes its layout size from the width/height attributes.
       Updating the backing store would then resize the box and re-trigger ResizeObserver
       forever (each pass doubling at DPR 2). Pin the CSS size when the layout changes. */
    if (canvas.width !== oldBw || canvas.height !== oldBh) {
      try {
        var after = measureContentBox(canvas);
        if (after && (Math.abs(after.w - w) > 0.5 || Math.abs(after.h - h) > 0.5)) {
          canvas.style.width = w + 'px';
          canvas.style.height = h + 'px';
        }
      } catch (err) { /* detached canvas */ }
    }

    if (this.config.form === 'contour') {
      this.gridCols = Math.max(8, Math.round(this.config.res));
      this.gridRows = Math.max(2, Math.round(this.gridCols * h / w));
    } else {
      var cols = Math.max(2, Math.round(this.config.cols));
      this.gridCols = cols;
      this.gridRows = Math.max(1, Math.round(h / (w / cols)));
    }
  };

  PixelGradient.prototype._draw = function () {
    if (this._destroyed || !this.cssW || !this.cssH) return;
    var ctx = this.ctx;
    var phase = ((this.time / this.loop) % 1 + 1) % 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    RENDERERS[this.config.form](ctx, this, phase);
  };

  PixelGradient.prototype._tick = function (ts) {
    if (!this.playing || this._destroyed) return;
    this._raf = requestAnimationFrame(this._tick);

    if (!this._lastTs) this._lastTs = ts;
    var dt = (ts - this._lastTs) / 1000;
    this._lastTs = ts;

    var hidden = typeof document !== 'undefined' && document.hidden;
    if (!this.visible || hidden) return;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;

    this.time = (this.time + dt * this.config.speed) % this.loop;
    var frameMs = 1000 / this.config.fps;
    if (ts - this._lastDraw >= frameMs - 0.5) {
      this._lastDraw = ts;
      this._draw();
      if (typeof this.onFrame === 'function') this.onFrame(this.time / this.loop);
    }
  };

  PixelGradient.prototype.play = function () {
    if (this._destroyed || this.playing || !this.config.motion) return this;
    if (typeof requestAnimationFrame === 'undefined') return this;
    this.playing = true;
    this._lastTs = 0;
    this._raf = requestAnimationFrame(this._tick);
    return this;
  };

  PixelGradient.prototype.pause = function () {
    this.playing = false;
    if (this._raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this._raf);
    this._raf = 0;
    return this;
  };

  PixelGradient.prototype.toggle = function () {
    return this.playing ? this.pause() : this.play();
  };

  PixelGradient.prototype.isPlaying = function () {
    return this.playing;
  };

  /* Jump to an absolute time in seconds (wraps at the loop length) and draw once. */
  PixelGradient.prototype.seek = function (seconds) {
    var t = num(seconds, 0) % this.loop;
    this.time = t < 0 ? t + this.loop : t;
    this._lastTs = 0;
    this._draw();
    return this;
  };

  /* Jump to a normalised phase in [0, 1). 0 and 1 are the same frame. */
  PixelGradient.prototype.setProgress = function (phase) {
    var p = num(phase, 0);
    p = ((p % 1) + 1) % 1;
    return this.seek(p * this.loop);
  };

  PixelGradient.prototype.getProgress = function () {
    return (((this.time / this.loop) % 1) + 1) % 1;
  };

  PixelGradient.prototype.setSpeed = function (speed) {
    this.config.speed = Math.max(0.05, num(speed, 1));
    return this;
  };

  PixelGradient.prototype.setPalette = function (ramp, background) {
    if (Array.isArray(ramp) && ramp.length) this.config.ramp = ramp.slice();
    if (typeof background === 'string') this.config.background = background;
    this._draw();
    return this;
  };

  PixelGradient.prototype.redraw = function () {
    this._resize();
    this._draw();
    return this;
  };

  PixelGradient.prototype.destroy = function () {
    if (this._destroyed) return;
    this.pause();
    this._destroyed = true;
    if (this._ro) this._ro.disconnect();
    if (this._io) this._io.disconnect();
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('resize', this._onResize);
    }
    if (typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  function mount(canvas, config) {
    return new PixelGradient(canvas, config);
  }

  /* Sample a field config at one point without creating a canvas. Useful for tuning. */
  function sampleField(fieldConfig, u, v, phase, seed) {
    return makeField(fieldConfig, seed || 1)(u, v, phase || 0);
  }

  return {
    version: VERSION,
    forms: FORM_IDS.slice(),
    formDefaults: JSON.parse(JSON.stringify(FORM_DEFAULTS)),
    defaultRamp: DEFAULT_RAMP.slice(),
    mount: mount,
    create: mount,
    sampleField: sampleField,
    _internals: {
      makeField: makeField,
      hash2: hash2,
      valueNoise: valueNoise,
      clamp01: clamp01,
      smoothstep: smoothstep
    }
  };
});
