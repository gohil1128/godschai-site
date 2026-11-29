// God's Chai — checkout service (Vercel function).
//
// The website's cart sends { items: { o: 2, r: 7 }, postal: "S7K1A1" } and gets
// back a Square checkout URL for exactly that order. The buyer then pays on
// Square's own page; no card details ever come near this code.
//
// What someone pays is worked out in lib/order.js (Square's catalog prices,
// the PST, the pair price and the shipping rule); the browser only says how
// many of what, and where to.
//
// Needs one secret, set in Vercel → Project → Settings → Environment
// Variables: SQUARE_ACCESS_TOKEN (a Square production access token).

import { cors, jsonBody, readOrder, squareOrder, SHIPPING_NAME } from '../lib/order.js';

const SQUARE = 'https://connect.squareup.com/v2/online-checkout/payment-links';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const allowed = cors(req, res);
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end();

  // Health check: says whether the Square token is set, never what it is.
  if (req.method === 'GET') return res.status(200).json({ ok: true, configured: !!process.env.SQUARE_ACCESS_TOKEN });

  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!allowed) return res.status(403).json({ error: 'origin' });
  const token = process.env.SQUARE_ACCESS_TOKEN;
  if (!token) return res.status(503).json({ error: 'not_configured' });

  const o = readOrder(jsonBody(req));
  if (o.error) return res.status(400).json({ error: o.error });

  // A welcome code from the cart is applied to the order itself; an unknown one
  // is just left off (they can still type a code on Square's page).
  const order = squareOrder(o);
  const parts = o.parts.concat(o.pairs > 0 ? ['(pair price)'] : [], o.sale ? ['(Black Friday sale)'] : [], o.code ? ['(' + o.code.key + ')'] : []);
  const checkout_options = {
    ask_for_shipping_address: true,
    redirect_url: 'https://godschai.com/order-confirmed/',
    merchant_support_email: 'sip@godschai.com',
    allow_tipping: false,
    // Square's own code box, unless our code is already on the order.
    enable_coupon: !o.code && !o.sale,
    accepted_payment_methods: { apple_pay: true, google_pay: true },
  };
  if (o.fee) checkout_options.shipping_fee = { name: SHIPPING_NAME, charge: { amount: o.fee, currency: 'CAD' } };

  // Their postal code, already typed in our cart, is filled in on Square's page.
  const prefill = o.postal ? { buyer_address: { postal_code: o.postal.slice(0, 3) + ' ' + o.postal.slice(3), country: 'CA',
    ...(o.zoneKey === 'saskatoon' ? { locality: 'Saskatoon', administrative_district_level_1: 'SK' } : {}) } } : null;

  const create = (ord, pre) => fetch(SQUARE, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'Square-Version': '2024-10-17',
    },
    body: JSON.stringify({
      idempotency_key: crypto.randomUUID(),
      description: parts.join(' + ') + ', ' + o.zone.label + (o.shipFree ? ' (free shipping)' : ''),
      order: ord,
      checkout_options,
      ...(pre ? { pre_populated_data: pre } : {}),
      payment_note: o.note,
    }),
  }).catch(() => null);

  let r = await create(order, prefill);
  let data = r ? await r.json().catch(() => null) : null;
  // If Square ever turns the pre-filled address down, go without it: they
  // just type it on Square's page.
  if (prefill && r && r.status === 400) {
    console.error('square_prefill_retry', data && data.errors && data.errors[0] && data.errors[0].code);
    r = await create(order, null);
    data = r ? await r.json().catch(() => null) : null;
  }
  // A delivery note is carried on the order (metadata + a line note) as well as
  // the payment note. If Square ever turns those order fields down, try once
  // more without them: the note still travels in the payment note, and the
  // buyer is never stopped from paying over it.
  if (o.deliveryNote && r && r.status === 400) {
    const plain = { ...order, line_items: order.line_items.map(({ note, ...l }) => l) };
    delete plain.metadata;
    console.error('square_note_retry', data && data.errors && data.errors[0] && data.errors[0].code);
    r = await create(plain, null);
    data = r ? await r.json().catch(() => null) : null;
  }
  const url = data && data.payment_link && data.payment_link.url;
  if (!r || !r.ok || !url) {
    const code = data && data.errors && data.errors[0] && data.errors[0].code;
    console.error('square_error', r && r.status, code);
    return res.status(502).json({ error: 'square', code: code || null });
  }
  return res.status(200).json({ url });
}
