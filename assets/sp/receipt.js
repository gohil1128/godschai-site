/* God's Chai receipt page: asks checkout/api/receipt.js for the payment in ?p= and draws it. */
(function () {
  'use strict';
  var D = document, slip = D.getElementById('rcSlip');
  if (!slip) return;
  var k = D.getElementById('rcK'), h = D.getElementById('page-h1'), body = D.getElementById('rcBody');
  var api = slip.getAttribute('data-api'), mail = slip.getAttribute('data-email');
  var id = (location.search.match(/[?&]p=([^&]+)/) || [])[1] || '';
  try { id = decodeURIComponent(id); } catch (e) { id = ''; }

  function el(tag, cls, text) {
    var n = D.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function money(c) { return (c < 0 ? '−' : '') + '$' + (Math.abs(c) / 100).toFixed(2); }
  function heading(plain, em) { h.textContent = plain + ' '; h.appendChild(el('em', '', em)); }
  function fail(plain, em, why) {
    k.textContent = 'Receipt';
    heading(plain, em);
    body.textContent = '';
    var p = el('p', 'rc-note', why + ' Email ');
    var a = el('a', '', mail); a.href = 'mailto:' + mail;
    p.appendChild(a); p.appendChild(D.createTextNode(' and we’ll send it.'));
    body.appendChild(p);
    D.getElementById('rcHelp').hidden = false;
  }
  function row(dl, label, value, cls) {
    var r = el('div', cls || '');
    r.appendChild(el('dt', '', label));
    r.appendChild(el('dd', '', value));
    dl.appendChild(r);
  }
  // VISA → Visa, AMERICAN_EXPRESS → American Express
  function brand(b) {
    return String(b || 'card').toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function when(iso) {
    try {
      return new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Regina', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function draw(r) {
    k.textContent = 'Receipt · #' + r.receipt;
    if (r.firstName) heading('Thank you, ' + r.firstName + '.', 'Paid in full.'); else heading('Thank you.', 'Paid in full.');
    body.textContent = '';

    var meta = el('p', 'rc-meta');
    meta.textContent = [when(r.placedAt), r.zone === 'saskatoon' ? 'Saskatoon delivery' : 'Shipped in Canada'].filter(Boolean).join(' · ');
    body.appendChild(meta);

    var items = el('ul', 'rc-items');
    (r.items || []).forEach(function (i) {
      var li = el('li');
      li.appendChild(el('span', 'q', i.qty + ' ×'));
      li.appendChild(el('span', 'n', i.name));
      li.appendChild(el('span', 'p', money(i.total)));
      items.appendChild(li);
    });
    body.appendChild(items);

    var dl = el('dl', 'rc-tot');
    row(dl, 'Subtotal', money(r.subtotal));
    (r.discounts || []).forEach(function (d) { row(dl, d.name, money(-d.amount), 'dis'); });
    row(dl, 'Delivery', r.shipping ? money(r.shipping) : 'Free');
    if (r.tax) row(dl, r.taxName || 'Tax', money(r.tax));
    row(dl, 'Total', money(r.total), 'all');
    if (r.refunded) row(dl, 'Refunded', money(-r.refunded), 'dis');
    body.appendChild(dl);

    if (r.deliveryNote) {
      var n = el('p', 'rc-dn'); n.appendChild(el('b', '', 'Your delivery note: ')); n.appendChild(D.createTextNode(r.deliveryNote));
      body.appendChild(n);
    }
    var foot = el('div', 'rc-foot');
    foot.appendChild(el('p', 'rc-paid', r.paidWith ? 'Paid with ' + brand(r.paidWith.brand) + (r.paidWith.last4 ? ' ending ' + r.paidWith.last4 : '') + '.' : 'Paid.'));
    foot.appendChild(el('span', 'rc-stamp', r.refunded >= r.total ? 'Refunded' : 'Paid'));
    body.appendChild(foot);

    var z = D.querySelector('#rcNext [data-zone="' + r.zone + '"]');
    if (z) { z.hidden = false; D.getElementById('rcNext').hidden = false; }
    D.getElementById('rcAct').hidden = false;
    D.getElementById('rcHelp').hidden = false;
    D.title = 'Receipt #' + r.receipt + ' | God’s Chai';
  }

  if (!api || !/^[A-Za-z0-9_-]{20,64}$/.test(id)) return fail('We can’t find', 'that receipt.', 'The link looks incomplete.');
  if (!window.fetch) return fail('We can’t show', 'it here.', 'This browser can’t load it.');
  fetch(api + '?id=' + encodeURIComponent(id), { headers: { Accept: 'application/json' } })
    .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, status: res.status, j: j }; }); })
    .then(function (x) {
      if (x.ok && x.j && x.j.ok) return draw(x.j);
      if (x.status === 404 || x.status === 400) return fail('We can’t find', 'that receipt.', 'It may be from a different order.');
      fail('Receipt', 'unavailable.', 'We couldn’t load it just now.');
    })
    .catch(function () { fail('Receipt', 'unavailable.', 'We couldn’t load it just now.'); });

  var pr = D.getElementById('rcPrint');
  if (pr) pr.addEventListener('click', function () { window.print(); });
})();
