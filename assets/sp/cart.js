/* God's Chai cart ("slow pour" design, Dec 2026)
   One cart for every page, kept in this browser (localStorage "gc_cart": { q: {o, r}, z, n }).
   - The header cart button opens a slide-out cart; /cart/ shows the same cart as a page.
   - Every [data-gc-add] button fills it (a product page's quantity picker sets how many);
     a small note confirms each add with a one-tap Check out.
   - Phones: a Check out pill shows while the header has slid away.
   - Check out asks the checkout service (checkout/) for Square's payment page for this
     exact order and goes there. A short wait screen shows only if that takes a moment.
   The numbers here are worked out the way Square does (pair price, then PST once on
   what's left, never on shipping), but they're only for show: the checkout service
   charges Square's own catalog prices. Data: _includes/sp-cart.html. */
(function () {
  'use strict';
  var D = document, W = window, H = D.documentElement;
  var dataEl = D.querySelector('[data-gc-cart-data]');
  if (!dataEl) return;
  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var SQUARE = /^https:\/\/(square\.link|checkout\.square\.site|[a-z0-9-]+\.square\.site)\//;
  var KEY = 'gc_cart', NOTE_MAX = 200;
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function $$(s, r) { return [].slice.call((r || D).querySelectorAll(s)); }
  // A tap that changes what sits under the finger (an add, a remove, the cart opening) holds the
  // next half second of taps, unless they land on the same control again. Stops a quick second tap
  // from hitting whatever just slid into place: the other blend's Add, a row's name link, the
  // drawer's backdrop, the added note's Check out. Shared with club-pop.js (window.GCTap).
  var TAP = W.GCTap || (W.GCTap = (function () {
    var until = 0, keep = null;
    var stop = function (e) {
      if (Date.now() >= until) return;
      if (e.type === 'click' && e.detail === 0) return; // Enter or Space on a key: not a tap
      if (keep && e.target && keep.contains && keep.contains(e.target)) return;
      e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    };
    D.addEventListener('click', stop, true);
    D.addEventListener('mousedown', stop, true);
    return { hold: function (el, ms) { until = Date.now() + (ms || 450); keep = el || null; } };
  })());
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return '$' + n.toFixed(2); }
  var B = data.blends, NAME = function (k) { return data.items[k].name; };
  var FREE_AT = data.free.canada || 0;

  // ---- state ----------------------------------------------------------
  var state = { q: {}, z: '', n: '' };
  B.forEach(function (k) { state.q[k] = 0; });
  try {
    var saved = JSON.parse(ls.get(KEY) || 'null');
    if (saved && saved.q) {
      B.forEach(function (k) { var v = parseInt(saved.q[k], 10); state.q[k] = v > 0 ? Math.min(v, data.max) : 0; });
      if (data.fees.hasOwnProperty(saved.z)) state.z = saved.z;
      if (typeof saved.n === 'string') state.n = saved.n.slice(0, NOTE_MAX);
    }
  } catch (e) {}
  function save() {
    ls.set(KEY, JSON.stringify(state));
    try { D.dispatchEvent(new CustomEvent('gc:cart')); } catch (e) {}
    render();
  }
  function count() { var n = 0; for (var k in state.q) n += state.q[k]; return n; }

  // ---- a limited-time sale (_data/shop.yml promo): a percentage off, no code ----
  var promo = data.promo && data.promo.percent ? data.promo : null;
  function promoOn() { return !!promo && Date.now() <= Date.parse(promo.until); }
  function saleCents() { return Math.round(Math.round(data.price * 100) * (100 - promo.percent) / 100); }
  function paintPrices() {
    $$('[data-gc-price]').forEach(function (el) {
      var was = el.getAttribute('data-gc-price');
      if (promoOn()) el.innerHTML = '<s class="gc-pr-was"><span class="gc-vh">Was </span>$' + was + '</s> <span class="gc-pr-now"><span class="gc-vh">now </span>$' + (saleCents() / 100).toFixed(2) + '</span>';
      else el.textContent = '$' + was;
    });
    $$('[data-gc-percup]').forEach(function (el) { el.textContent = promoOn() ? Math.round(saleCents() / 25) : el.getAttribute('data-gc-percup'); });
    $$('[data-gc-pairnote]').forEach(function (el) { el.hidden = promoOn(); });
  }

  // ---- codes: the Chai Club code, only when it's typed in (it works once per customer:
  //      checkout/api/pay.js checks). A sign-up no longer drops it into the cart. ----
  function typedCode() { return (ls.get('gc_code') || '').toUpperCase(); }
  ls.del('gc_welcome');
  function activeCode() {
    if (promoOn()) return '';
    var c = typedCode();
    return data.codes && data.codes[c] ? c : '';
  }

  // ---- totals, exactly as Square works them out ------------------------
  function halfEven(x) { var f = Math.floor(x), d = x - f; if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1; return Math.round(x); }
  function totals() {
    var n = count(), z = state.z;
    var freeAt = z ? data.free[z] : 0;
    var fee = z && !(freeAt && n >= freeAt) ? data.fees[z] : 0;
    var priceC = Math.round(data.price * 100);
    var pairs = data.pair && !promoOn() ? Math.min.apply(null, B.map(function (k) { return state.q[k]; })) : 0;
    var disc = pairs * data.pair;
    if (promoOn()) disc = Math.round(n * priceC * promo.percent / 100);
    // a Chai Club code: Square takes its percentage off the pouches' full price, rounded once
    var c = activeCode(), off = c ? halfEven(n * priceC * data.codes[c] / 100) : 0;
    var rate = z ? data.tax[z] : 0;
    var tax = rate ? halfEven((n * priceC - disc - off) * rate) : 0;
    var sub = n * data.price, saving = disc / 100, code = off / 100;
    tax /= 100;
    return { n: n, pairs: pairs, sub: sub, saving: saving, code: code, fee: fee, tax: tax, total: sub - saving - code + tax + fee };
  }

  // ---- Google Analytics (head.html sets up the queue) ---------------------
  function track(name, params) { try { if (typeof W.gtag === 'function') W.gtag('event', name, params); } catch (e) {} }
  function gaItems(q) {
    return B.filter(function (k) { return q[k] > 0; }).map(function (k) { return { item_id: k, item_name: NAME(k), price: data.price, quantity: q[k] }; });
  }

  // ---- the thank-you page: report the order just paid for, once, and empty the cart ----
  var doneId = (function () { try { var q0 = new URLSearchParams(location.search); return q0.get('order') || q0.get('orderId') || q0.get('transactionId') || ''; } catch (e) { return ''; } })();
  var clearedFor = ls.get('gc_cleared_order');
  // (a reload of the page, or coming Back to it, must not empty a cart filled since)
  if (D.querySelector('[data-gc-clear-cart]') && !(doneId && clearedFor === doneId)) {
    if (doneId) ls.set('gc_cleared_order', doneId);
    if (count() > 0) {
      var t0 = totals(), qs = new URLSearchParams(location.search);
      var id = qs.get('order') || qs.get('orderId') || qs.get('transactionId') || ('gc-' + Date.now());
      var seenP = false;
      try { seenP = sessionStorage.getItem('gc_purchase') === id; sessionStorage.setItem('gc_purchase', id); } catch (e) {}
      if (!seenP) track('purchase', { transaction_id: id, currency: 'CAD', value: +(t0.sub - t0.saving).toFixed(2), tax: t0.tax, shipping: t0.fee, items: gaItems(state.q) });
    }
    B.forEach(function (k) { state.q[k] = 0; });
    state.n = ''; ls.del('gc_code');
    ls.set(KEY, JSON.stringify(state));
  }

  // ---- changes --------------------------------------------------------
  var lastRm = null, rmTimer = 0;
  function setQty(k, v) {
    v = Math.max(0, Math.min(data.max, v));
    if (v === 0 && state.q[k] > 0) { lastRm = { k: k, q: state.q[k] }; clearTimeout(rmTimer); rmTimer = setTimeout(function () { lastRm = null; render(); }, 7000); }
    state.q[k] = v; save();
  }
  function addKeys(keys, howMany) {
    var added = {};
    keys.forEach(function (k) {
      if (!state.q.hasOwnProperty(k)) return;
      var v = Math.min(data.max, state.q[k] + howMany);
      if (v > state.q[k]) { added[k] = v - state.q[k]; state.q[k] = v; }
    });
    lastRm = null;
    var it = gaItems(added);
    track('add_to_cart', { currency: 'CAD', value: +(it.reduce(function (s, i) { return s + i.quantity; }, 0) * data.price).toFixed(2), items: it });
    save();
    return added;
  }

  // ---- markup ---------------------------------------------------------
  var thumb = function (k) { return '<div class="gk-th"><img src="' + data.items[k].img + '" alt="" loading="lazy"></div>'; };
  var SHELF_NOTE = { o: 'bold and warm', r: 'softer, floral' };
  var slot = '<span class="gk-ps"><img class="gk-pd" src="' + data.items[B[0]].cut + '" alt="" decoding="async"><img class="gk-pc" alt="" decoding="async"></span>';
  var partA =
    '<div class="gk-undo" data-undo hidden><span data-ut></span><button type="button" data-undo-btn>Undo</button></div>' +
    '<ul class="gk-list" data-list aria-label="Items in your cart"></ul>' +
    '<p class="gk-swhint" data-swhint hidden>Swipe an item left to delete it.</p>' +
    // the empty cart: the E2 pouch shelf (Dec 21, "Pick your pouch."): each pouch with its own Add, the pair under them,
    // and the five dull pouches of the free-shipping goal
    '<div class="gk-empty" data-empty hidden>' +
    ' <h3>Pick your pouch.</h3><p>Each one makes about 25 cups.</p>' +
    ' <div class="gk-shelf">' + B.map(function (k) {
      return '<div class="gk-pcard"><img src="' + data.items[k].cut + '" alt="' + esc(NAME(k)) + ' pouch"><b>' + esc(NAME(k)) + '</b><small><span data-gc-price="' + data.price.toFixed(2) + '">' + money(data.price) + '</span> · ' + (SHELF_NOTE[k] || '') + '</small>' +
        '<button class="btn" type="button" data-add="' + k + '" aria-label="Add ' + esc(NAME(k)) + ', ' + money(data.price) + '">+ Add</button></div>';
    }).join('') + '</div>' +
    (data.pair && B.length > 1 ? ' <div class="gk-pairrow" data-pairrow><div><b>Can\'t pick? The pair</b><small>' + money(data.price * 2 - data.pair / 100) + ' · save ' + money(data.pair / 100) + '</small></div><button class="btn ghost" type="button" data-add="' + B.join(',') + '" aria-label="Add the pair, ' + money(data.price * 2 - data.pair / 100) + '">+ Add</button></div>' : '') +
    (FREE_AT ? ' <div class="gk-goal"><div class="gk-pouches" aria-hidden="true">' + new Array(FREE_AT + 1).join(slot) + '</div><p><b>' + FREE_AT + ' pouches</b> ship free across Canada. Saskatoon delivery is always free.</p></div>' : '') +
    '</div>' +
    (FREE_AT ? '<div class="gk-meter" data-meter><div class="gk-pouches" aria-hidden="true">' + new Array(FREE_AT + 1).join(slot) + '</div><p data-mt></p></div>' : '') +
    '<div class="gk-more" data-more></div>';
  var partB =
    '<div class="gk-code" data-code>' +
    ' <form class="gk-cf" data-cf novalidate><input data-ci type="text" placeholder="Chai Club code" aria-label="Chai Club code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done"><button type="submit" class="gk-apply">Apply</button></form>' +
    ' <p class="gk-con" data-con hidden><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span data-cn></span></span><button type="button" data-cx>Remove</button></p>' +
    ' <p class="gk-cmsg" data-cmsg aria-live="polite"></p>' +
    '</div>' +
    '<dl class="gk-sum">' +
    ' <div><dt data-sl>Pouches</dt><dd data-s></dd></div>' +
    ' <div class="gk-dr" data-drow hidden><dt data-dl>Pair price</dt><dd data-d></dd></div>' +
    ' <div class="gk-dr" data-crow hidden><dt data-cl>Chai Club 10% off</dt><dd data-cd></dd></div>' +
    ' <div data-taxrow hidden><dt>' + esc(data.taxName) + '</dt><dd data-tax></dd></div>' +
    ' <div><dt>Delivery</dt><dd data-ship></dd></div>' +
    '</dl>' +
    '<div class="gk-how" role="radiogroup" aria-label="Delivery">' +
    ' <button type="button" role="radio" data-how="saskatoon"><b>Saskatoon delivery</b><small>Free</small></button>' +
    ' <button type="button" role="radio" data-how="canada"><b>Ship in Canada</b><small data-cal></small></button></div>' +
    '<p class="gk-fine gk-sn" data-shipnote></p>' + (data.away || '') +
    '<details class="gk-note" data-noted><summary>Add a delivery note</summary><label><span class="gc-vh">Delivery note (optional)</span>' +
    '<input type="text" data-note maxlength="' + NOTE_MAX + '" autocomplete="off" enterkeyhint="done" placeholder="Buzzer code, leave at the door…"></label></details>';
  var partC =
    '<div class="gk-tot"><span>Total</span><b data-t></b></div>' +
    '<p class="gk-fine gk-cnote" data-codenote hidden></p>' +
    '<button class="btn gk-go" type="button" data-co>Check out</button>' +
    '<p class="gk-fine gk-hint" data-hint aria-live="polite"></p>' +
    // Apple Pay / Google Pay straight from the cart (assets/sp/express.js shows them where the device has them)
    '<div class="gk-x" data-xp hidden><span class="gk-or">or pay in one tap</span><div class="gk-xr">' +
    '<button type="button" class="gk-xp ap" data-xp-ap hidden aria-label="Pay with Apple Pay"><svg viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.2 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1M11.5 3c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5"/></svg>Pay</button>' +
    '<div class="gk-gpb" data-xp-gp hidden></div></div></div>' +
    '<p class="gk-fine gk-trust"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Secure checkout by Square: card, Apple Pay or Google Pay. No account needed.</p>';

  // ---- one view: binds any block built from the markup above ---------------
  var views = [];
  function mount(root, opt) {
    opt = opt || {};
    var q = function (s) { return root.querySelector(s); };
    var list = q('[data-list]');
    var rowHTML = function (k) {
      var nm = esc(NAME(k));
      return '<li class="gk-it" data-k="' + k + '"><div class="gk-in">' + thumb(k) +
        '<div class="gk-tx"><h3><a href="' + (data.items[k].page || data.items[k].url) + '">' + nm + '</a></h3><p>125 g pouch · about 25 cups</p><p class="gk-each" data-each></p></div>' +
        '<div class="gk-qty" role="group" aria-label="How many ' + nm + '"><button type="button" data-q="-1" aria-label="One less ' + nm + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button><output data-o></output><button type="button" data-q="1" aria-label="One more ' + nm + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg></button></div>' +
        '<b class="gk-lt" data-l></b></div><span class="gk-del" aria-hidden="true">Delete</span></li>';
    };
    var make = function (h) { var t = D.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
    if (W.GCAway) W.GCAway.fill(root);
    var note = q('[data-note]');
    if (note) {
      note.value = state.n || '';
      if (note.value) q('[data-noted]').open = true;
      note.addEventListener('input', function () { state.n = note.value.slice(0, NOTE_MAX); ls.set(KEY, JSON.stringify(state)); });
      note.addEventListener('keydown', function (e) { if (e.key === 'Enter') note.blur(); });
    }
    var update = function () {
      var keys = B.filter(function (k) { return state.q[k] > 0; }), n = count(), t = totals();
      if (note && D.activeElement !== note && note.value !== (state.n || '')) { note.value = state.n || ''; if (note.value) q('[data-noted]').open = true; }
      var each = promoOn() ? (saleCents() / 100) : data.price;
      if (list) {
        [].slice.call(list.children).forEach(function (li) {
          var k = li.dataset.k;
          if (keys.indexOf(k) < 0 && !li.classList.contains('out')) {
            if (li.contains(D.activeElement)) setTimeout(function () { var u = q('[data-undo-btn]'); (u && !u.closest('[hidden]') ? u : root).focus && (u && !u.closest('[hidden]') ? u : (q('[data-focus]') || root)).focus({ preventScroll: true }); }, 0);
            if (still) { li.remove(); return; }
            li.classList.add('out'); setTimeout(function () { li.remove(); }, 420);
          }
        });
        keys.forEach(function (k) {
          var li = list.querySelector('li[data-k="' + k + '"]:not(.out)');
          if (!li) {
            var old = list.querySelector('li[data-k="' + k + '"]'); if (old) old.remove();
            li = make(rowHTML(k));
            var after = [].slice.call(list.children).find(function (x) { return B.indexOf(x.dataset.k) > B.indexOf(k); });
            list.insertBefore(li, after || null);
            if (!still) li.classList.add('new');
          }
          var o = li.querySelector('[data-o]');
          if (o.textContent !== String(state.q[k])) {
            o.textContent = state.q[k];
            if (!still && o.dataset.v) { o.classList.remove('tick'); void o.offsetWidth; o.classList.add('tick'); }
            o.dataset.v = 1;
          }
          li.querySelector('[data-each]').textContent = money(each) + ' each';
          li.querySelector('[data-l]').textContent = money(state.q[k] * each);
          li.querySelector('[data-q="-1"]').setAttribute('aria-label', (state.q[k] === 1 ? 'Remove ' : 'One less ') + NAME(k));
          li.querySelector('[data-q="1"]').disabled = state.q[k] >= data.max;
        });
      }
      var u = q('[data-undo]');
      if (u) { u.hidden = !lastRm; if (lastRm) q('[data-ut]').textContent = 'Removed ' + NAME(lastRm.k) + '.'; }
      var em = q('[data-empty]'); if (em) em.hidden = keys.length > 0;
      $$('[data-pairrow]', root).forEach(function (x) { x.hidden = promoOn(); });
      var sh = q('[data-swhint]'); if (sh) sh.hidden = !keys.length;
      var m = q('[data-meter]');
      if (m) {
        m.hidden = !keys.length;
        var seq = [];
        B.forEach(function (k) { for (var i = 0; i < state.q[k]; i++) seq.push(k); });
        $$('.gk-ps', m).forEach(function (s, i) {
          var kind = seq[i], c = s.querySelector('.gk-pc');
          if (kind) {
            if (s.dataset.kind !== kind) { c.src = data.items[kind].cut; s.dataset.kind = kind; }
            if (!s.classList.contains('on')) { s.classList.add('on'); if (!still) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); } }
          } else { s.classList.remove('on', 'pop'); delete s.dataset.kind; }
        });
        var left = FREE_AT - n;
        q('[data-mt]').innerHTML = left > 0 ? 'Add <b>' + left + ' more pouch' + (left === 1 ? '' : 'es') + '</b> for free shipping across Canada.' : '<b>Free shipping across Canada</b> is yours.';
        m.classList.toggle('full', left <= 0);
      }
      var more = q('[data-more]');
      if (more) {
        var miss = B.filter(function (k) { return !state.q[k]; });
        more.hidden = !miss.length || !keys.length; // the empty cart has its own pouch shelf
        var pairTip = data.pair && !promoOn() && keys.length === 1 ? ' · makes it the pair price' : '';
        var h = miss.length ? '<p class="gk-mh">' + (keys.length ? 'Add another blend' : 'Start with a blend') + '</p><div class="gk-mr">' + miss.map(function (k) {
          return '<button type="button" class="gk-add" data-add="' + k + '" aria-label="Add ' + esc(NAME(k)) + ', ' + money(each) + '">' + thumb(k) + '<span><b>' + esc(NAME(k)) + '</b><small>' + money(each) + pairTip + '</small></span><i aria-hidden="true">+</i></button>';
        }).join('') + '</div>' : '';
        if (more.dataset.h !== h) { more.innerHTML = h; more.dataset.h = h; }
      }
      // the code box
      var cf = q('[data-cf]'), con = q('[data-con]'), code = activeCode(), codeBox = q('[data-code]');
      if (codeBox) codeBox.hidden = promoOn();
      if (cf) { cf.hidden = !!code; con.hidden = !code; if (code) q('[data-cn]').textContent = code + ' · ' + data.codes[code] + '% off'; }
      var cn = q('[data-codenote]');
      if (cn) { cn.hidden = !code || !n; cn.textContent = code ? 'One use per customer.' : ''; }
      // the numbers
      var set = function (s, v) { $$(s, root).forEach(function (x) { x.textContent = v; }); };
      set('[data-sl]', n === 1 ? '1 pouch' : n + ' pouches');
      set('[data-s]', money(t.sub));
      $$('[data-drow]', root).forEach(function (x) { x.hidden = !t.saving; });
      $$('[data-crow]', root).forEach(function (x) { x.hidden = !t.code; });
      set('[data-cl]', code ? 'Chai Club ' + data.codes[code] + '% off' : '');
      set('[data-cd]', '−' + money(t.code));
      set('[data-dl]', promoOn() ? promo.label + ' · ' + promo.percent + '% off' : (t.pairs > 1 ? 'Pair price ×' + t.pairs : 'Pair price'));
      set('[data-d]', '−' + money(t.saving));
      $$('[data-taxrow]', root).forEach(function (x) { x.hidden = !t.tax; });
      set('[data-tax]', money(t.tax));
      set('[data-ship]', !state.z ? 'Choose below' : t.fee ? money(t.fee) : 'Free');
      set('[data-t]', money(t.total));
      set('[data-n]', n ? '(' + n + ')' : '');
      set('[data-cal]', FREE_AT && n >= FREE_AT ? 'Free' : money(data.fees.canada || 0));
      $$('[data-how]', root).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.how === state.z)); });
      set('[data-shipnote]', state.z === 'saskatoon' ? 'Free delivery to your door, anywhere in Saskatoon.' + (data.tax.saskatoon ? ' ' + data.taxName + ' applies.' : '')
        : state.z === 'canada' ? (FREE_AT && n >= FREE_AT ? 'Tracked Canada Post shipping, free on this order.' : 'Tracked Canada Post shipping is ' + money(data.fees.canada) + ', free from ' + FREE_AT + ' pouches.')
        : 'Choose Saskatoon delivery or shipping to see your total.');
      set('[data-cups]', n ? n + ' pouch' + (n === 1 ? '' : 'es') + ', about ' + n * 25 + ' cups of chai.' : 'Nothing in here yet.');
      var ready = n > 0 && !!state.z && (!!data.api || !!link());
      $$('[data-co]', root).forEach(function (b) { if (!b.dataset.busy) b.disabled = !ready; });
      var hint = q('[data-hint]');
      if (hint && !hint.dataset.err) hint.textContent = n && !state.z ? 'Choose where it\'s going to check out.' : '';
      if (opt.after) opt.after(n);
    };
    root.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || !root.contains(t)) return;
      var li = t.closest('li[data-k]'), k = li && li.dataset.k;
      if (t.dataset.q && k) {
        var to = state.q[k] + (+t.dataset.q);
        // removing a row moves the rows below (and the Undo bar) under the finger
        if (to <= 0) TAP.hold(null, 500);
        setQty(k, to);
      } else if (t.dataset.add) {
        var ks = t.dataset.add.split(',');
        // the shelf or the add-another card gives way to the list: hold the second tap
        TAP.hold(null, 500);
        addKeys(ks, 1);
        var nb = root.querySelector('li[data-k="' + ks[0] + '"] [data-q="1"]'); if (nb) nb.focus({ preventScroll: true });
      } else if (t.hasAttribute('data-undo-btn')) {
        if (lastRm) {
          var rk = lastRm.k;
          if (!state.q[rk]) state.q[rk] = lastRm.q;
          lastRm = null; TAP.hold(null, 400); save();
          var back = root.querySelector('li[data-k="' + rk + '"] [data-q="1"]'); if (back) back.focus({ preventScroll: true });
        }
      }
      else if (t.dataset.how) {
        // choosing Saskatoon adds the PST row above and moves the buttons down a little
        if (state.z !== t.dataset.how) TAP.hold(t, 450);
        state.z = t.dataset.how; save();
      }
      else if (t.hasAttribute('data-cx')) { ls.del('gc_code'); ls.del('gc_welcome'); var cm = q('[data-cmsg]'); if (cm) cm.textContent = ''; save(); var i = q('[data-ci]'); if (i) i.focus(); }
      else if (t.hasAttribute('data-co')) checkout(t, root);
    });
    // swipe an item left to delete it (Undo brings it back). The minus button at 1 also removes it.
    var sw = null;
    root.addEventListener('pointerdown', function (e) {
      var row = e.target.closest && e.target.closest('.gk-in'); if (!row || !root.contains(row)) return;
      if (e.button || e.target.closest('button,a,input,output')) return;
      sw = { row: row, li: row.closest('li[data-k]'), x: e.clientX, y: e.clientY, dx: 0, on: false, id: e.pointerId };
    });
    root.addEventListener('pointermove', function (e) {
      if (!sw || e.pointerId !== sw.id) return;
      var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (!sw.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
        if (dx > -10) return;
        sw.on = true; sw.row.classList.add('drag'); sw.li.classList.add('sw');
        try { sw.row.setPointerCapture(e.pointerId); } catch (x) {}
      }
      sw.dx = Math.min(0, dx);
      sw.row.style.transform = 'translateX(' + sw.dx + 'px)';
    });
    var swEnd = function () {
      if (!sw) return;
      var s0 = sw; sw = null;
      if (!s0.on) return;
      s0.row.classList.remove('drag');
      if (s0.dx < -Math.max(72, s0.row.offsetWidth * 0.33)) {
        s0.row.style.transform = 'translateX(-110%)';
        setTimeout(function () { setQty(s0.li.dataset.k, 0); }, still ? 0 : 180);
      } else { s0.row.style.transform = ''; setTimeout(function () { s0.li.classList.remove('sw'); }, 300); }
    };
    root.addEventListener('pointerup', swEnd);
    root.addEventListener('pointercancel', swEnd);
    root.addEventListener('submit', function (e) {
      var f = e.target.closest('[data-cf]'); if (!f) return;
      e.preventDefault();
      var i = f.querySelector('[data-ci]'), msg = q('[data-cmsg]'), v = (i.value || '').trim().toUpperCase().slice(0, 24);
      if (!v) { msg.textContent = 'Type your Chai Club code first.'; i.focus(); return; }
      if (data.codes && data.codes[v]) { ls.set('gc_code', v); i.value = ''; msg.textContent = data.codes[v] + '% off added.'; save(); }
      else msg.textContent = 'That isn\'t a code we know. A Square gift card or coupon can go in on the payment page.';
    });
    views.push(update); update();
    return update;
  }
  function render() {
    if (lastRm && state.q[lastRm.k] > 0) lastRm = null;
    paintPrices(); badge(); views.forEach(function (v) { v(); }); pill();
  }
  // a cart with its buttons is on screen (the drawer opened, or the cart page): express.js wakes up
  function shown() { try { D.dispatchEvent(new CustomEvent('gc:cart-shown')); } catch (e) {} }

  // ---- the brewing screen (_includes/brew-loader.html), for the on-site payment page ----
  W.GCBrew = (function () {
    var el = D.querySelector('[data-gc-brew]');
    if (!el) return { show: function () {}, done: function () {}, hide: function () {} };
    var box = el.firstElementChild, line = el.querySelector('[data-gc-brew-line]'), note = el.querySelector('[data-gc-brew-note]');
    var timer = 0, noteText = note.textContent, overflow = '';
    function say(t) { line.classList.remove('is-in'); void line.offsetWidth; line.textContent = t; line.classList.add('is-in'); }
    function trap(e) { if (e.key === 'Tab' || e.key === 'Escape') e.preventDefault(); }
    return {
      show: function (lines, n) {
        clearInterval(timer);
        var i = 0;
        el.classList.remove('is-done');
        note.textContent = n || noteText;
        say(lines[0]);
        if (lines.length > 1) timer = setInterval(function () { i = (i + 1) % lines.length; say(lines[i]); }, 2300);
        if (el.hidden) { el.hidden = false; overflow = H.style.overflow; H.style.overflow = 'hidden'; D.addEventListener('keydown', trap, true); box.focus({ preventScroll: true }); }
      },
      done: function (t, n) { clearInterval(timer); el.classList.add('is-done'); say(t); if (n) note.textContent = n; },
      hide: function () {
        clearInterval(timer); el.classList.remove('is-done');
        if (el.hidden) return;
        el.hidden = true; H.style.overflow = overflow; D.removeEventListener('keydown', trap, true);
      }
    };
  })();

  // ---- checkout: Square's payment page for this exact order ---------------
  function link() {
    var l = data.links[B.map(function (k) { return k + state.q[k]; }).join('') + '-' + state.z] || '';
    return SQUARE.test(l) ? l : '';
  }
  var waitTimer = 0;
  function wait(on) {
    clearTimeout(waitTimer);
    if (on) waitTimer = setTimeout(function () { if (W.GCVeil && !still) W.GCVeil.show(); else W.GCBrew.show(['Warming up the kettle…', 'Taking you to the payment page…']); }, 600);
    else { if (W.GCVeil) W.GCVeil.hide(); W.GCBrew.hide(); }
  }
  function hosted(fail) {
    var fallback = link();
    var done = function (to) {
      if (to && SQUARE.test(to)) { location.href = to; return; }
      wait(false);
      fail('Couldn\'t open checkout just now. Please try again in a moment, or email sip@godschai.com and we\'ll sort it.');
    };
    wait(true);
    if (!data.api) { done(fallback); return; }
    var body = { items: state.q, zone: state.z };
    if (state.n && state.n.trim()) body.note = state.n.trim();
    if (activeCode()) body.code = activeCode();
    fetch(data.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { done(j && j.url ? j.url : fallback); }, function () { done(fallback); });
  }
  function checkout(btn, root) {
    if (!count() || !state.z) return;
    var t = totals();
    track('begin_checkout', { currency: 'CAD', value: +(t.sub - t.saving).toFixed(2), items: gaItems(state.q) });
    if (data.payPage) { location.href = data.payPage; return; }
    var hint = root.querySelector('[data-hint]');
    btn.disabled = true; btn.dataset.busy = '1'; btn.textContent = 'Opening checkout…';
    hosted(function (msg) {
      delete btn.dataset.busy; btn.textContent = 'Check out'; render();
      if (hint) { hint.dataset.err = '1'; hint.textContent = msg; setTimeout(function () { delete hint.dataset.err; }, 8000); }
    });
  }

  // ---- the header button's count -----------------------------------------
  function badge() {
    var n = count();
    $$('#cartBtn').forEach(function (cb) {
      var ct = cb.querySelector('#count'); if (ct) ct.textContent = n;
      cb.classList.toggle('has', n > 0);
      cb.setAttribute('aria-label', 'Cart, ' + n + ' item' + (n === 1 ? '' : 's'));
    });
  }
  function pop() { var cb = D.getElementById('cartBtn'); if (!cb) return; cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop'); }

  // ---- slide-out cart -------------------------------------------------------
  var dw = null, pn = null, opened = false, back = null;
  function buildDrawer() {
    dw = D.createElement('div'); dw.className = 'gk-dw'; dw.hidden = true;
    dw.innerHTML = '<div class="gk-bd" data-close></div><section class="gk-pn" role="dialog" aria-modal="true" aria-labelledby="gkT">' +
      '<div class="gk-hd"><span class="gk-grab" aria-hidden="true"></span><h2 id="gkT" tabindex="-1" data-focus>Your cart <span data-n></span></h2><a class="gk-hl" href="' + data.cartPage + '">Full cart</a><button class="gk-xb" type="button" data-close aria-label="Close cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<div class="gk-sc">' + partA + partB + '</div><div class="gk-ft">' + partC + '</div></section>';
    D.body.append(dw); pn = dw.querySelector('.gk-pn');
    dw.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeDrawer(); });
    dw.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeDrawer(); return; }
      if (e.key !== 'Tab') return;
      var f = $$('button:not([disabled]),a[href],input,summary,[tabindex="0"]', pn).filter(function (x) { return x.offsetParent && !x.closest('[hidden]'); });
      if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    // drag the sheet down to close it on phones
    var y0 = null, dy = 0, sc = pn.querySelector('.gk-sc');
    pn.addEventListener('touchstart', function (e) { if (innerWidth > 700 || (e.target.closest('.gk-sc') && sc.scrollTop > 0) || e.target.closest('input,button,summary,.gk-in')) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
    pn.addEventListener('touchmove', function (e) { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); pn.style.transform = 'translateY(' + dy + 'px)'; pn.style.transition = 'none'; }, { passive: true });
    pn.addEventListener('touchend', function () { if (y0 === null) return; y0 = null; pn.style.transition = ''; pn.style.transform = ''; if (dy > 90) closeDrawer(); });
    mount(pn);
  }
  function openDrawer() {
    if (D.getElementById('gkPage')) { var h = D.querySelector('#gkPage h1'); if (h) { h.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); h.focus({ preventScroll: true }); } return; }
    if (!dw) buildDrawer();
    if (opened) return;
    TAP.hold(null, 450);
    opened = true; back = D.activeElement; dw.hidden = false; H.classList.add('gk-lock');
    var cb = D.getElementById('cartBtn'); if (cb) cb.setAttribute('aria-expanded', 'true');
    hideToast(); render(); shown();
    void dw.offsetWidth; dw.classList.add('on');
    setTimeout(function () { pn.querySelector('#gkT').focus({ preventScroll: true }); }, still ? 0 : 60);
  }
  function closeDrawer(quiet) {
    if (!dw || !opened) return;
    opened = false; dw.classList.remove('on'); H.classList.remove('gk-lock');
    var cb = D.getElementById('cartBtn'); if (cb) cb.setAttribute('aria-expanded', 'false');
    setTimeout(function () { if (!opened) dw.hidden = true; }, still ? 0 : 450);
    if (!quiet && back && back.focus) back.focus({ preventScroll: true });
    pill();
  }

  // ---- the note after each add ----------------------------------------------
  var toast = null, tt = 0;
  function hideToast() { if (toast) toast.classList.remove('on'); pill(); }
  function showToast(keys, max) {
    if (!toast) {
      toast = D.createElement('div'); toast.className = 'gk-toast'; toast.setAttribute('role', 'status');
      toast.innerHTML = '<div class="gk-tt"></div><button class="btn gk-tb" type="button">Check out</button>';
      D.body.append(toast);
      toast.querySelector('.gk-tb').addEventListener('click', function () { hideToast(); openDrawer(); });
    }
    var n = count(), t = totals(), k = keys[0];
    var what = keys.length > 1 ? 'Both blends' : esc(NAME(k));
    toast.querySelector('.gk-tt').innerHTML = thumb(k) + '<span>' + (max ? '<b>' + data.max + ' of each</b> is the most one order holds' : '<b>' + what + '</b> added') + '<small>' + n + ' pouch' + (n === 1 ? '' : 'es') + ' · ' + money(t.sub - t.saving - t.code) + '</small></span>';
    clearTimeout(tt); void toast.offsetWidth; toast.classList.add('on'); pill();
    tt = setTimeout(hideToast, 4200);
  }

  // ---- phones: a Check out pill while the header is out of sight ------------------
  var pl = null;
  function pill() {
    if (!pl) return;
    var hd = D.getElementById('hd'), t = totals();
    var show = count() > 0 && !opened && !(toast && toast.classList.contains('on')) && hd && hd.classList.contains('hide');
    pl.classList.toggle('on', !!show);
    pl.querySelector('[data-pt]').textContent = count() + ' pouch' + (count() === 1 ? '' : 'es') + ' · ' + money(t.sub - t.saving - t.code);
  }

  // ---- product pages: quantity pickers and the buy bar ---------------------------
  $$('[data-gc-pick]').forEach(function (p) {
    var out = p.querySelector('output'), less = p.querySelector('[data-gc-pick-less]'), more = p.querySelector('[data-gc-pick-more]');
    var show = function (v) { v = Math.max(1, Math.min(data.max, v)); out.textContent = v; less.disabled = v <= 1; more.disabled = v >= data.max; };
    less.addEventListener('click', function () { show(parseInt(out.textContent, 10) - 1); });
    more.addEventListener('click', function () { show(parseInt(out.textContent, 10) + 1); });
    show(1);
  });
  var sticky = D.querySelector('[data-gc-sticky]'), mainBuy = D.querySelector('[data-gc-buy-main]');
  if (sticky && mainBuy && W.IntersectionObserver) {
    new IntersectionObserver(function (es) { sticky.classList.toggle('is-on', !es[0].isIntersecting && es[0].boundingClientRect.top < 0); }).observe(mainBuy);
  }

  // ---- start -----------------------------------------------------------------
  function start() {
    var page = D.getElementById('gkPage'), cb = D.getElementById('cartBtn');
    if (page) {
      var A = page.querySelector('[data-a]'), Bx = page.querySelector('[data-b]');
      if (A) A.innerHTML = partA; if (Bx) Bx.innerHTML = partB + partC;
      var bar = page.querySelector('.gkp-bar'), main = Bx && Bx.querySelector('[data-co]'), mainSeen = true;
      var barUp = function () { if (bar) bar.classList.toggle('on', count() > 0 && !mainSeen); };
      if (main && 'IntersectionObserver' in W) new IntersectionObserver(function (es) { mainSeen = es[0].isIntersecting; barUp(); }, { rootMargin: '0px 0px -40px 0px' }).observe(main);
      mount(page, { after: barUp });
      if (cb) { cb.setAttribute('aria-current', 'page'); cb.addEventListener('click', openDrawer); }
      setTimeout(shown, 0);
    } else {
      if (cb) { cb.setAttribute('aria-haspopup', 'dialog'); cb.setAttribute('aria-expanded', 'false'); cb.addEventListener('click', function (e) { e.stopPropagation(); openDrawer(); }); }
      pl = D.createElement('button'); pl.type = 'button'; pl.className = 'gk-pill';
      pl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.3 10.6a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg><span data-pt></span><b>Check out</b>';
      pl.addEventListener('click', openDrawer); D.body.append(pl);
      var hd = D.getElementById('hd');
      if (hd && 'MutationObserver' in W) new MutationObserver(pill).observe(hd, { attributes: true, attributeFilter: ['class'] });
    }
    // every Add to cart button on the site
    D.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[data-gc-add],[data-gc-cart-open]');
      if (!el || el.closest('.gk-dw,#gkPage')) return;
      if (el.hasAttribute('data-gc-cart-open')) { e.preventDefault(); openDrawer(); return; }
      var scope = el.closest('[data-gc-buy]'), pick = scope && scope.querySelector('[data-gc-pick] output');
      var howMany = pick ? parseInt(pick.textContent, 10) || 1 : 1;
      var keys = el.getAttribute('data-gc-add').split(',').filter(function (k) { return state.q.hasOwnProperty(k); });
      if (!keys.length) return;
      var added = addKeys(keys, howMany);
      // the added note (and its Check out) slides in where the phone Add bar was: hold other taps
      TAP.hold(el, 500);
      var got = Object.keys(added);
      if (!got.length) {
        // already at the most one order can hold
        flash(el, 'Max ' + data.max + ' each');
        if (!page) showToast(keys, 'max');
        return;
      }
      pop();
      flash(el, 'Added ✓');
      if (page) return;
      showToast(got);
    });
    // the button's own label comes back after a moment; a label changed meanwhile (the brew guide's
    // blend picker sets data-was) is the one that comes back
    function flash(el, text) {
      if (!el.classList.contains('done')) el.dataset.was = el.innerHTML;
      clearTimeout(el._gcT); el.classList.add('done'); el.textContent = text;
      el._gcT = setTimeout(function () { el.innerHTML = el.dataset.was; delete el.dataset.was; el.classList.remove('done'); paintPrices(); }, 1400);
    }
    D.addEventListener('gc:welcome', render);
    $$('[data-gc-add],[data-gc-cart-open]').forEach(function (b) { b.hidden = false; });
    render();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();

  // back from the payment page: the page comes back exactly as it left; reset it
  W.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    wait(false);
    $$('[data-co]').forEach(function (b) { delete b.dataset.busy; b.textContent = 'Check out'; });
    try { var s = JSON.parse(ls.get(KEY) || 'null'); if (s && s.q) { state = s; if (typeof state.n !== 'string') state.n = ''; } } catch (x) {}
    render();
    try { D.dispatchEvent(new CustomEvent('gc:cart')); } catch (y) {}
  });
  // another tab changed the cart
  W.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    try { var s = JSON.parse(e.newValue || 'null'); if (s && s.q) { if (typeof s.n !== 'string') s.n = ''; state = s; render(); try { D.dispatchEvent(new CustomEvent('gc:cart')); } catch (y) {} } } catch (x) {}
  });

  // ---- for the on-site payment page (assets/js/pay.js), when it's switched on ----
  W.GCCart = {
    data: data,
    state: function () { return { q: JSON.parse(JSON.stringify(state.q)), z: state.z, n: state.n || '' }; },
    totals: totals,
    setZone: function (z) { if (data.fees.hasOwnProperty(z) && z !== state.z) { state.z = z; save(); } },
    clear: function () { B.forEach(function (k) { state.q[k] = 0; }); save(); },
    open: openDrawer, close: closeDrawer,
    isOpen: function () { return opened || !!D.getElementById('gkPage'); },
    hosted: hosted,
    code: activeCode,
    // for the checkout page (assets/sp/checkout.js)
    setQty: function (k, v) { if (state.q.hasOwnProperty(k)) setQty(k, v); },
    add: function (k, n) { if (state.q.hasOwnProperty(k)) addKeys([k], n || 1); },
    setCode: function (c) { c = String(c || '').trim().toUpperCase(); if (!data.codes || !data.codes[c]) return false; ls.set('gc_code', c); save(); return true; },
    clearCode: function () { ls.del('gc_code'); ls.del('gc_welcome'); save(); }
  };
  // the thank-you page: the order number and receipt our payment page just took
  var last = D.querySelector('[data-gc-last-order]');
  if (last) {
    try {
      var lo = JSON.parse(sessionStorage.getItem('gc_last_order') || 'null');
      if (lo && lo.receipt) {
        last.querySelector('[data-gc-last-num]').textContent = '#' + lo.receipt;
        var ra = last.querySelector('[data-gc-last-receipt]');
        // our own branded receipt when we have the payment id; Square's page otherwise
        if (lo.paymentId && /^[A-Za-z0-9_-]{20,64}$/.test(lo.paymentId)) { ra.href = '/receipt/?p=' + encodeURIComponent(lo.paymentId); ra.removeAttribute('target'); ra.hidden = false; }
        else if (lo.receiptUrl && /^https:\/\/squareup\.com\//.test(lo.receiptUrl)) { ra.href = lo.receiptUrl; ra.hidden = false; }
        last.hidden = false;
      }
    } catch (e) {}
  }
})();
