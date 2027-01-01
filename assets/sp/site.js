/* God's Chai, "slow pour" design: what every page shares.
   - The header: a border once you've scrolled, slides away going down, comes back going up.
   - The menu button below 900px.
   - Headings with class "words" rise word by word; .rv, .zoom and [data-in] reveal as they scroll in.
   - Videos marked data-auto only play while they're on screen.
   The cart lives in cart.js; sign-ups and enquiries are sent by assets/js/site.js. */
(function () {
  var D = document, $ = function (id) { return D.getElementById(id); };
  var still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  window.GC = window.GC || {};
  window.GC.still = still;

  var hd = $('hd'), bg = $('burger');
  if (hd && bg) {
    bg.onclick = function () { var o = hd.classList.toggle('open'); bg.setAttribute('aria-expanded', o); };
    D.querySelectorAll('#nav a').forEach(function (a) { a.addEventListener('click', function () { hd.classList.remove('open'); bg.setAttribute('aria-expanded', 'false'); }); });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && hd.classList.contains('open')) { hd.classList.remove('open'); bg.setAttribute('aria-expanded', 'false'); bg.focus(); } });
  }
  /* Only a real scroll (24px) hides or shows it, so small bounces don't make it twitch. */
  if (hd) {
    var lastY = scrollY, ticking = false;
    var hdr = function () {
      ticking = false; var y = Math.max(0, scrollY), dy = y - lastY;
      hd.classList.toggle('on', y > 8);
      if (hd.classList.contains('open') || y < 420) { hd.classList.remove('hide'); lastY = y; return; }
      if (dy > 24) { hd.classList.add('hide'); lastY = y; } else if (dy < -24) { hd.classList.remove('hide'); lastY = y; }
    };
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(hdr); } }, { passive: true });
    var setH = function () { D.documentElement.style.setProperty('--hdh', hd.offsetHeight + 'px'); };
    setH(); addEventListener('resize', setH); addEventListener('load', setH);
  }

  /* headings that rise word by word */
  D.querySelectorAll('.words').forEach(function (h) {
    var i = 0;
    var walk = function (el) {
      [].slice.call(el.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var f = D.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(function (t) {
            if (!t) return;
            if (/^\s+$/.test(t)) { f.append(t); return; }
            var w = D.createElement('span'); w.className = 'w';
            var s = D.createElement('span'); s.style.setProperty('--i', i++); s.textContent = t;
            w.append(s); f.append(w);
          });
          c.replaceWith(f);
        } else if (c.nodeType === 1) walk(c);
      });
    };
    walk(h);
  });

  /* reveal on scroll */
  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -10% 0px' }) : null;
  var watch = function (el) { if (still || !seen) el.classList.add('in'); else seen.observe(el); };
  window.GC.watch = watch;
  D.querySelectorAll('.rv,.words,.zoom,[data-in]').forEach(watch);

  /* videos only play while on screen: saves data and battery on phones */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var box = e.target, rot = box.classList.contains('rot');
        if (rot) box.dataset.vis = e.isIntersecting ? '1' : '';
        var v = rot ? box.querySelector('video.on') : box;
        if (rot && !e.isIntersecting) { box.querySelectorAll('video').forEach(function (x) { x.pause(); }); return; }
        if (!v) return;
        if (e.isIntersecting && !still) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
      });
    }, { rootMargin: '120px 0px' });
    var watchVideos = function () {
      D.querySelectorAll('video[data-auto]').forEach(function (v) {
        var r = v.closest('.rot'), t = r || v;
        if (!t.dataset.io) { t.dataset.io = 1; io.observe(t); }
      });
    };
    watchVideos(); window.GC.watchVideos = watchVideos;
  }
})();

// the away note (_includes/away-note.html, _data/shop.yml: away): shown only between its dates.
// GCAway.fill(root) is also called by the cart once it has built its own copy.
window.GCAway = {
  on: function (from, until) { var n = Date.now(), a = Date.parse(from), b = Date.parse(until); return (isNaN(a) || n >= a) && (isNaN(b) || n <= b); },
  fill: function (root) {
    [].forEach.call((root || document).querySelectorAll('[data-gc-away]'), function (el) { el.hidden = !window.GCAway.on(el.getAttribute('data-from'), el.getAttribute('data-until')); });
  }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { window.GCAway.fill(); }); else window.GCAway.fill();
