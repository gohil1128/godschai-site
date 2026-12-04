// God's Chai — what an order is, for both ways of paying:
//   api/checkout.js  makes a Square checkout page for the order
//   api/pay.js       takes the payment on our own page (godschai.com/checkout/)
//
// Everything that decides what someone pays lives here, not in the browser:
// the Square item IDs (so Square's own catalog price is charged), the PST, the
// pair price and the shipping rule. The browser only says how many of what,
// and where to. Change these together with _data/shop.yml.

export const LOCATION_ID = 'LGQPHWFXHFPD7';
export const SQUARE_API = 'https://connect.squareup.com/v2';
export const SQUARE_VERSION = '2024-10-17';

// Blend letter (as on the website) → Square item variation
export const ITEMS = {
  o: { id: 'LT5NXWGSCUK4L3U6UDQNR4A4', name: 'Original Masala' },
  r: { id: 'ERNSJN2KJTUS2XYR7JGDPKX3', name: 'Rose & Cardamom' },
};
export const PST_TAX_ID = 'WBQJUT2CSG7LAGAFLXDS3AOO'; // Square's 6% PST
export const ZONES = {
  saskatoon: { tax: true, fee: 0, note: 'Saskatoon delivery (free)', label: 'Saskatoon delivery' },
  canada: { tax: false, fee: 999, freeFrom: 5, note: 'Canada Post shipping', label: 'shipped in Canada' },
};
export const SHIPPING_NAME = 'Canada Post Expedited (tracked)';
// The buyer's postal code decides the zone: these are Canada Post's areas for
// the city of Saskatoon (free delivery); any other Canadian code is "canada".
// Matches saskatoon_fsa in _data/shop.yml.
export const SASKATOON_FSA = ['S7H', 'S7J', 'S7K', 'S7L', 'S7M', 'S7N', 'S7P', 'S7R', 'S7S', 'S7T', 'S7V', 'S7W'];
export function cleanPostal(v) {
  const p = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return /^[ABCEGHJ-NPRSTVXY]\d[A-Z]\d[A-Z]\d$/.test(p) ? p : '';
}
export const postalZone = (p) => (SASKATOON_FSA.includes(p.slice(0, 3)) ? 'saskatoon' : 'canada');
// "Try both": each Original + Rose pair costs $32.99 instead of $35.98.
// Matches pair_price in _data/shop.yml. Comes off before PST.
export const PAIR_SAVING = 299;
// Discount codes. Each must also exist in Square (Customers → Marketing →
// Coupons), which checks it on Square's own checkout page, and match
// welcome_code in _data/shop.yml.
export const CODES = {
  CHAI10: { percent: '10', name: 'CHAI10 · 10% off' },
};
// The Black Friday sale: no code, it applies to every order while it runs.
// `until` is the last moment (Saskatoon time, UTC-6); after it, orders are
// priced as usual. It replaces the pair price, and any discount code is
// ignored. Matches `promo` in _data/shop.yml.
// No sale running. For one, e.g.:
// export const SALE = { percent: '25', name: 'Black Friday · 25% off', until: Date.parse('2026-11-30T23:59:59-06:00') };
// and the matching promo block in _data/shop.yml.
export const SALE = null;
const saleOn = () => !!SALE && Date.now() <= SALE.until;
export const MAX_EACH = 99;
// The buyer's delivery note from the cart (buzzer code, "leave it at the
// door"…): one line of plain text, at most this many characters.
export const NOTE_MAX = 200;

export function cleanNote(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
}
export const ORIGINS = ['https://godschai.com', 'https://www.godschai.com'];

export function cors(req, res, methods) {
  const origin = req.headers.origin || '';
  const ok = ORIGINS.includes(origin);
  if (ok) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', methods || 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  return ok;
}

export function jsonBody(req) {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  return body && typeof body === 'object' ? body : null;
}

// { items: { o: 2, r: 1 }, zone: 'canada' } → the order, or { error } for a 400.
export function readOrder(body) {
  // A full postal code decides the zone; without one (an older page), the
  // zone the cart sent.
  const postal = body ? cleanPostal(body.postal) : '';
  const zoneKey = postal ? postalZone(postal) : body && body.zone;
  const zone = ZONES[zoneKey];
  if (!zone || !body.items || typeof body.items !== 'object') return { error: 'bad_request' };
  const lines = [], parts = [];
  let count = 0;
  for (const key of Object.keys(ITEMS)) {
    const q = body.items[key];
    if (q === undefined || q === 0) continue;
    if (!Number.isInteger(q) || q < 0 || q > MAX_EACH) return { error: 'bad_quantity' };
    lines.push({ catalog_object_id: ITEMS[key].id, quantity: String(q) });
    parts.push(q + ' ' + ITEMS[key].name);
    count += q;
  }
  for (const key of Object.keys(body.items)) if (!ITEMS[key]) return { error: 'bad_item' };
  if (!count) return { error: 'empty' };
  // The sale replaces the pair price rather than adding to it.
  const pairs = saleOn() ? 0 : Math.min(body.items.o || 0, body.items.r || 0);
  const shipFree = !!(zone.freeFrom && count >= zone.freeFrom);
  // A code that isn't ours is reported, not silently ignored: the caller
  // decides (our page says so; Square's page just goes without it).
  const codeKey = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 20) : '';
  const sale = saleOn() ? SALE : null;
  // While the sale runs no code can be added on top of it.
  const code = !sale && codeKey && CODES[codeKey] ? { key: codeKey, ...CODES[codeKey] } : null;
  const deliveryNote = cleanNote(body.note);
  return {
    badCode: !!codeKey && !code && !sale, code, sale,
    zoneKey, zone, postal, lines, parts, count, pairs, shipFree,
    fee: zone.fee && !shipFree ? zone.fee : 0,
    deliveryNote,
    // The payment's note in Square. It starts with the zone (the order emails
    // read it from there), then the buyer's delivery note if they left one.
    note: zone.note + (shipFree ? ' (free, ' + zone.freeFrom + '+ pouches)' : '') + (deliveryNote ? ' · Delivery note: ' + deliveryNote : ''),
  };
}

// The Square order for it: the pouches, the pair price and the PST. Shipping
// is added by the caller (a checkout option on Square's page, a service charge
// on ours).
export function squareOrder(o) {
  const order = { location_id: LOCATION_ID, line_items: o.lines.map((l) => ({ ...l })) };
  const discounts = [];
  if (o.pairs > 0) {
    discounts.push({ uid: 'pair', name: 'Try both: pair price', amount_money: { amount: o.pairs * PAIR_SAVING, currency: 'CAD' }, scope: 'ORDER' });
  }
  if (o.sale) discounts.push({ uid: 'sale', name: o.sale.name, percentage: o.sale.percent, scope: 'ORDER' });
  if (o.code) discounts.push({ uid: 'code', name: o.code.name, percentage: o.code.percent, scope: 'ORDER' });
  if (discounts.length) order.discounts = discounts;
  if (o.zone.tax) order.taxes = [{ uid: 'pst', catalog_object_id: PST_TAX_ID, scope: 'ORDER' }];
  // The delivery note rides on the order too: in its metadata (read by the
  // order emails) and on the first line, so it shows in Square Dashboard → Orders.
  if (o.deliveryNote) {
    order.metadata = { delivery_note: o.deliveryNote };
    order.line_items[0].note = 'Delivery note: ' + o.deliveryNote;
  }
  return order;
}

export async function square(path, token, body) {
  const r = await fetch(SQUARE_API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Square-Version': SQUARE_VERSION },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}
