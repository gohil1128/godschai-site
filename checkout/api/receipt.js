// God's Chai — the data behind our own receipt page, godschai.com/receipt/ (Vercel function).
//
//   GET  ?id=<Square payment id>             → what the receipt page shows
//   POST { id, rating, note }                → the buyer's "How was your chai?" answer, emailed to the shop
//
// Square's own receipt page can't be restyled, so the thank-you page and the order email link to ours
// instead. The payment id is Square's long random id (the same kind of unguessable token Square's own
// receipt links carry). Only what a receipt needs goes back: the items, the money, the card's last four
// digits. Never the buyer's email, phone or street address.

import crypto from 'node:crypto';
import { cors, jsonBody, square, LOCATION_ID } from '../lib/order.js';
import { receiptData } from '../lib/receipt.js';

const ID = /^[A-Za-z0-9_-]{20,64}$/;
const SHOP_EMAIL = 'sip@godschai.com';
const TEST_FROM = "God's Chai Website <onboarding@resend.dev>";

async function load(id, token) {
  const p = await square('/payments/' + id, token).catch(() => null);
  const payment = p && p.ok && p.data.payment;
  if (!payment || payment.location_id !== LOCATION_ID) return { status: 404 };
  if (payment.status !== 'COMPLETED' && payment.status !== 'APPROVED') return { status: 404 };
  const o = payment.order_id ? await square('/orders/' + payment.order_id, token).catch(() => null) : null;
  const order = o && o.ok && o.data.order;
  if (!order) return { status: 502 };
  return { payment, order };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const allowed = cors(req, res, 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end();
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!allowed) return res.status(403).json({ error: 'origin' });
  const env = process.env;
  const token = env.SQUARE_ACCESS_TOKEN;
  if (!token) return res.status(503).json({ error: 'not_configured' });

  if (req.method === 'GET') {
    const id = String((req.query && req.query.id) || '');
    if (!ID.test(id)) return res.status(400).json({ error: 'bad_id' });
    const got = await load(id, token);
    if (!got.payment) return res.status(got.status === 404 ? 404 : 502).json({ error: got.status === 404 ? 'not_found' : 'square' });
    return res.status(200).json({ ok: true, ...receiptData(got.order, got.payment) });
  }

  // "How was your chai?": goes to the shop's inbox, Reply-To the buyer, with the order number.
  const body = jsonBody(req) || {};
  const id = String(body.id || '');
  const rating = body.rating === 'good' ? 'Loved it' : body.rating === 'bad' ? 'Not quite' : '';
  const note = String(body.note == null ? '' : body.note).replace(/\r\n?/g, '\n').trim().slice(0, 1500);
  if (!ID.test(id) || !rating) return res.status(400).json({ error: 'bad_request' });
  if (!env.RESEND_API_KEY) return res.status(503).json({ error: 'not_configured' });
  const got = await load(id, token);
  if (!got.payment) return res.status(got.status === 404 ? 404 : 502).json({ error: 'not_found' });
  const r = receiptData(got.order, got.payment);
  const rec = ((got.order.fulfillments || [])[0] || {}).shipment_details;
  const buyer = (rec && rec.recipient && rec.recipient.email_address) || got.payment.buyer_email_address || '';
  const who = (rec && rec.recipient && rec.recipient.display_name) || '';
  const key = 'fb-' + crypto.createHash('sha256').update([id, rating, note].join('\n')).digest('hex').slice(0, 40);
  const mail = {
    from: env.EMAIL_FROM || TEST_FROM,
    to: (env.ORDER_ALERT_TO || SHOP_EMAIL).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    reply_to: buyer || undefined,
    subject: `Receipt feedback: ${rating} (order #${r.receipt})`,
    text: [`${rating} · order #${r.receipt}${who ? ' · ' + who : ''}`, '', note || '(no note)', '', '—', 'Sent from the "How was your chai?" box on the receipt page.' + (buyer ? ' Reply to this email to answer them.' : '')].join('\n'),
  };
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(mail),
  }).catch(() => null);
  if (sent && (sent.ok || sent.status === 409)) return res.status(200).json({ ok: true });
  console.error('feedback_email_failed', sent && sent.status);
  return res.status(502).json({ error: 'send_failed' });
}
