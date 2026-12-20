/* 1659 privacy: age gate, then cookie consent (2026-12-11).
   Loaded after GSAP and before main.js. No plugin, no tracking.

   AGE GATE
   - The inline script in <head> adds html.age-ask when no valid answer is stored, so the gate shows with no flash.
   - "Yes" is remembered for 30 days in localStorage (1659-age). "No" is never stored, so a mistake can be corrected.
   - While the gate is up, GSAP's global timeline is paused, so the hero intro plays when the visitor enters, not behind the gate.

   COOKIE CONSENT (same engine as Head over Hills)
   How to add a tracking script later, without code changes here:
     <script type="text/plain" data-consent="analytics" src="..."></script>   (or inline)
     <iframe data-consent="marketing" data-src="..."></iframe>
   then set inUse: true on that category below, update the Cookie Policy, and bump VERSION so visitors are asked again. */
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var html = document.documentElement;
  var AGE_KEY = '1659-age', AGE_DAYS = 30;

  /* ---------- age gate ---------- */
  var gate = document.getElementById('age');
  var gated = html.classList.contains('age-ask') && !!gate;
  var afterAge = [];
  function whenOfAge(fn) { if (gated) afterAge.push(fn); else fn(); }

  if (gated) {
    if (window.gsap) gsap.globalTimeline.pause();
    var yes = document.getElementById('ageYes'), no = document.getElementById('ageNo');
    var ask = gate.querySelector('[data-age-view="ask"]'), deny = gate.querySelector('[data-age-view="no"]');
    // keep keyboard focus inside the gate
    var outside = Array.prototype.slice.call(document.body.children).filter(function (el) { return el !== gate && el.tagName !== 'SCRIPT'; });
    outside.forEach(function (el) { el.setAttribute('inert', ''); });
    setTimeout(function () { yes.focus({ preventScroll: true }); }, 50);

    yes.addEventListener('click', function () {
      try { localStorage.setItem(AGE_KEY, JSON.stringify({ ok: true, until: Date.now() + AGE_DAYS * 864e5 })); } catch (e) {}
      outside.forEach(function (el) { el.removeAttribute('inert'); });
      function done() {
        html.classList.remove('age-ask', 'age-leaving');
        gate.hidden = true;
        gated = false;
        if (window.gsap) gsap.globalTimeline.resume();
        if (window.lenis && window.lenis.start) window.lenis.start();
        afterAge.splice(0).forEach(function (fn) { fn(); });
      }
      if (reduce) done(); else { html.classList.add('age-leaving'); setTimeout(done, 700); }
    });
    no.addEventListener('click', function () {
      ask.hidden = true; deny.hidden = false;
      var back = deny.querySelector('[data-age="back"]'); if (back) back.focus({ preventScroll: true });
    });
    gate.addEventListener('click', function (e) {
      if (e.target.closest('[data-age="back"]')) { deny.hidden = true; ask.hidden = false; yes.focus({ preventScroll: true }); }
    });
  } else if (gate) {
    gate.hidden = true;
  }

  /* ---------- cookie consent ---------- */
  var KEY = '1659-consent', VERSION = '2026-12-11';
  var CATS = [
    { id: 'essential', name: 'Essential', required: true, inUse: true,
      text: 'Needed for the website to work and to remember your age confirmation and cookie choice. These cannot be switched off.' },
    { id: 'analytics', name: 'Analytics', inUse: false, cookies: [/^_ga/, /^_gid$/, /^_gat/],
      text: 'Help us understand how visitors use the website so we can improve it.' },
    { id: 'marketing', name: 'Marketing', inUse: false, cookies: [/^_fbp$/, /^_fbc$/, /^_gcl/],
      text: 'Used to show relevant 1659 news and events on other platforms.' }
  ];
  var ck = document.getElementById('ck'), pol = document.getElementById('pol');
  if (!ck || !pol) return;
  var list = document.getElementById('ckpList');
  var state = null, opener = null;
  var views = { main: ck.querySelector('[data-ck-view="main"]'), pick: ck.querySelector('[data-ck-view="pick"]') };

  function read() {
    try { var r = JSON.parse(localStorage.getItem(KEY)); return r && r.v === VERSION && r.choices ? r : null; } catch (e) { return null; }
  }
  function choices(all) { var c = {}; CATS.forEach(function (k) { c[k.id] = !!(k.required || all); }); return c; }
  function allowed(id) { return !!(state && state.choices[id]); }
  // run consented scripts once; data-ck-done stops duplicates
  function activate() {
    document.querySelectorAll('script[type="text/plain"][data-consent]:not([data-ck-done])').forEach(function (old) {
      if (!allowed(old.dataset.consent)) return;
      old.setAttribute('data-ck-done', '');
      var n = document.createElement('script');
      Array.prototype.forEach.call(old.attributes, function (a) { if (a.name !== 'type' && a.name !== 'data-ck-done') n.setAttribute(a.name, a.value); });
      if (!old.src) n.text = old.text;
      old.parentNode.insertBefore(n, old.nextSibling);
    });
    document.querySelectorAll('iframe[data-consent][data-src]:not([src])').forEach(function (f) { if (allowed(f.dataset.consent)) f.src = f.dataset.src; });
  }
  // withdrawing: clear that category's cookies; scripts already running need a reload to stop
  function clearCookies(cat) {
    var host = location.hostname, parts = host.split('.'), doms = ['', host];
    for (var i = 1; i < parts.length - 1; i++) doms.push('.' + parts.slice(i).join('.'));
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!cat.cookies || !cat.cookies.some(function (r) { return r.test(name); })) return;
      doms.forEach(function (d) { document.cookie = name + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : ''); });
    });
  }
  function save(c) {
    var before = state ? state.choices : null;
    state = { v: VERSION, ts: new Date().toISOString(), choices: c };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    var withdrew = false;
    CATS.forEach(function (k) {
      if (before && before[k.id] && !c[k.id]) { clearCookies(k); if (document.querySelector('[data-consent="' + k.id + '"][data-ck-done]')) withdrew = true; }
    });
    window.dispatchEvent(new CustomEvent('1659:consent', { detail: c }));
    if (withdrew) { location.reload(); return; }
    activate();
    hide();
  }

  // small card in the corner: no overlay, the page stays usable
  function view(name) {
    if (name === 'pick') renderPrefs();
    views.main.hidden = name !== 'main'; views.pick.hidden = name !== 'pick';
  }
  function show(name, from) {
    opener = from || null;
    view(name || 'main');
    ck.hidden = false;
    ck.classList.remove('is-out');
    if (!reduce) { void ck.offsetWidth; ck.classList.add('is-in'); }
    // only move focus when someone asked for the card (footer link); never steal it on first visit
    if (from) { var f = ck.querySelector('[data-ck-view]:not([hidden]) [role="switch"]:not([disabled]), [data-ck-view]:not([hidden]) .ck__btn'); if (f) f.focus({ preventScroll: true }); }
  }
  function hide() {
    if (ck.hidden) return;
    var had = ck.contains(document.activeElement);
    function done() { ck.hidden = true; ck.classList.remove('is-in', 'is-out'); }
    if (reduce) done(); else { ck.classList.remove('is-in'); ck.classList.add('is-out'); setTimeout(done, 400); }
    if (had) { if (opener && document.contains(opener)) opener.focus({ preventScroll: true }); else document.activeElement.blur(); }
  }
  function renderPrefs() {
    var cur = state ? state.choices : choices(false);
    list.innerHTML = CATS.map(function (k) {
      var on = !!(k.required || cur[k.id]);
      return '<li class="ck__row"><span id="ckc-' + k.id + '"><b>' + k.name + '</b><i>' + k.text + '</i></span>' +
        (k.required ? '<span class="ck__on">Always on</span>'
          : '<button type="button" class="ck__sw" role="switch" aria-checked="' + on + '" aria-labelledby="ckc-' + k.id + '" data-cat="' + k.id + '"><i></i></button>') + '</li>';
    }).join('');
  }

  // Cookie Policy dialog: soft entrance and exit, smooth scroll paused while open
  var nativeClose = pol.close.bind(pol), closeTimer = 0;
  function finishClose() { clearTimeout(closeTimer); pol.classList.remove('is-closing'); if (pol.open) nativeClose(); }
  pol.close = function () {
    if (!pol.open || pol.classList.contains('is-closing')) return;
    if (reduce) { nativeClose(); return; }
    pol.classList.add('is-closing');
    closeTimer = setTimeout(finishClose, 450);
  };
  pol.addEventListener('cancel', function (e) { e.preventDefault(); pol.close(); });
  function openPolicy(from) {
    opener = from;
    if (window.lenis && window.lenis.stop) window.lenis.stop();
    pol.showModal();
    pol.querySelector('.pol__body').scrollTop = 0;
  }
  pol.addEventListener('close', function () {
    if (window.lenis && window.lenis.start) window.lenis.start();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  });
  pol.addEventListener('click', function (e) { if (e.target === pol) pol.close(); });

  document.addEventListener('click', function (e) {
    var sw = e.target.closest('.ck__sw');
    if (sw) { sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); return; }
    var b = e.target.closest('[data-ck]'); if (!b) return;
    var a = b.dataset.ck;
    if (a === 'accept') save(choices(true));
    else if (a === 'reject') save(choices(false));
    else if (a === 'save') {
      var c = choices(false);
      ck.querySelectorAll('.ck__sw').forEach(function (i) { c[i.dataset.cat] = i.getAttribute('aria-checked') === 'true'; });
      save(c);
    }
    else if (a === 'manage') {
      if (ck.contains(b)) { view('pick'); var f = views.pick.querySelector('[role="switch"], .ck__btn'); if (f) f.focus({ preventScroll: true }); }
      else { if (pol.open) pol.close(); show('pick', b); }
    }
    else if (a === 'policy') openPolicy(b);
    else if (a === 'polclose') pol.close();
  });
  // Escape inside the card closes it with optional cookies off (or just closes it when reopened from the footer)
  ck.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (state) hide(); else save(choices(false));
  });

  // small public hook: window.consent1659.open(), .get(), .has('analytics')
  window.consent1659 = { open: function () { show('pick', document.activeElement); }, get: function () { return state; }, has: allowed };

  state = read();
  if (state) activate();
  /* 2026-12-20: the card used to arrive 1.2s after the age gate and sat on the hero headline. It now waits until the
     visitor scrolls past the headline, or 12 seconds, whichever comes first. Optional cookies still stay off until
     they choose, so waiting changes nothing about consent. */
  else whenOfAge(function () {
    var shown = false, t;
    function go() { if (shown) return; shown = true; clearTimeout(t); window.removeEventListener('scroll', onScroll); show('main'); }
    function onScroll() { if (window.scrollY > window.innerHeight * 0.35) go(); }
    window.addEventListener('scroll', onScroll, { passive: true });
    t = setTimeout(go, 12000);
    onScroll();
  });
})();
