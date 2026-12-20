/* "It starts with the fruit": the wine scroll scenes, in a full-screen pop-up (2026-12-13).
   2026-12-15: each [data-fx] button names its wine (data-fx="natural-sweet-rose"); an empty one means Sauvignon Blanc.
   The pop-up loads that wine's scene, and swaps it when a different wine is opened.
   It used to sit in the middle of the page and took about six screens of scrolling. Now it opens from the
   "Taste the fruit" button on the Sauvignon Blanc panel and from the Sauvignon Blanc arch in the hero.
   The scene loads only the first time someone opens it. Inside the pop-up you scroll through the story as before;
   the close button or Esc puts you back where you were. Replaces splash.js. */
(function () {
  'use strict';
  var fx = document.getElementById('fx'), scroller = document.getElementById('fxScroll'), frame = document.getElementById('fxFrame');
  if (!fx || !scroller || !frame) return;
  var openers = document.querySelectorAll('[data-fx]');
  var closeBtn = document.getElementById('fxClose'), track = fx.querySelector('.fx__track');
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HOLD = 0.88;   /* the story finishes at 88% of the scroll; the last stretch holds the closing frame so the copy can be read */
  var ready = false, loaded = '', open = false, raf = 0, lastP = -1, back = null;
  var WINES = {
    'sauvignon-blanc': { src: 'assets/scene/sauvignon-blanc.html?embed=1&v=20261215e', name: 'Sauvignon Blanc' },
    'natural-sweet-rose': { src: 'assets/scene/natural-sweet-rose.html?embed=1&v=20261215e', name: 'Natural Sweet Rosé' },
    'classic-red': { src: 'assets/scene/classic-red.html?embed=1&v=20261215e', name: 'Classic Red' },
    'sweet-red': { src: 'assets/scene/sweet-red.html?embed=1&v=20261215e', name: 'Sweet Red' }
  };

  /* no WebGL: the scene cannot run, so the buttons are not offered at all */
  var glOK = false;
  try { var c = document.createElement('canvas'); glOK = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) {}
  if (!glOK) { openers.forEach(function (b) { b.hidden = true; }); return; }
  if (rm) fx.classList.add('fx--still');

  function progress() {
    if (rm) return 1;
    var span = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    return Math.min(1, (scroller.scrollTop / span) / HOLD);
  }
  function send(vis) {
    if (!ready) return;
    var p = progress();
    frame.contentWindow.postMessage({ p: p, vis: vis }, '*');
    lastP = p;
    fx.classList.toggle('is-end', p > 0.97);   /* the scene's own buttons take the mouse only on the closing frame */
    fx.classList.toggle('is-started', p > 0.02);
  }
  function tick() { if (!open) { raf = 0; return; } if (progress() !== lastP) send(true); raf = requestAnimationFrame(tick); }

  function show(e) {
    if (open) return;
    if (e) e.preventDefault();
    open = true; back = document.activeElement;
    var key = (this && this.getAttribute && this.getAttribute('data-fx')) || 'sauvignon-blanc', w = WINES[key] || WINES['sauvignon-blanc'];
    if (loaded !== w.src) {
      loaded = w.src; ready = false; fx.classList.remove('is-ready', 'is-end', 'is-started');
      frame.src = w.src;
      frame.title = '1659 ' + w.name + ' scroll animation';
      fx.setAttribute('aria-label', '1659 ' + w.name + ': it starts with the fruit');
    }
    fx.hidden = false;
    scroller.scrollTop = 0; lastP = -1;   /* after unhiding: a hidden box ignores scrollTop, so every visit starts at the top */
    document.documentElement.classList.add('fx-open');
    if (window.lenis && window.lenis.stop) window.lenis.stop();
    requestAnimationFrame(function () { fx.classList.add('is-on'); closeBtn.focus({ preventScroll: true }); });
    send(true);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function hide(then) {
    if (!open) return;
    open = false;
    fx.classList.remove('is-on');
    send(false);
    setTimeout(function () {
      fx.hidden = true;
      document.documentElement.classList.remove('fx-open');
      if (window.lenis && window.lenis.start) window.lenis.start();
      if (back && back.focus) back.focus({ preventScroll: true });
      if (typeof then === 'function') then();
    }, rm ? 0 : 450);
  }

  /* 2026-12-20: load the scene before anyone clicks, so the pop-up opens on fruit, not on a black "Pouring..." wait.
     The scene sits idle until it is shown (the engine only draws while vis is true), so loading it early costs
     only the download. Sauvignon Blanc warms up a few seconds after the page settles; any other wine warms up
     when the pointer or keyboard reaches its button. Skipped when the visitor has asked their phone to save data. */
  function warm(key) {
    if (open) return;
    var w = WINES[key || 'sauvignon-blanc'] || WINES['sauvignon-blanc'];
    if (loaded === w.src) return;
    loaded = w.src; ready = false; fx.classList.remove('is-ready', 'is-end', 'is-started');
    frame.src = w.src;
    frame.title = '1659 ' + w.name + ' scroll animation';
    fx.setAttribute('aria-label', '1659 ' + w.name + ': it starts with the fruit');
  }
  var saveData = navigator.connection && navigator.connection.saveData;
  if (!saveData) {
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1); };
    var later = function () { setTimeout(function () { idle(function () { warm('sauvignon-blanc'); }); }, 2500); };
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
    openers.forEach(function (b) {
      var k = function () { warm(b.getAttribute('data-fx')); };
      b.addEventListener('pointerenter', k); b.addEventListener('focus', k); b.addEventListener('touchstart', k, { passive: true });
    });
  }

  openers.forEach(function (b) { b.addEventListener('click', show); });
  closeBtn.addEventListener('click', function () { hide(); });
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); hide(); }
    else if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); }   /* keep focus inside the pop-up */
  });

  window.addEventListener('message', function (e) {
    if (e.source !== frame.contentWindow || !e.data) return;
    var d = e.data;
    if (d.ready) { ready = true; fx.classList.add('is-ready'); lastP = -1; send(open); }
    else if (d.failed) { hide(); openers.forEach(function (b) { b.hidden = true; }); }
    else if (d.wheel) { scroller.scrollBy({ top: d.wheel[1] * (d.wheel[2] === 1 ? 16 : d.wheel[2] === 2 ? scroller.clientHeight : 1) }); }
    else if (d.go) {
      /* the scene's own buttons ("Find a bottle", "Find your wine time"): close, then go there */
      hide(function () {
        var a = document.querySelector('a[href="' + d.go + '"]');
        if (a) a.click(); else { var el = document.querySelector(d.go); if (el) el.scrollIntoView(); }
      });
    }
  });
})();
