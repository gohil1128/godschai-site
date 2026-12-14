// God's Chai — the data behind our own receipt page, godschai.com/receipt/
// (Vercel function).
//
//   GET ?id=<Square payment id>  → what the receipt page shows
//
// Square's own receipt page can't be restyled, so the thank-you page and the
// order email link to ours instead. The payment id is Square's long random id
// (the same kind of unguessable token Square's own receipt links carry), and
// only what a receipt needs goes back: the items, the money and the card's last
// four digits. Never the buyer's email, phone or street address.

import { cors, square, LOCATION_ID } from '../lib/order.js';
import { orderSummary } from '../lib/email.js';

const ID = /^[A-Za-z0-9_-]{20,64}$/;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const allowed = cors(req, res, 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  if (!allowed) return res.status(403).json({ error: 'origin' });
  const token = process.env.SQUARE_ACCESS_TOKEN;
  if (!token) return res.status(503).json({ error: 'not_configured' });

  const id = String((req.query && req.query.id) || '');
  if (!ID.test(id)) return res.status(400).json({ error: 'bad_id' });

  const p = await square('/payments/' + id, token).catch(() => null);
  const payment = p && p.ok && p.data.payment;
  if (!payment || payment.location_id !== LOCATION_ID) return res.status(404).json({ error: 'not_found' });
  if (payment.status !== 'COMPLETED' && payment.status !== 'APPROVED') return res.status(404).json({ error: 'not_found' });

  const o = payment.order_id ? await square('/orders/' + payment.order_id, token).catch(() => null) : null;
  const order = o && o.ok && o.data.order;
  if (!order) return res.status(502).json({ error: 'square' });

  const s = orderSummary(order, payment);
  const card = (payment.card_details && payment.card_details.card) || null;
  const wallet = (payment.wallet_details && payment.wallet_details.brand) || '';
  return res.status(200).json({
    ok: true,
    receipt: s.receipt,
    placedAt: s.placedAt,
    zone: s.zone,
    firstName: s.firstName,
    items: s.items,
    subtotal: s.subtotal,
    discounts: s.discounts,
    tax: s.tax,
    taxName: s.taxName,
    shipping: s.shipping,
    total: s.total,
    refunded: (payment.refunded_money || {}).amount || 0,
    deliveryNote: s.deliveryNote,
    // "Visa ending 6851", or the wallet's name for Cash App and the like.
    paidWith: card ? { brand: card.card_brand || 'Card', last4: card.last_4 || '' } : wallet ? { brand: wallet, last4: '' } : null,
  });
}
