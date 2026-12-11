/* Sauvignon Blanc splash: tells the embedded scene how far through the story the visitor is (0 to 1) and whether it is on screen.
   It also passes mouse-wheel turns made over the frame back to the page, so scrolling stays smooth (Lenis) while the pointer is over the scene.
   ## reviewed (2026-10-22): scroll length is fixed from the first paint (no layout jump), the frame loads when the page is idle,
   and the per-frame loop only runs while the section is near the screen. */
(function () {
  'use strict';
  var sec = document.getElementById('splash'), frame = document.getElementById('splashFrame');
  if (!sec || !frame) return;
  var pin = sec.firstElementChild;
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HOLD = 0.88; /* the story finishes at 88% of the scroll; the last 12% holds the closing frame so the copy can be read */
  var ready = false, lastP = -1, lastV = null, loaded = false, near = false, raf = 0;

  /* decide the scroll length now, so the page never changes height while someone is scrolling */
  var glOK = false;
  try { var c = document.createElement('canvas'); glOK = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) {}
  if (glOK && !rm) sec.classList.add('is-live');

  function load() {
    if (loaded || !near || document.readyState !== 'complete') return;
    loaded = true;
    var go = function () { frame.src = frame.getAttribute('data-src'); };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 200);
  }
  /* 2026-12-11: re-measure only once the page has stopped moving. A refresh in the middle of a smooth scroll made the page jump. */
  function settledRefresh() {
    if (!window.ScrollTrigger) return;
    if (window.lenis && window.lenis.isScrolling) { setTimeout(settledRefresh, 150); return; }
    ScrollTrigger.refresh();
  }
  window.addEventListener('load', function () { setTimeout(load, 300); settledRefresh(); });

  function tick() {
    if (ready) {
      var r = sec.getBoundingClientRect(), h = pin.offsetHeight || window.innerHeight;
      var span = Math.max(1, r.height - h);
      var p = Math.min(1, Math.max(0, -r.top / span) / HOLD);
      var vis = r.bottom > 0 && r.top < window.innerHeight;
      if (p !== lastP || vis !== lastV) {
        lastP = p; lastV = vis;
        frame.contentWindow.postMessage({ p: p, vis: vis }, '*');
      }
    }
    raf = near ? requestAnimationFrame(tick) : 0;
  }
  function setNear(v) {
    near = v;
    if (v) { load(); if (!raf) raf = requestAnimationFrame(tick); }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { setNear(en[0].isIntersecting); }, { rootMargin: '120% 0px' }).observe(sec);
  } else { setNear(true); }

  function wheel(d) {
    if (document.documentElement.classList.contains('lenis')) {
      window.dispatchEvent(new WheelEvent('wheel', { deltaX: d[0], deltaY: d[1], deltaMode: d[2], bubbles: true, cancelable: true }));
    } else {
      window.scrollBy(d[0], d[1] * (d[2] === 1 ? 16 : d[2] === 2 ? window.innerHeight : 1));
    }
  }

  window.addEventListener('message', function (e) {
    if (e.source !== frame.contentWindow || !e.data) return;
    if (e.data.ready) {
      ready = true; lastP = -1;
      sec.classList.add('is-ready'); /* the frame takes the mouse only now (see style.css .splash__frame) */
    } else if (e.data.failed) {
      sec.classList.remove('is-live');
      setTimeout(settledRefresh, 50);
    } else if (e.data.wheel) {
      wheel(e.data.wheel);
    } else if (e.data.go) {
      var a = document.querySelector('a[href="' + e.data.go + '"]');
      if (a) a.click(); else { var el = document.querySelector(e.data.go); if (el) el.scrollIntoView(); }
    }
  });
})();
