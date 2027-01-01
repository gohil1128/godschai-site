/* God's Chai checkout (/checkout/, shop-checkout.html), "slow pour" design, Dec 14.
 *
 * The order comes from the cart (window.GCCart, assets/sp/cart.js). The card goes into
 * Square's own secure fields (Web Payments SDK), so the number goes straight to Square,
 * which hands back a one-time token. The checkout service (checkout/api/pay.js) makes
 * the order and charges exactly its total at Square's prices. While the bank answers,
 * the design's payment wait screen runs (window.GCPay, assets/sp/loading.js), then the
 * page goes to /order-confirmed/ with the order number.
 *
 * If anything this needs isn't there (the service, its settings, Square's script), the
 * page hands people over to Square's own checkout page instead, so nobody is stuck.
 */
(function () {
  'use strict';
  var D = document, W = window;
  var SDK = 'https://web.squarecdn.com/v1/square.js';
  var STYLE = {
    '.input-container': { borderColor: '#D8CBBB', borderRadius: '14px' },
    '.input-container.is-focus': { borderColor: '#3C2116' },
    '.input-container.is-error': { borderColor: '#B3261E' },
    '.message-text': { color: '#6B5145' }, '.message-icon': { color: '#6B5145' },
    '.message-text.is-error': { color: '#B3261E' }, '.message-icon.is-error': { color: '#B3261E' },
    input: { backgroundColor: '#F2EBE1', color: '#3C2116', fontFamily: 'helvetica neue, sans-serif', fontSize: '16px' },
    'input::placeholder': { color: '#8A7466' }, 'input.is-error': { color: '#B3261E' }
  };
  var DECLINED = 'Your bank said no to that one. Try another card, or give them a ring.';
  var DECLINE = {
    INSUFFICIENT_FUNDS: 'That card’s a little short right now. Try another one?',
    CVV_FAILURE: 'That security code didn’t match. Give it another go.',
    ADDRESS_VERIFICATION_FAILURE: 'That postal code doesn’t match the one your bank has for this card.',
    INVALID_POSTAL_CODE: 'That postal code doesn’t match the one your bank has for this card.',
    INVALID_EXPIRATION: 'Check the expiry date: your bank didn’t like it.',
    EXPIRATION_FAILURE: 'Check the expiry date: your bank didn’t like it.',
    CARD_EXPIRED: 'That card has expired. Try another one?',
    CARD_DECLINED_VERIFICATION_REQUIRED: 'Your bank wants to double-check it’s you. Tap Pay again and follow its prompt.',
    CARD_TOKEN_EXPIRED: 'That took a little long. Tap Pay again.',
    CARD_TOKEN_USED: 'That took a little long. Tap Pay again.'
  };
  // the service's field names → the form's
  var FIELD = { email: 'email', phone: 'phone', first: 'first', last: 'last', line1: 'street', city: 'city', province: 'prov', postal: 'postal' };
  var POSTAL = /^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]) ?(\d[ABCEGHJ-NPRSTV-Z]\d)$/;
  var still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function $(id) { return D.getElementById(id); }
  function money(c) { return '$' + (c / 100).toFixed(2); }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uuid() {
    if (W.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }

  function start() {
    var root = $('gcCheckout'), C = W.GCCart, P = W.GCPay;
    if (!root) return;
    if (!C) { $('coMsg').textContent = 'The cart didn’t load. Try reloading the page.'; return; }
    var data = C.data, api = root.getAttribute('data-pay-api') || '';
    var onSite = !!api && (root.getAttribute('data-on-site') === 'true' || /[?&]try=1(&|$)/.test(location.search));
    var form = $('coForm'), F = form.elements, payBtn = $('coPay');
    var quote = null, quoteSeq = 0, quoteTimer = 0, card = null, payments = null, payReq = null;
    var ready = false, busy = false, started = false, waitT = 0;
    var ZONE = { yxe: 'saskatoon', ca: 'canada' }, HOW = { saskatoon: 'yxe', canada: 'ca' };
    var PRICE = Math.round(data.price * 100);

    function st() { return C.state(); }
    function count(s) { var n = 0; for (var k in s.q) n += s.q[k]; return n; }
    function key(s) { return JSON.stringify(s.q) + '|' + s.z + '|' + C.code(); }
    // the cart's own sums, in cents, until Square's quote is in (they match)
    function local(s) {
      var t = C.totals(), c = function (x) { return Math.round(x * 100); };
      return { subtotal: c(t.sub), pairDiscount: c(t.saving), saleDiscount: 0, codeDiscount: c(t.code || 0), tax: c(t.tax), shipping: s.z ? c(t.fee) : 0, total: c(t.total) };
    }
    function thumb(k, n) { return '<span class="co-th"><img src="' + data.items[k].img + '" alt="" loading="lazy">' + (n > 1 ? '<b>' + n + '</b>' : '') + '</span>'; }

    // ---- painting the page -------------------------------------------------
    function paint() {
      var s = st(), n = count(s), keys = data.blends.filter(function (k) { return s.q[k] > 0; });
      var empty = !n;
      ['coForm'].forEach(function (id) { $(id).hidden = empty; });
      if (empty) { $('coX').hidden = true; $('coOr').hidden = true; }
      else { $('coX').hidden = !walletsShown(); $('coOr').hidden = !walletsShown(); }
      $('coEmpty').hidden = !empty; $('coSumBtn').hidden = empty; $('coSide').hidden = empty; $('coBar').hidden = empty || handed;
      if (empty) return;
      var t = quote && quote.key === key(s) ? quote : local(s);
      var itemsHTML = keys.map(function (k) {
        return '<li data-k="' + k + '">' + thumb(k, 1) + '<span class="nm"><b>' + esc(data.items[k].name) + '</b><small>125 g pouch · about 25 cups</small>' +
          '<span class="co-q"><button type="button" data-q="-1" aria-label="' + (s.q[k] === 1 ? 'Remove ' : 'One less ') + esc(data.items[k].name) + '">−</button><output>' + s.q[k] + '</output><button type="button" data-q="1" aria-label="One more ' + esc(data.items[k].name) + '">+</button></span></span>' +
          '<span class="pr">' + money(s.q[k] * PRICE) + '</span></li>';
      }).join('');
      if ($('coItems').dataset.h !== itemsHTML) {
        var fa = D.activeElement, fk = fa && fa.closest && fa.closest('#coItems li[data-k]'), fq = fa && fa.dataset && fa.dataset.q;
        $('coItems').innerHTML = itemsHTML; $('coItems').dataset.h = itemsHTML;
        if (fk && fq) { var nb = $('coItems').querySelector('li[data-k="' + fk.dataset.k + '"] [data-q="' + fq + '"]') || $('coItems').querySelector('[data-q]'); if (nb) nb.focus({ preventScroll: true }); }
      }
      $('coN').textContent = n + ' pouch' + (n === 1 ? '' : 'es');
      $('tSub').textContent = money(t.subtotal);
      var pair = (t.pairDiscount || 0) + (t.saleDiscount || 0);
      $('tPairRow').hidden = !pair; $('tPair').textContent = '−' + money(pair);
      var code = C.code();
      $('tDisRow').hidden = !t.codeDiscount; $('tDis').textContent = '−' + money(t.codeDiscount || 0);
      $('tDisL').textContent = code ? code + ' · ' + (data.codes[code] || '') + '% off' : 'Code';
      $('tShipL').textContent = s.z === 'saskatoon' ? 'Saskatoon delivery' : s.z === 'canada' ? 'Shipping in Canada' : 'Delivery';
      $('tShip').textContent = !s.z ? 'Choose below' : t.shipping ? money(t.shipping) : 'Free';
      $('tTaxRow').hidden = !t.tax; $('tTax').textContent = money(t.tax);
      $('tAll').textContent = money(t.total);
      var freeAt = data.free.canada || 0, left = freeAt - n;
      $('coFree').innerHTML = s.z === 'canada' ? (left > 0 ? 'Add <b>' + left + ' more pouch' + (left === 1 ? '' : 'es') + '</b> and shipping is free.' : '<b>Free shipping</b> on this order.') : s.z === 'saskatoon' ? 'Free delivery anywhere in Saskatoon.' : 'Free delivery in Saskatoon, or free shipping in Canada from ' + freeAt + ' pouches.';
      var codeKey = code || '';
      if ($('coCode').dataset.c !== codeKey) $('coCode').dataset.c = codeKey, $('coCode').innerHTML = code
        ? '<p class="on"><span>' + esc(code) + ' · ' + (data.codes[code] || '') + '% off' + (quote && quote.key === key(s) && quote.codeDiscount ? '' : '') + '</span><button type="button" data-cx>Remove</button></p>'
        : '<form data-cf><input data-ci placeholder="Chai Club code" aria-label="Chai Club code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done"><button class="btn ghost" type="submit">Apply</button></form><p data-cm aria-live="polite"></p>';
      $('coSumTh').innerHTML = '<img src="' + data.items[keys[0]].img + '" alt="">' + (n > 1 ? '<b>' + n + '</b>' : '');
      $('coSumN').textContent = n + ' pouch' + (n === 1 ? '' : 'es') + ' · ' + ($('coSumBtn').getAttribute('aria-expanded') === 'true' ? 'tap to hide' : 'tap to see');
      $('coSumT').textContent = money(t.total); $('coBarT').textContent = money(t.total);
      if (!busy) {
        var label = !ready ? 'Getting the kettle on…' : !s.z ? 'Choose delivery above' : (quote && quote.key === key(s)) ? 'Pay ' + money(t.total) : 'Working out your total…';
        payBtn.textContent = label; $('coBarPay').textContent = (quote && quote.key === key(s)) ? 'Pay ' + money(t.total) : 'Pay';
        payBtn.disabled = !(ready && s.z && quote && quote.key === key(s));
      }
      $('coCa').textContent = (freeAt && n >= freeAt ? 'Free' : money(Math.round((data.fees.canada || 0) * 100))) + ' · tracked';
      [].forEach.call(D.querySelectorAll('[data-how]'), function (b) { b.setAttribute('aria-checked', String(ZONE[b.dataset.how] === s.z)); });
      var how = $('coHow');
      $('coShipNote').textContent = s.z === 'saskatoon' ? how.getAttribute('data-yxe-note')
        : s.z === 'canada' ? how.getAttribute('data-ca-note').replace(/\.$/, '') + (freeAt && n >= freeAt ? ', free on this order.' : ', ' + money(Math.round(data.fees.canada * 100)) + ' (free from ' + freeAt + ' pouches).')
        : 'Choose Saskatoon delivery or shipping in Canada.';
      saskatoon(s.z === 'saskatoon');
    }
    var wasYxe = null, cityBefore = '', provBefore = '';
    function saskatoon(on) {
      if (on === wasYxe) return;
      if (on) { cityBefore = F.city.value; provBefore = F.prov.value; F.city.value = 'Saskatoon'; F.prov.value = 'SK'; }
      else if (wasYxe) { F.city.value = cityBefore; F.prov.value = provBefore; }
      F.city.readOnly = on; F.prov.disabled = on; wasYxe = on;
    }

    // ---- the checkout service ---------------------------------------------
    // Retries keep the same body, so the same attempt ID: never a second charge.
    function post(body, retries) {
      var ctl = W.AbortController ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : 0;
      return fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, signal: ctl ? ctl.signal : undefined })
        .then(function (r) { clearTimeout(timer); return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) { if (res.status >= 500 && retries > 0) return wait(1500).then(function () { return post(body, retries - 1); }); return res; },
          function (e) { clearTimeout(timer); if (retries > 0) return wait(1500).then(function () { return post(body, retries - 1); }); throw e; });
    }
    function requote() {
      var s = st(); clearTimeout(quoteTimer);
      if (!count(s) || !s.z) { paint(); return Promise.resolve(); }
      var seq = ++quoteSeq; paint();
      return post(JSON.stringify({ action: 'quote', items: s.q, zone: s.z, code: C.code() || undefined }), 1).then(function (r) {
        if (seq !== quoteSeq) return;
        if (r.status === 400 && r.body && r.body.error === 'bad_code') { C.clearCode(); msg('That code doesn’t work any more, so it’s off your total.'); return requote(); }
        if (r.status !== 200 || typeof r.body.total !== 'number') throw new Error('quote');
        quote = r.body; quote.key = key(s); paint();
        if (ready && !payReq) wallets(); else walletTotal();
      });
    }
    function requoteSoon() {
      clearTimeout(quoteTimer);
      quoteTimer = setTimeout(function () { requote().catch(function () { msg('Couldn’t work out your total just now. Check your connection, then try again.'); }); }, 250);
    }
    function msg(t) { if (handed && !t) return; $('coMsg').textContent = t || ''; }
    var handed = false;

    // ---- the form ---------------------------------------------------------
    function bad(f, text) {
      var box = D.querySelector('[data-f="' + f + '"]'); if (!box) return null;
      box.classList.add('bad');
      var e = box.querySelector('.err'); if (e && text) { e.dataset.was = e.dataset.was || e.textContent; e.textContent = text; }
      return box.querySelector('input,select');
    }
    function check() {
      var s = st(), v = {}, list = [];
      ['email', 'phone', 'first', 'last', 'street', 'apt', 'city', 'prov', 'postal'].forEach(function (f) {
        v[f] = (F[f].value || '').trim().replace(/\s+/g, ' ');
        var box = D.querySelector('[data-f="' + f + '"]'); if (box) { box.classList.remove('bad'); var e = box.querySelector('.err'); if (e && e.dataset.was) e.textContent = e.dataset.was; }
      });
      if (!s.z) { msg('Choose Saskatoon delivery or shipping in Canada.'); return null; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) list.push('email');
      var ph = v.phone.replace(/[^\d+]/g, '');
      if (ph && !/^(\+?1)?\d{10}$/.test(ph) && !/^\+\d{8,15}$/.test(ph)) list.push('phone');
      if (!v.first) list.push('first');
      if (!v.last) list.push('last');
      if (v.street.length < 3) list.push('street');
      $('coCardBox').classList.remove('bad');
      $('coPcErr').textContent = 'Check the postal code.';
      if (s.z === 'saskatoon') { v.city = 'Saskatoon'; v.prov = 'SK'; }
      if (v.city.length < 2) list.push('city');
      var pm = v.postal.toUpperCase().replace('-', ' ').match(POSTAL);
      if (!pm) list.push('postal');
      else { v.postal = pm[1] + ' ' + pm[2]; F.postal.value = v.postal; if (s.z === 'saskatoon' && !/^S7/.test(v.postal)) list.push('notyxe'); }
      list.forEach(function (f) { if (f === 'notyxe') notSaskatoon(); else bad(f); });
      if (list.length) {
        msg(list.length === 1 ? 'One thing to fix above.' : list.length + ' things to fix above.');
        var el = bad(list[0] === 'notyxe' ? 'postal' : list[0]);
        if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }
        return null;
      }
      return v;
    }
    // free delivery is for Saskatoon addresses: offer shipping instead
    function notSaskatoon() {
      bad('postal');
      $('coPcErr').innerHTML = 'That postal code is outside Saskatoon, where delivery is free. <button type="button" id="coShipIt">Ship it instead</button>';
    }

    // ---- paying -----------------------------------------------------------
    var screen = {
      show: function () { if (P) { P.open({ demo: false }); waitT = setTimeout(function () { P.step(1); }, 1400); } },
      hide: function () { clearTimeout(waitT); if (P) P.close(); },
      done: function (order) { clearTimeout(waitT); if (P) { P.step(2); setTimeout(function () { P.finish('ok', { order: order, going: 'Taking you to your order…' }); }, 350); } }
    };
    function payWith(method, isCard) {
      if (busy || !method) return;
      msg('');
      var s = st(), v = check();
      if (!v || !quote || quote.key !== key(s)) return;
      busy = true; payBtn.disabled = true; payBtn.textContent = 'Checking your card…';
      var tokenizing = isCard ? method.tokenize({
        amount: (quote.total / 100).toFixed(2), currencyCode: 'CAD', intent: 'CHARGE', customerInitiated: true, sellerKeyedIn: false,
        billingContact: { givenName: v.first, familyName: v.last, email: v.email, phone: v.phone || undefined, addressLines: [v.street, v.apt].filter(Boolean), city: v.city, state: v.prov, countryCode: 'CA', postalCode: v.postal }
      }) : method.tokenize();
      Promise.resolve(tokenizing).then(function (res) {
        if (!res || res.status !== 'OK' || !res.token) {
          busy = false; paint();
          if (!res || (res.status !== 'Cancel' && res.status !== 'Abort')) msg('Have another look at your card details.');
          return;
        }
        send(res.token, v, s);
      }, function () { busy = false; paint(); msg('Have another look at your card details.'); });
    }
    function send(token, v, s) {
      screen.show();
      var body = JSON.stringify({
        action: 'pay', attempt: uuid(), token: token, items: s.q, zone: s.z, expectTotal: quote.total,
        contact: { email: v.email, phone: v.phone }, code: C.code() || undefined, optIn: !!(F.club && F.club.checked),
        note: (s.n || '').trim() || undefined,
        address: { first: v.first, last: v.last, line1: v.street, line2: v.apt, city: v.city, province: v.prov, postal: v.postal }
      });
      post(body, 2).then(function (r) {
        if (r.status === 200 && r.body && r.body.ok) return done(r.body, v);
        if (r.status !== 402) screen.hide(); else clearTimeout(waitT);
        busy = false; paint();
        var e = r.body && r.body.error;
        if (r.status === 402) {
          // the design's declined screen: nothing charged, back to the filled-in order, the card box marked
          var why = DECLINE[r.body.code] || DECLINED;
          if (P) { P.open({ demo: false }); P.finish('no', { why: why + ' Nothing was charged.', live: true }); }
          $('coCardBox').classList.add('bad'); msg('That card was declined. Nothing was charged. Check the details or use another card.');
        }
        else if (r.status === 409 && typeof r.body.total === 'number') { quote = r.body; quote.key = key(s); paint(); walletTotal(); msg('Heads up: your total just changed to ' + money(r.body.total) + '. Tap Pay to go ahead.'); }
        else if (r.status === 400 && e === 'not_saskatoon') notSaskatoon();
        else if (r.status === 400 && e === 'code_used') { C.clearCode(); requoteSoon(); msg((r.body.code || 'That code') + ' has already been used with this email, so it’s off your total. Check the new total, then tap Pay.'); }
        else if (r.status === 503 && e === 'code_check') msg('We couldn’t check your Chai Club code just now, and nothing was charged. Try again in a moment, or remove the code to pay without it.');
        else if (r.status === 400 && e === 'bad_code') { C.clearCode(); requoteSoon(); msg('That code doesn’t work any more, so it’s off your total. Check it, then tap Pay.'); }
        else if (r.status === 400 && FIELD[e]) { var el = bad(FIELD[e]); msg('One thing to fix above.'); if (el) el.focus(); }
        else if (r.status === 429) msg('Whoa, that’s a lot of tries. Take a breather and try again in a few minutes.');
        else if (r.status >= 500) msg('We couldn’t confirm the payment. Before trying again, check your inbox for a receipt: no receipt means nothing was charged.');
        else msg('We couldn’t take the payment just now, and nothing was charged. Try again in a moment.');
      }, function () {
        screen.hide(); busy = false; paint();
        msg('We lost the connection before your bank answered. Before trying again, check your inbox for a receipt: no receipt means nothing was charged.');
      });
    }
    function done(r, v) {
      screen.done(r.receipt ? '#' + r.receipt : '');
      try { sessionStorage.setItem('gc_last_order', JSON.stringify({ receipt: r.receipt, receiptUrl: r.receiptUrl, paymentId: r.paymentId, total: r.total, zone: r.zone })); } catch (e) {}
      // they ticked "Join the Chai Club": sign them up too (the welcome email goes out from there)
      var clubApi = root.getAttribute('data-club-api');
      if (F.club && F.club.checked && clubApi && W.fetch) {
        try { fetch(clubApi, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: v.email, source: root.getAttribute('data-club-source') || '' }), keepalive: true }).catch(function () {}); } catch (e) {}
      }
      C.clear();
      setTimeout(function () { location.href = root.getAttribute('data-thanks') + '?order=' + encodeURIComponent(r.receipt || ''); }, 2200);
    }

    // ---- Apple Pay / Google Pay, where the device and Square allow them --------
    var shown = { ap: false, gp: false };
    function walletsShown() { return shown.ap || shown.gp; }
    function walletTotal() { if (payReq && quote) try { payReq.update({ total: { amount: (quote.total / 100).toFixed(2), label: 'God’s Chai' } }); } catch (e) {} }
    function wallets() {
      if (!payments || !quote) return;
      try { payReq = payments.paymentRequest({ countryCode: 'CA', currencyCode: 'CAD', total: { amount: (quote.total / 100).toFixed(2), label: 'God’s Chai' } }); } catch (e) { return; }
      var both = function () { $('coX').classList.toggle('one', !(shown.ap && shown.gp)); paint(); };
      Promise.resolve().then(function () { return payments.applePay(payReq); }).then(function (ap) {
        var b = $('coAp'); b.hidden = false; shown.ap = true; both();
        b.addEventListener('click', function (e) { e.preventDefault(); payWith(ap); });
      }).catch(function () {});
      Promise.resolve().then(function () { return payments.googlePay(payReq); }).then(function (gp) {
        return gp.attach('#coGp', { buttonColor: 'white', buttonSizeMode: 'fill', buttonType: 'long' }).then(function () {
          var b = $('coGp'); b.hidden = false; shown.gp = true; both();
          b.addEventListener('click', function (e) { e.preventDefault(); payWith(gp); });
        });
      }).catch(function () {});
    }

    // ---- getting going ------------------------------------------------------
    function loadSDK() {
      return new Promise(function (res, rej) {
        if (W.Square) { res(W.Square); return; }
        var el = D.createElement('script'), t = setTimeout(function () { rej(new Error('timeout')); }, 15000);
        el.src = SDK; el.async = true;
        el.onload = function () { clearTimeout(t); if (W.Square) res(W.Square); else rej(new Error('missing')); };
        el.onerror = function () { clearTimeout(t); rej(new Error('load')); };
        D.head.appendChild(el);
      });
    }
    // Square's own checkout page, as before
    function handOver() {
      handed = true;
      $('coForm').hidden = true; $('coBar').hidden = true;
      $('coH').innerHTML = 'Off to <em>Square…</em>';
      C.hosted(function (m) { $('coForm').hidden = false; msg(m); });
    }
    function begin() {
      if (started || !count(st())) return;
      started = true;
      if (!onSite) { handOver(); return; }
      var ctl = W.AbortController ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : 0;
      fetch(api, { signal: ctl ? ctl.signal : undefined })
        .then(function (r) { clearTimeout(t); return r.json(); })
        .then(function (cfg) {
          if (!cfg || !cfg.ready || !cfg.applicationId) throw new Error('not ready');
          return loadSDK().then(function (Sq) { return Sq.payments(cfg.applicationId, cfg.locationId); });
        })
        .then(function (p) { payments = p; return p.card({ style: STYLE }); })
        .then(function (c) { return c.attach('#coCardBox').then(function () { card = c; $('coCardBox').classList.remove('warm'); }); })
        .then(function () { return requote(); })
        .then(function () { ready = true; paint(); if (quote) wallets(); })
        .catch(handOver);
    }

    // ---- wiring -------------------------------------------------------------
    form.addEventListener('submit', function (e) { e.preventDefault(); payWith(card, true); });
    $('coBarPay').addEventListener('click', function () { payWith(card, true); });
    $('coHow').addEventListener('click', function (e) { var b = e.target.closest('[data-how]'); if (b) { msg(''); C.setZone(ZONE[b.dataset.how]); } });
    $('coSide').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || busy) return;
      var li = b.closest('li[data-k]');
      if (li && b.dataset.q) C.setQty(li.dataset.k, (st().q[li.dataset.k] || 0) + (+b.dataset.q));
      else if (b.hasAttribute('data-cx')) C.clearCode();
    });
    $('coSide').addEventListener('submit', function (e) {
      e.preventDefault();
      var i = e.target.querySelector('[data-ci]'), m = e.target.parentNode.querySelector('[data-cm]');
      if (!i.value.trim()) { if (m) m.textContent = 'Type your Chai Club code first.'; i.focus(); return; }
      if (!C.setCode(i.value)) { if (m) m.textContent = 'That isn’t a code we know.'; i.select(); }
    });
    [].forEach.call(D.querySelectorAll('.fld input'), function (i) { i.addEventListener('input', function () { i.closest('.fld').classList.remove('bad'); }); });
    form.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('#coShipIt')) return;
      D.querySelector('[data-f="postal"]').classList.remove('bad'); $('coPcErr').textContent = 'Check the postal code.'; msg('');
      C.setZone('canada'); F.city.focus();
    });
    F.postal.addEventListener('blur', function () { var m = F.postal.value.trim().toUpperCase().replace('-', ' ').match(POSTAL); if (m) F.postal.value = m[1] + ' ' + m[2]; });
    $('coSumBtn').addEventListener('click', function () {
      var o = $('coSumBtn').getAttribute('aria-expanded') !== 'true';
      $('coSumBtn').setAttribute('aria-expanded', String(o)); $('coSide').dataset.open = String(o); paint();
    });
    $('coTry').addEventListener('click', function () { if (W.GCTap) W.GCTap.hold(null, 500); C.add(data.blends[0], 1); });
    // the sticky Pay bar on phones, while the real button is out of sight
    if ('IntersectionObserver' in W) {
      var seen = true, top = true, up = function () { $('coBar').classList.toggle('on', !seen && !top && !busy); };
      new IntersectionObserver(function (es) { seen = es[0].isIntersecting; up(); }).observe(payBtn);
      new IntersectionObserver(function (es) { top = es[0].isIntersecting; up(); }).observe($('coH'));
    }
    D.addEventListener('gc:cart', function () {
      if (busy) return;
      quote = null; paint();
      if (!count(st())) return;
      if (!started) begin(); else if (onSite && ready) requoteSoon();
    });
    W.addEventListener('pageshow', function (e) { if (e.persisted) { busy = false; screen.hide(); paint(); } });

    paint();
    begin();
  }
  // cart.js comes later in the page; both have run by the time this fires
  if (W.GCCart && D.readyState === 'complete') start(); else D.addEventListener('DOMContentLoaded', start);
})();
