(function () {
  'use strict';

  var examples = window.PIXEL_GRADIENT_EXAMPLES || [];
  var gallery = document.getElementById('gallery');
  var toggleButton = document.getElementById('motion-toggle');
  var toggleLabel = toggleButton ? toggleButton.querySelector('.toggle-label') : null;
  var statusText = document.getElementById('motion-status-text');
  if (!gallery || !window.PixelGradients || !examples.length) return;

  var query = new URLSearchParams(window.location.search);
  var prefersReduced = false;
  try {
    prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (err) { /* no preference available */ }

  var fixedTime = query.has('t') ? parseFloat(query.get('t')) : null;
  if (fixedTime !== null && !isFinite(fixedTime)) fixedTime = null;
  var fixedOffset = query.has('freeze') ? parseFloat(query.get('freeze')) : null;
  if (fixedOffset !== null && !isFinite(fixedOffset)) fixedOffset = null;

  var elapsed = fixedTime !== null ? fixedTime : (fixedOffset !== null ? fixedOffset : 0);
  var playing = fixedTime === null && fixedOffset === null && !prefersReduced && query.get('autoplay') !== '0';
  var cosmeticLive = false; /* capture helper: show the live chrome on a frozen frame */
  var speed = 1;
  var lastTs = 0;
  var lastDraw = 0;
  var FPS = 30;

  var items = [];
  var fragment = document.createDocumentFragment();

  function uniquePalette(ex) {
    var raw = [ex.background].concat(ex.ramp);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (i === 0 || String(raw[i]).toLowerCase() !== String(raw[i - 1]).toLowerCase()) out.push(raw[i]);
    }
    return out;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildPlate(ex) {
    var article = el('article', 'plate');
    article.dataset.example = ex.id;
    article.dataset.form = ex.form;

    var frame = el('div', 'plate-frame');
    var canvas = document.createElement('canvas');
    canvas.className = 'plate-canvas';
    canvas.width = 960;
    canvas.height = 960;
    canvas.setAttribute('role', 'img');
    var label = ex.name + ', ' + ex.formLabel.toLowerCase() + ': ' + ex.blurb;
    canvas.setAttribute('aria-label', label);
    canvas.textContent = label;
    frame.appendChild(canvas);

    var caption = el('div', 'plate-caption');
    var head = el('div', 'plate-head');
    head.appendChild(el('span', 'plate-index', ex.index));
    head.appendChild(el('h2', '', ex.name));
    head.appendChild(el('span', 'plate-loop', ex.loopLabel));
    caption.appendChild(head);

    caption.appendChild(el('p', 'plate-blurb', ex.blurb));

    var foot = el('div', 'plate-foot');
    var form = el('span', 'plate-form');
    form.appendChild(document.createTextNode(ex.formLabel));
    var dim = el('span', 'dim', ' / ' + ex.rule);
    form.appendChild(dim);
    foot.appendChild(form);

    var swatches = el('span', 'swatches');
    swatches.setAttribute('aria-hidden', 'true');
    var palette = uniquePalette(ex);
    for (var i = 0; i < palette.length; i++) {
      var chip = el('span', 'swatch');
      chip.style.backgroundColor = palette[i];
      chip.title = palette[i];
      swatches.appendChild(chip);
    }
    foot.appendChild(swatches);
    caption.appendChild(foot);

    article.appendChild(frame);
    article.appendChild(caption);
    return { article: article, canvas: canvas };
  }

  function buildNotes() {
    var aside = el('aside', 'notes');
    aside.setAttribute('aria-label', 'About the pixel gradients skill');

    var top = el('div', 'notes-top');
    top.appendChild(el('span', '', 'The skill'));
    top.appendChild(el('span', '', '5 forms / 1 engine'));
    aside.appendChild(top);

    var title = el('h2');
    title.appendChild(document.createTextNode('One field, '));
    title.appendChild(el('br'));
    title.appendChild(el('em', '', 'five marks.'));
    aside.appendChild(title);

    aside.appendChild(el('p', '',
      'Every plate begins with the same scalar field: a few drifting blobs, two travelling waves and a little static grain. Each form decides how one cell should carry that value. Because every motion term repeats with the loop, the last frame lands exactly on the first.'));

    var list = el('ol', 'legend');
    for (var i = 0; i < examples.length; i++) {
      var ex = examples[i];
      var li = el('li');
      li.appendChild(el('span', 'num', ex.index));
      li.appendChild(el('span', 'name', ex.formLabel));
      li.appendChild(el('span', 'how', ex.rule));
      list.appendChild(li);
    }
    aside.appendChild(list);

    var foot = el('div', 'notes-foot');
    var links = el('span');
    var skillLink = el('a', '', 'Skill file');
    skillLink.href = '../SKILL.md';
    links.appendChild(skillLink);
    links.appendChild(el('span', 'sep', '/'));
    var engineLink = el('a', '', 'Engine');
    engineLink.href = '../engine/pixel-gradients.js';
    links.appendChild(engineLink);
    foot.appendChild(links);
    foot.appendChild(el('span', '', 'Canvas 2D · 0 deps'));
    aside.appendChild(foot);

    return aside;
  }

  /* Build everything before mounting so every canvas has its final box. */
  for (var i = 0; i < examples.length; i++) {
    var built = buildPlate(examples[i]);
    items.push({ ex: examples[i], article: built.article, canvas: built.canvas, inst: null });
    fragment.appendChild(built.article);
  }
  fragment.appendChild(buildNotes());
  gallery.appendChild(fragment);

  for (i = 0; i < items.length; i++) {
    (function (item) {
      var ex = item.ex;
      item.inst = window.PixelGradients.mount(item.canvas, Object.assign({}, ex, {
        autoplay: false,
        motion: true,
        respectReducedMotion: false,
        startAt: ex.startAt || 0,
        maxDpr: ex.form === 'contour' ? 1.25 : 1.5,
        ariaLabel: ex.name + ', ' + ex.formLabel.toLowerCase() + ': ' + ex.blurb
      }));
    })(items[i]);
  }

  function applyFrame() {
    for (var j = 0; j < items.length; j++) {
      var item = items[j];
      item.inst.setProgress((item.ex.startAt + elapsed / item.ex.loop) % 1);
    }
  }

  function syncButton() {
    if (!toggleButton) return;
    var live = playing || cosmeticLive;
    toggleButton.dataset.state = live ? 'playing' : 'paused';
    if (toggleLabel) toggleLabel.textContent = live ? 'Pause motion' : 'Play motion';
    toggleButton.setAttribute('aria-label', live ? 'Pause all animations' : 'Play all animations');
    if (statusText) {
      statusText.textContent = live
        ? 'Live · five seamless loops'
        : (prefersReduced ? 'Paused · reduced-motion setting' : 'Paused · press play');
    }
  }

  var loopStarted = false;

  function startLoop() {
    if (loopStarted) return;
    loopStarted = true;
    window.requestAnimationFrame(tick);
  }

  function tick(ts) {
    window.requestAnimationFrame(tick);
    if (!playing) {
      lastTs = ts;
      return;
    }
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.1) dt = 0.1;
    if (document.hidden) return;

    elapsed += dt * speed;
    if (ts - lastDraw < 1000 / FPS - 0.5) return;
    lastDraw = ts;
    applyFrame();
  }

  function play() {
    cosmeticLive = false;
    playing = true;
    lastTs = 0;
    lastDraw = 0;
    syncButton();
    startLoop();
  }

  function pause() {
    cosmeticLive = false;
    playing = false;
    syncButton();
  }

  function setTime(seconds, options) {
    var t = parseFloat(seconds);
    if (!isFinite(t)) return;
    playing = false;
    cosmeticLive = !!(options && options.live);
    elapsed = t;
    applyFrame();
    syncButton();
  }

  function setOffset(offset) {
    var o = parseFloat(offset);
    if (!isFinite(o)) return;
    cosmeticLive = false;
    playing = false;
    elapsed = o;
    applyFrame();
    syncButton();
  }

  if (toggleButton) {
    toggleButton.addEventListener('click', function () {
      if (playing) pause(); else play();
    });
  }

  /* Start from a fixed frame when capturing, otherwise run the shared 30 fps clock. */
  applyFrame();
  syncButton();
  if (playing) startLoop();

  window.__pixelGallery = {
    ready: true,
    items: items,
    instances: items.map(function (item) { return item.inst; }),
    examples: examples,
    play: play,
    pause: pause,
    toggle: function () { if (playing) pause(); else play(); },
    setTime: setTime,
    setOffset: setOffset,
    isPlaying: function () { return playing; },
    getElapsed: function () { return elapsed; },
    setSpeed: function (value) {
      var v = parseFloat(value);
      if (isFinite(v) && v > 0) speed = v;
    }
  };
})();
