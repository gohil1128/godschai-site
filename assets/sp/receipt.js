/* God's Chai receipt page ("slow pour" design). Asks checkout/api/receipt.js for the payment in ?p= and
   fills in the ticket. A line appears only when the order has it. The "How was your chai?" answer is
   emailed to the shop by the same service. */
(function () {
  'use strict';
  var D = document, root = D.getElementById('rcRoot');
  if (!root) return;
  var api = root.getAttribute('data-api'), mail = root.getAttribute('data-email'), IMG = root.getAttribute('data-img');
  var ticket = D.getElementById('rcTicket'), h1 = D.getElementById('page-h1'), sub = D.getElementById('rcSub');
  var id = (location.search.match(/[?&]p=([^&]+)/) || [])[1] || '';
  try { id = decodeURIComponent(id); } catch (e) { id = ''; }
  var VALID = /^[A-Za-z0-9_-]{20,64}$/;

  function el(tag, cls, text) {
    var n = D.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(html) { var s = D.createElement('span'); s.innerHTML = html; return s.firstChild; }
  function money(c) { return (c < 0 ? '−' : '') + '$' + (Math.abs(c) / 100).toFixed(2); }
  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return { date: '', time: '' };
    var f = function (o) { o.timeZone = 'America/Regina'; return d.toLocaleString('en-US', o); };
    return { date: f({ year: 'numeric', month: 'short', day: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit', hour12: true }) };
  }
  function brand(b) {
    var s = String(b || 'card').toUpperCase();
    if (s === 'VISA') return 'Visa';
    if (s === 'MASTERCARD') return 'Mastercard';
    if (s === 'AMERICAN_EXPRESS') return 'American Express';
    return s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function hr() { return el('hr'); }
  function row(parent, label, value, cls) {
    var r = el('div', cls || '');
    r.appendChild(el('span', '', label)); r.appendChild(el('b', '', value));
    parent.appendChild(r);
  }
  function zoneText(z) {
    var t = D.querySelector('#rcZones').content.querySelector('[data-zone="' + z + '"]');
    return t ? (t.getAttribute('data-how') + ' ' + t.getAttribute('data-when')).trim() : '';
  }

  function fail(title, why) {
    ticket.textContent = '';
    ticket.className = 'tk tk-err';
    ticket.appendChild(el('h2', '', title));
    var p = el('p', '', why + ' Email ');
    var a = el('a', '', mail); a.href = 'mailto:' + mail;
    p.appendChild(a); p.appendChild(D.createTextNode(' and we’ll send it.'));
    ticket.appendChild(p);
  }

  function draw(r) {
    var t = when(r.placedAt);
    ticket.textContent = '';
    ticket.className = 'tk';

    // total, order number, date and time, the ringed tick
    var hd = el('div', 'tk-hd'), lf = el('div', 'lf');
    var big = el('b', 'tk-big', money(r.total)); big.setAttribute('aria-label', 'Total paid ' + money(r.total));
    var meta = el('p', 'tk-meta');
    meta.appendChild(el('b', '', 'Order #' + r.receipt));
    if (t.date) meta.appendChild(el('span', '', t.date));
    if (t.time) meta.appendChild(el('span', '', t.time));
    lf.appendChild(big); lf.appendChild(meta); hd.appendChild(lf);
    var ok = el('span', 'ok');
    var i = el('i'); i.setAttribute('aria-hidden', 'true');
    i.appendChild(svg('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'));
    ok.appendChild(i); ok.appendChild(D.createTextNode('Paid'));
    hd.appendChild(ok);
    ticket.appendChild(hd);
    ticket.appendChild(hr());

    // delivery
    var fig = el('figure', 'dl4');
    var sask = r.zone === 'saskatoon';
    if (sask) {
      var v = el('video'); v.id = 'dlv'; v.muted = true; v.loop = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.preload = 'auto';
      v.setAttribute('muted', ''); v.poster = IMG + 'deliver-wide.jpg';
      var src = el('source'); src.src = IMG + 'deliver-wide.mp4'; src.type = 'video/mp4'; v.appendChild(src);
      fig.appendChild(v);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { v.removeAttribute('autoplay'); v.autoplay = false; }
    }
    var cap = el('figcaption'), dh = el('span', 'dl4-hd');
    dh.appendChild(el('b', '', sask ? 'Saskatoon delivery' : 'Canada Post, tracked'));
    dh.appendChild(el('span', 'free', r.shipping ? money(r.shipping) : 'Free'));
    cap.appendChild(dh);
    cap.appendChild(el('span', 'dl4-tx', sask ? 'Your chai rides across Saskatoon, right to your door. We usually deliver within 3 days.' : zoneText('canada')));
    fig.appendChild(cap);
    ticket.appendChild(fig);

    // items: photo, name × qty, regular price struck through, discount chips
    (r.items || []).forEach(function (it) {
      ticket.appendChild(hr());
      var box = el('div', 'it');
      var im = el('img'); im.src = IMG + 'thumb-' + (it.blend === 'rose' ? 'rose' : 'masala') + '.jpg'; im.alt = it.name + ' pouch'; im.width = 64; im.height = 64;
      box.appendChild(im);
      var h3 = el('h3', '', it.name + ' '); h3.appendChild(el('span', '', '× ' + it.qty));
      box.appendChild(h3);
      box.appendChild(el('span', 'amt', money(it.total)));
      if (it.regular !== it.total) {
        var reg = el('p', 'reg', 'Regular price '); reg.appendChild(el('s', '', money(it.regular)));
        box.appendChild(reg);
      }
      (it.discounts || []).forEach(function (d) {
        var chip = el('span', 'disc');
        chip.appendChild(svg('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12 12 20 3 11V3h8z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor"/></svg>'));
        chip.appendChild(D.createTextNode((d.code ? 'Chai Club · ' : '') + d.name + ' (−\u2060' + money(d.amount) + ')'));
        box.appendChild(chip);
      });
      ticket.appendChild(box);
    });
    ticket.appendChild(hr());

    // totals
    var sum = el('div', 'sum');
    row(sum, 'Purchase subtotal', money(r.subtotal));
    row(sum, 'Delivery', money(r.shipping));
    if (r.tax) row(sum, r.taxName + (r.taxPct ? ' (' + r.taxPct + '%)' : ''), money(r.tax));
    var tot = el('div', 'big'); tot.appendChild(el('span', '', 'Total')); tot.appendChild(el('span', '', money(r.total)));
    sum.appendChild(tot);
    if (r.refunded) { var rf = el('div', 'dis'); rf.appendChild(el('span', '', 'Refunded')); rf.appendChild(el('b', '', money(-r.refunded))); sum.appendChild(rf); }
    ticket.appendChild(sum);
    if (r.savedByCode || r.saved) {
      var sv = el('p', 'saved', r.savedByCode ? 'Chai Club saved you ' : 'You saved ');
      sv.appendChild(el('em', '', money(r.savedByCode || r.saved) + '.'));
      ticket.appendChild(sv);
    }

    // card used
    var pw = r.paidWith;
    if (pw) {
      ticket.appendChild(hr());
      var pay = el('div', 'tk-row pay');
      var badge = el('span', 'visa', String(pw.brand).toUpperCase() === 'VISA' ? 'VISA' : brand(pw.brand).toUpperCase());
      badge.setAttribute('aria-hidden', 'true');
      if (String(pw.brand).toUpperCase() !== 'VISA') badge.classList.add('other');
      pay.appendChild(badge);
      var p = el('p', '', pw.last4 ? brand(pw.brand) + ' ending ' + pw.last4 : brand(pw.brand));
      var parts = [pw.how, t.date && t.time ? t.date + ', ' + t.time : '', pw.auth ? 'Auth code ' + pw.auth : ''].filter(Boolean);
      if (parts.length) p.appendChild(el('small', '', parts.join(' · ')));
      pay.appendChild(p);
      ticket.appendChild(pay);
    }
    var ft = el('div', 'tk-ft'); ft.appendChild(el('b', '', 'God’s Chai')); ft.appendChild(D.createTextNode('Not your average chai'));
    ticket.appendChild(ft);

    D.getElementById('rcFb').hidden = false;
    D.getElementById('rcNext').hidden = false;
    D.title = 'Receipt #' + r.receipt + ' | God’s Chai';
    if (location.hash === '#fbH') { var f = D.getElementById('fbH'); if (f) f.scrollIntoView(); }
  }

  // "How was your chai?"
  (function () {
    var bs = D.querySelectorAll('.faces [data-f]'), more = D.getElementById('fbMore'), q = D.getElementById('fbQ');
    var done = D.getElementById('fbDone'), err = D.getElementById('fbErr'), txt = D.getElementById('fbTxt'), send = D.getElementById('fbSend');
    var chosen = '';
    bs.forEach(function (b) {
      b.addEventListener('click', function () {
        chosen = b.getAttribute('data-f');
        bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        q.textContent = chosen === 'good' ? 'What did you love? (optional)' : 'Sorry about that. What went wrong?';
        more.hidden = false; done.hidden = true; err.hidden = true;
        txt.focus({ preventScroll: true });
      });
    });
    more.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!chosen || !api || !VALID.test(id) || !window.fetch) { more.hidden = true; err.hidden = false; return; }
      send.disabled = true;
      fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, rating: chosen, note: txt.value }) })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function () { more.hidden = true; done.hidden = false; err.hidden = true; }, function () { more.hidden = true; err.hidden = false; })
        .then(function () { send.disabled = false; });
    });
  })();

  if (!api || !VALID.test(id)) return fail('We can’t find that receipt.', 'The link looks incomplete.');
  if (!window.fetch) return fail('We can’t show it here.', 'This browser can’t load it.');
  fetch(api + '?id=' + encodeURIComponent(id), { headers: { Accept: 'application/json' } })
    .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, status: res.status, j: j }; }); })
    .then(function (x) {
      if (x.ok && x.j && x.j.ok) return draw(x.j);
      if (x.status === 404 || x.status === 400) return fail('We can’t find that receipt.', 'It may be from a different order.');
      fail('Receipt unavailable.', 'We couldn’t load it just now.');
    })
    .catch(function () { fail('Receipt unavailable.', 'We couldn’t load it just now.'); });
})();
