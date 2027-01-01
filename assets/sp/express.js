/* God's Chai: Apple Pay and Google Pay right in the cart (slide-out cart and /cart/), Dec 20.
 *
 * The buttons sit under Check out (markup in cart.js, partC) and show only where the
 * device has the wallet. Tapping one opens the wallet's own sheet, which already has the
 * buyer's name, address, email and phone: someone with nothing saved is asked for them
 * there, by Apple or Google, and nowhere else. Delivery is chosen in the sheet too: a
 * Saskatoon address (postal code S7…) gets free Saskatoon delivery or shipping, any other
 * Canadian address gets shipping, and an address outside Canada is turned away. Each
 * change asks the checkout service for Square's own total (checkout/api/pay.js,
 * action "quote"), so the sheet always shows exactly what will be charged.
 *
 * The card never touches this page: Square's Web Payments SDK hands back a one-time
 * token, and checkout/api/pay.js makes the order and charges it, the same as our
 * payment page (assets/sp/checkout.js). While the bank answers, the payment wait screen
 * runs (window.GCPay, loading.js); then it's on to /order-confirmed/.
 *
 * If anything is missing (the service, Square's script, a wallet on this device) the
 * buttons simply stay hidden and Check out works as before.
 */
(function () {
  'use strict';
  var D = document, W = window, C = W.GCCart;
  if (!C || !C.data || !C.data.payApi || D.getElementById('gcCheckout')) return;
  var data = C.data, API = data.payApi;
  var SDK = 'https://web.squarecdn.com/v1/square.js';
  var SHOP = 'God’s Chai';
  var ZONE = { saskatoon: 'Saskatoon delivery', canada: 'Shipping in Canada' };
  var DECLINED = 'Your bank said no to that one. Try another card, or give them a ring.';
  var DECLINE = {
    INSUFFICIENT_FUNDS: 'That card’s a little short right now. Try another one?',
    ADDRESS_VERIFICATION_FAILURE: 'That postal code doesn’t match the one your bank has for this card.',
    INVALID_POSTAL_CODE: 'That postal code doesn’t match the one your bank has for this card.',
    CARD_EXPIRED: 'That card has expired. Try another one?',
    CARD_DECLINED_VERIFICATION_REQUIRED: 'Your bank wants to double-check it’s you. Try again and follow its prompt.',
    CARD_TOKEN_EXPIRED: 'That took a little long. Tap the button again.',
    CARD_TOKEN_USED: 'That took a little long. Tap the button again.'
  };
  // what the service calls a field it couldn't use → how we name it to the buyer
  var MISSING = { email: 'email', first: 'name', last: 'name', line1: 'street address', city: 'city', province: 'province', postal: 'postal code', phone: 'phone number' };

  var status = 'idle', payments = null, req = null, busy = false, waitT = 0, refreshT = 0;
  var has = { ap: null, gp: null }, chosen = 'saskatoon', zonesNow = ['saskatoon', 'canada'], quotes = {};

  // the delivery picked in the cart: the wallet sheet opens on it (Saskatoon when none is picked yet)
  function cartZone() { var z = C.state().z; return ZONE[z] ? z : 'saskatoon'; }
  // the sheet's figures for the cart's delivery, sent before it opens
  function syncSheet() {
    var t = quotes[key(chosen)];
    if (!req || !t) return false;
    var u = sheet(t, chosen); u.shippingOptions = options(zonesNow);
    try { req.update(u); } catch (e) {}
    return true;
  }
  function count() { var s = C.state(), n = 0; for (var k in s.q) n += s.q[k]; return n; }
  function cents(c) { return (c / 100).toFixed(2); }
  function money(c) { return '$' + cents(c); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uuid() {
    if (W.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }
  function box() { return D.querySelector('[data-xp]'); }
  function hint(t) {
    var b = box(), h = b && b.parentNode.querySelector('[data-hint]');
    if (!h) return;
    if (t) { h.dataset.err = '1'; clearTimeout(h._t); h._t = setTimeout(function () { delete h.dataset.err; }, 12000); }
    else delete h.dataset.err;
    h.textContent = t || '';
  }

  // ---- the checkout service ---------------------------------------------------
  // Retries keep the same body, so the same attempt ID: never a second charge.
  function post(body, retries) {
    var ctl = W.AbortController ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : 0;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(timer); return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) { if (res.status >= 500 && retries > 0) return wait(1500).then(function () { return post(body, retries - 1); }); return res; },
        function (e) { clearTimeout(timer); if (retries > 0) return wait(1500).then(function () { return post(body, retries - 1); }); throw e; });
  }
  function key(zone) { return JSON.stringify(C.state().q) + '|' + zone + '|' + C.code(); }
  // Square's totals for this cart going to this zone, in cents (kept until the cart changes)
  function quote(zone) {
    var k = key(zone);
    if (quotes[k]) return Promise.resolve(quotes[k]);
    return post(JSON.stringify({ action: 'quote', items: C.state().q, zone: zone, code: C.code() || undefined }), 1).then(function (r) {
      if (r.status === 400 && r.body && r.body.error === 'bad_code') { C.clearCode(); return quote(zone); }
      if (r.status !== 200 || typeof r.body.total !== 'number') throw new Error('quote');
      quotes[k] = r.body; return r.body;
    });
  }

  // ---- what the wallet sheet shows ------------------------------------------------
  function shipCents(zone) {
    var n = count(), free = data.free[zone] || 0;
    return free && n >= free ? 0 : Math.round((data.fees[zone] || 0) * 100);
  }
  // the choices the sheet offers, the one that's ticked first: the wallet keeps whatever is ticked,
  // and the total we hand back must be for that same choice
  function ordered(zones) { return zones.indexOf(chosen) > 0 ? [chosen].concat(zones.filter(function (z) { return z !== chosen; })) : zones.slice(); }
  function options(zones) {
    return ordered(zones).map(function (z) {
      var c = shipCents(z);
      return { id: z, label: ZONE[z] + (z === 'canada' ? ' (tracked)' : ''), amount: cents(c) };
    });
  }
  // a Saskatoon postal code (all start S7) gets free delivery too; everywhere else in Canada, shipping
  function zonesFor(postal) { return /^S7/i.test(String(postal || '').replace(/\s/g, '')) ? ['saskatoon', 'canada'] : ['canada']; }
  function sheet(t, zone) {
    var n = count(), code = C.code(), items = [{ label: n + ' pouch' + (n === 1 ? '' : 'es'), amount: cents(t.subtotal) }];
    if (t.pairDiscount) items.push({ label: 'Pair price', amount: cents(-t.pairDiscount) });
    if (t.saleDiscount) items.push({ label: (data.promo && data.promo.label) || 'Sale', amount: cents(-t.saleDiscount) });
    if (t.codeDiscount) items.push({ label: (code || 'Chai Club') + ' · ' + ((data.codes || {})[code] || '') + '% off', amount: cents(-t.codeDiscount) });
    items.push({ label: ZONE[zone], amount: cents(t.shipping) });
    if (t.tax) items.push({ label: data.taxName + (data.tax[zone] ? ' (' + Math.round(data.tax[zone] * 100) + '%)' : ''), amount: cents(t.tax) });
    return { lineItems: items, total: { amount: cents(t.total), label: SHOP } };
  }
  var OOPS = 'We couldn’t work out your total just now. Try again in a moment.';
  function onContact(c) {
    if (c && c.countryCode && c.countryCode !== 'CA') {
      return { error: 'We deliver in Canada only.', shippingErrors: { country: 'We deliver in Canada only.' } };
    }
    // Google Pay sends the address again whenever the sheet changes. Keep the delivery the buyer
    // ticked (it used to snap back to Saskatoon, so the sheet showed Saskatoon's total beside
    // "Shipping in Canada"); pick the first one only if the ticked one isn't offered here.
    var zones = zonesNow = zonesFor(c && c.postalCode);
    if (zones.indexOf(chosen) < 0) chosen = zones[0];
    return quote(chosen).then(function (t) { var u = sheet(t, chosen); u.shippingOptions = options(zones); return u; }, function () { return { error: OOPS }; });
  }
  function onOption(o) {
    if (o && ZONE[o.id]) chosen = o.id;
    return quote(chosen).then(function (t) { return sheet(t, chosen); }, function () { return { error: OOPS }; });
  }

  // ---- paying -------------------------------------------------------------------
  var screen = {
    show: function () { if (W.GCPay) { W.GCPay.open({ demo: false }); waitT = setTimeout(function () { W.GCPay.step(1); }, 1400); } },
    hide: function () { clearTimeout(waitT); if (W.GCPay) W.GCPay.close(); },
    done: function (order) { clearTimeout(waitT); if (W.GCPay) { W.GCPay.step(2); setTimeout(function () { W.GCPay.finish('ok', { order: order, going: 'Taking you to your order…' }); }, 350); } }
  };
  function payWith(method, name) {
    if (busy || status !== 'ready' || !count()) return;
    hint(''); busy = true;
    if (chosen !== cartZone()) { chosen = cartZone(); zonesNow = ['saskatoon', 'canada']; syncSheet(); }
    var cart = C.state(), tokenizing;
    // Apple Pay: tokenize() has to run right inside the tap, before anything else waits
    try { tokenizing = method.tokenize(); } catch (e) { busy = false; return; }
    Promise.resolve(tokenizing).then(function (res) {
      if (!res || res.status !== 'OK' || !res.token) {
        busy = false;
        if (res && res.status && res.status !== 'Cancel' && res.status !== 'Abort') hint(name + ' didn’t go through, and nothing was charged. Try again, or tap Check out.');
        return;
      }
      var d = res.details || {}, sh = d.shipping || {}, c = sh.contact || {}, b = d.billing || {};
      var zone = sh.option && ZONE[sh.option.id] ? sh.option.id : chosen;
      var first = String(c.givenName || b.givenName || '').trim(), last = String(c.familyName || b.familyName || '').trim();
      if (!last && first.indexOf(' ') > 0) { last = first.slice(first.lastIndexOf(' ') + 1); first = first.slice(0, first.lastIndexOf(' ')); }
      var phone = String(c.phone || b.phone || '').replace(/[^\d+]/g, '');
      if (phone && !/^(\+?1)?\d{10}$/.test(phone) && !/^\+\d{8,15}$/.test(phone)) phone = '';
      var lines = (c.addressLines || []).filter(Boolean);
      var buyer = {
        email: String(c.email || b.email || '').trim(), phone: phone,
        address: { first: first, last: last, line1: lines[0] || '', line2: lines.slice(1).join(', '), city: c.city || '', province: c.state || '', postal: c.postalCode || '' }
      };
      screen.show();
      return quote(zone).then(function (t) { return send(res.token, buyer, zone, t, cart, name); });
    }).catch(function () {
      // the buyer closed the sheet, or the quote didn't come back: nothing was charged
      screen.hide(); busy = false;
    });
  }
  function send(token, buyer, zone, t, cart, name) {
    var body = JSON.stringify({
      action: 'pay', attempt: uuid(), token: token, items: cart.q, zone: zone, expectTotal: t.total, wallet: true,
      contact: { email: buyer.email, phone: buyer.phone }, code: C.code() || undefined, optIn: false,
      note: (cart.n || '').trim() || undefined, address: buyer.address
    });
    return post(body, 2).then(function (r) {
      if (r.status === 200 && r.body && r.body.ok) return done(r.body);
      busy = false;
      var e = r.body && r.body.error;
      if (r.status === 402) {
        clearTimeout(waitT);
        var why = DECLINE[r.body.code] || DECLINED;
        if (W.GCPay) W.GCPay.finish('no', { why: why + ' Nothing was charged.', live: true });
        hint('That card was declined. Nothing was charged. Try another card in ' + name + ', or tap Check out.');
        return;
      }
      screen.hide();
      if (r.status === 409 && typeof r.body.total === 'number') { quotes[key(zone)] = r.body; refresh(); hint('Heads up: your total just changed to ' + money(r.body.total) + '. Tap ' + name + ' again to pay that.'); }
      else if (r.status === 400 && e === 'not_saskatoon') hint('That address is outside Saskatoon, where delivery is free. Tap ' + name + ' again and choose shipping.');
      else if (r.status === 400 && e === 'code_used') { C.clearCode(); hint((r.body.code || 'That code') + ' has already been used with this email, so it’s off your total. Tap ' + name + ' again to pay without it.'); }
      else if (r.status === 503 && e === 'code_check') hint('We couldn’t check your Chai Club code just now, and nothing was charged. Try again in a moment.');
      else if (r.status === 400 && e === 'bad_code') { C.clearCode(); hint('That code doesn’t work any more, so it’s off your total. Tap ' + name + ' again.'); }
      else if (r.status === 400 && MISSING[e]) hint('Your ' + name + ' address is missing its ' + MISSING[e] + '. Add it there, or tap Check out to type it in.');
      else if (r.status === 429) hint('Whoa, that’s a lot of tries. Take a breather and try again in a few minutes.');
      else if (r.status >= 500) hint('We couldn’t confirm the payment. Before trying again, check your inbox for a receipt: no receipt means nothing was charged.');
      else hint('We couldn’t take the payment just now, and nothing was charged. Try again in a moment, or tap Check out.');
    }, function () {
      screen.hide(); busy = false;
      hint('We lost the connection before your bank answered. Before trying again, check your inbox for a receipt: no receipt means nothing was charged.');
    });
  }
  function done(r) {
    screen.done(r.receipt ? '#' + r.receipt : '');
    try { sessionStorage.setItem('gc_last_order', JSON.stringify({ receipt: r.receipt, receiptUrl: r.receiptUrl, paymentId: r.paymentId, total: r.total, zone: r.zone })); } catch (e) {}
    C.clear();
    setTimeout(function () { location.href = data.thanks + '?order=' + encodeURIComponent(r.receipt || ''); }, 2200);
  }

  // ---- showing the buttons ---------------------------------------------------------
  function paint() {
    var b = box(); if (!b) return;
    var ap = b.querySelector('[data-xp-ap]'), gp = b.querySelector('[data-xp-gp]');
    if (ap) ap.hidden = !has.ap;
    if (gp) gp.hidden = !has.gp;
    b.querySelector('.gk-xr').classList.toggle('one', !(has.ap && has.gp));
    b.hidden = !(status === 'ready' && count() > 0 && (has.ap || has.gp));
  }
  // the cart changed: new totals for the sheet (the wallet shows them the next time it opens)
  function refresh() {
    clearTimeout(refreshT);
    if (status !== 'ready' || !req || !count()) { paint(); return; }
    refreshT = setTimeout(function () {
      quote(chosen).then(function (t) {
        var u = sheet(t, chosen); u.shippingOptions = options(zonesNow);
        try { req.update(u); } catch (e) {}
      }).catch(function () {});
    }, 300);
    paint();
  }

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
  function start() {
    var b = box();
    if (status !== 'idle' || !b || !count()) return;
    status = 'loading';
    var ctl = W.AbortController ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : 0;
    fetch(API, { signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(t); return r.json(); })
      .then(function (cfg) {
        if (!cfg || !cfg.ready || !cfg.applicationId) throw new Error('not ready');
        return loadSDK().then(function (Sq) { return Sq.payments(cfg.applicationId, cfg.locationId); });
      })
      .then(function (p) { payments = p; chosen = cartZone(); zonesNow = ['saskatoon', 'canada']; return quote(chosen); })
      .then(function (q) {
        var opt = sheet(q, chosen);
        opt.countryCode = 'CA'; opt.currencyCode = 'CAD';
        opt.requestShippingContact = true;   // name, address, email and phone from the wallet
        opt.requestBillingContact = true;    // Google Pay only shares the email with this on
        opt.shippingOptions = options(['saskatoon', 'canada']);
        req = payments.paymentRequest(opt);
        req.addEventListener('shippingcontactchanged', onContact);
        req.addEventListener('shippingoptionchanged', onOption);
        status = 'ready';
        var apEl = b.querySelector('[data-xp-ap]'), gpEl = b.querySelector('[data-xp-gp]');
        Promise.resolve().then(function () { return payments.applePay(req); }).then(function (ap) {
          has.ap = ap; paint();
          apEl.addEventListener('click', function (e) { e.preventDefault(); payWith(ap, 'Apple Pay'); });
        }).catch(function () {});
        Promise.resolve().then(function () { return payments.googlePay(req); }).then(function (gp) {
          // Google's own white button, rounded like the Apple Pay key beside it (its slot's radius)
          // (the soft outline is the slot's own border, as in the design)
          var radius = (parseInt(getComputedStyle(gpEl).borderTopLeftRadius, 10) || 12) - 1;
          return gp.attach(gpEl, { buttonColor: 'white', buttonSizeMode: 'fill', buttonType: 'plain', buttonBorderType: 'no_border', buttonRadius: radius }).then(function () {
            has.gp = gp; paint();
            gpEl.addEventListener('click', function (e) { e.preventDefault(); payWith(gp, 'Google Pay'); });
          });
        }).catch(function () {});
      })
      .catch(function () { status = 'off'; paint(); });
  }

  D.addEventListener('gc:cart-shown', function () { if (status === 'idle') start(); else paint(); });
  D.addEventListener('gc:cart', function () {
    quotes = {};
    if (busy) return;
    // a new delivery picked in the cart: the sheet follows it
    chosen = cartZone(); zonesNow = ['saskatoon', 'canada'];
    hint('');
    if (status === 'idle' && C.isOpen && C.isOpen()) start(); else refresh();
  });
  W.addEventListener('pageshow', function (e) { if (e.persisted) { busy = false; screen.hide(); paint(); } });
})();
