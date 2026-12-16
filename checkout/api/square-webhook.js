// God's Chai — order emails (Vercel function).
//
// Square calls this the moment a website payment goes through. We email
// ourselves a new-order alert straight away and, once godschai.com is verified
// with Resend, the customer our branded order confirmation (lib/email.js).
//
// It also hears about refunds (refund.created / refund.updated). Once a refund
// on a website order has gone through, we email ourselves a refund alert and,
// with EMAIL_FROM set, tell the customer it's on its way (lib/refund-email.js).
// A refund that fails gets us an alert only.
//
// Set in Vercel → Settings → Environment Variables:
//   SQUARE_ACCESS_TOKEN            reads the order from Square
//   SQUARE_WEBHOOK_SIGNATURE_KEY   proves a request really came from Square
//   RESEND_API_KEY                 sends the emails (resend.com)
//   ORDER_ALERT_TO                 optional; where alerts go (comma-separated),
//                                  default sip@godschai.com
//   EMAIL_FROM                     optional; set it once godschai.com is verified
//                                  in Resend, e.g. "God's Chai <orders@godschai.com>".
//                                  Until then alerts come from onboarding@resend.dev
//                                  and customers get Square's receipt only.
//   SQUARE_WEBHOOK_URL             optional; this function's address exactly as
//                                  given to Square (otherwise read off the request)
//
// GET on this address says which of those are set (never their values).

import crypto from 'node:crypto';
import { orderSummary, customerEmail, ownerEmail } from '../lib/email.js';
import { refundSummary, refundOwnerEmail, refundCustomerEmail } from '../lib/refund-email.js';

const SQ = 'https://connect.squareup.com/v2';
const SQ_VERSION = '2024-10-17';
const SHOP_EMAIL = 'sip@godschai.com';
const TEST_FROM = "God's Chai Orders <onboarding@resend.dev>"; // works before the domain is verified
// Resend remembers an Idempotency-Key for 24 hours, so we only act on payments
// younger than that: a late retry or replay can't send the same order twice.
const MAX_AGE_MS = 23 * 60 * 60 * 1000;

function rawBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { data += c; });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

// Square signs notification URL + body with the subscription's key (HMAC-SHA256, base64).
export function validSignature(body, signature, key, url) {
  if (!signature || !key || !url) return false;
  const expected = crypto.createHmac('sha256', key).update(url + body).digest('base64');
  const a = Buffer.from(expected), b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// A new website sale: paid, through the online checkout (not the pop-up's card
// reader), not refunded, and recent. Square sends payment.created and then
// payment.updated several times for one sale (and again on a refund);
// whichever arrives first sends the emails and the rest are no-ops.
export function isNewOrder(event, now = Date.now()) {
  const p = event && event.data && event.data.object && event.data.object.payment;
  return !!p && (event.type === 'payment.created' || event.type === 'payment.updated') &&
    p.status === 'COMPLETED' && !!p.order_id &&
    (p.application_details || {}).square_product === 'ECOMMERCE_API' &&
    !(p.refund_ids || []).length && !(p.refunded_money || {}).amount &&
    !(now - Date.parse(p.created_at) > MAX_AGE_MS);
}

// A refund worth telling people about: it has settled (gone through, or failed)
// and is recent. Square sends refund.created (usually PENDING) and then
// refund.updated as it settles, so each refund is announced once. Whether it
// was a website order is only known from its payment (see refundEmails).
export function refundToAnnounce(event, now = Date.now()) {
  const r = event && event.data && event.data.object && event.data.object.refund;
  if (!r || (event.type !== 'refund.created' && event.type !== 'refund.updated')) return null;
  if (!['COMPLETED', 'FAILED', 'REJECTED'].includes(r.status)) return null;
  if (!r.id || !r.payment_id || !(r.amount_money || {}).amount) return null;
  if (now - Date.parse(r.updated_at || r.created_at) > MAX_AGE_MS) return null;
  return r;
}

export function alertList(env) {
  return (env.ORDER_ALERT_TO || SHOP_EMAIL).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

async function send(mail, idempotencyKey) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(mail),
  });
  // 409: this key was already used, i.e. the email has already gone out.
  if (!r.ok && r.status !== 409) throw new Error('resend ' + r.status);
}

// Mailchimp: every online buyer joins the email list, tagged "customer", with
// the date of their latest order in LASTORDER. Canada's anti-spam law lets you
// email a customer for two years after their last purchase, so that date is
// what to go by (SEO.md, "Your email list"). Ticking "send me new blends and
// deals" on our own payment page adds the "opted-in" tag, which doesn't expire.
// Someone who unsubscribed stays unsubscribed: an existing contact keeps their
// status. Off until MAILCHIMP_API_KEY is set; a hiccup here never holds up
// the order emails.
const LIST_ID = '963c7fe1aa'; // the audience the site's signup forms use (_config.yml)
export async function addToList(o, order, env, now = new Date()) {
  const key = env.MAILCHIMP_API_KEY;
  if (!key || !o.email) return false;
  const dc = key.split('-').pop();
  const member = 'https://' + dc + '.api.mailchimp.com/3.0/lists/' + (env.MAILCHIMP_LIST_ID || LIST_ID) +
    '/members/' + crypto.createHash('md5').update(o.email.toLowerCase()).digest('hex');
  const headers = { Authorization: 'Basic ' + Buffer.from('godschai:' + key).toString('base64'), 'Content-Type': 'application/json' };
  const fields = { LASTORDER: now.toISOString().slice(0, 10) };
  if (o.firstName) fields.FNAME = o.firstName;
  if (o.lastName) fields.LNAME = o.lastName;
  const put = (f) => fetch(member, { method: 'PUT', headers, body: JSON.stringify({ email_address: o.email, status_if_new: 'subscribed', merge_fields: f }) });
  let r = await put(fields);
  if (r.status === 400) {
    // Most likely the audience has no "Last order" field yet: keep the contact anyway.
    delete fields.LASTORDER;
    r = await put(fields);
  }
  if (!r.ok) throw new Error('mailchimp ' + r.status);
  const tags = [{ name: 'customer', status: 'active' }];
  if (((order && order.metadata) || {}).marketing === 'yes') tags.push({ name: 'opted-in', status: 'active' });
  const t = await fetch(member + '/tags', { method: 'POST', headers, body: JSON.stringify({ tags }) });
  if (!t.ok) throw new Error('mailchimp tags ' + t.status);
  return true;
}

// GET /v2/orders/{id} or /v2/payments/{id}; null if Square won't hand it over.
async function load(kind, id, token) {
  try {
    const r = await fetch(SQ + '/' + kind + 's/' + encodeURIComponent(id), {
      headers: { Authorization: 'Bearer ' + token, 'Square-Version': SQ_VERSION },
    });
    const data = await r.json();
    if (r.ok && data[kind]) return data[kind];
    console.error(kind + '_load_failed', id, r.status);
  } catch (e) {
    console.error(kind + '_load_failed', id, e.message);
  }
  return null;
}
const loadOrder = (id, token) => load('order', id, token);
const loadPayment = (id, token) => load('payment', id, token);

async function refundEmails(refund, env, res) {
  const payment = await loadPayment(refund.payment_id, env.SQUARE_ACCESS_TOKEN);
  if (!payment) return res.status(500).json({ error: 'retry' });
  // Website orders only: the pop-up's card reader refunds aren't ours to email about.
  if ((payment.application_details || {}).square_product !== 'ECOMMERCE_API') return res.status(200).json({ skipped: true });
  const order = payment.order_id ? await loadOrder(payment.order_id, env.SQUARE_ACCESS_TOKEN) : null;
  const x = refundSummary(refund, payment, order);
  const done = refund.status === 'COMPLETED';
  const customerDue = done && !!(env.EMAIL_FROM && x.email);
  const failed = [];
  const attempt = (mail, key) => send(mail, key).catch((e) => { failed.push(key + ' ' + e.message); });
  const tag = 'refund-' + refund.status.toLowerCase() + '-';

  const alert = refundOwnerEmail(x, { customerTold: customerDue });
  for (const to of alertList(env)) {
    await attempt({ from: env.EMAIL_FROM || TEST_FROM, to: [to], reply_to: x.email || undefined, subject: alert.subject, text: alert.text }, tag + 'owner-' + refund.id + '-' + to);
  }
  if (customerDue) {
    const c = refundCustomerEmail(x);
    await attempt({ from: env.EMAIL_FROM, to: [x.email], reply_to: SHOP_EMAIL, subject: c.subject, html: c.html, text: c.text }, tag + 'customer-' + refund.id);
  }
  // Without the order we may have missed the customer's address: let Square retry.
  if (failed.length || (done && env.EMAIL_FROM && !order && !x.email)) {
    console.error('refund_email_retry', refund.id, failed.join('; ') || 'order not loaded');
    return res.status(500).json({ error: 'retry' });
  }
  return res.status(200).json({ sent: true, refund: refund.status });
}

export default async function handler(req, res) {
  const env = process.env;
  if (req.method === 'GET') {
    const ready = {
      squareToken: !!env.SQUARE_ACCESS_TOKEN,
      signatureKey: !!env.SQUARE_WEBHOOK_SIGNATURE_KEY,
      resendKey: !!env.RESEND_API_KEY,
    };
    return res.status(200).json({ ok: true, ready: Object.values(ready).every(Boolean), ...ready, customerEmails: !!env.EMAIL_FROM, mailchimp: !!env.MAILCHIMP_API_KEY });
  }
  if (req.method !== 'POST') return res.status(405).end();

  const body = await rawBody(req);
  const url = env.SQUARE_WEBHOOK_URL || 'https://' + (req.headers['x-forwarded-host'] || req.headers.host) + req.url;
  if (!validSignature(body, req.headers['x-square-hmacsha256-signature'], env.SQUARE_WEBHOOK_SIGNATURE_KEY, url)) {
    return res.status(401).json({ error: 'signature' });
  }

  let event;
  try { event = JSON.parse(body); } catch (e) { return res.status(400).end(); }
  const refund = refundToAnnounce(event);
  if (refund) return refundEmails(refund, env, res);
  if (!isNewOrder(event)) return res.status(200).json({ skipped: true });
  const payment = event.data.object.payment;

  // If Square won't hand over the order, the alert still goes out with what
  // the payment carries (total, customer, receipt link).
  const order = await loadOrder(payment.order_id, env.SQUARE_ACCESS_TOKEN);
  const o = orderSummary(order, payment);
  const failed = [];
  const attempt = (mail, key) => send(mail, key).catch((e) => { failed.push(key + ' ' + e.message); });

  // Us first, one email per address so one bad address can't hold up the rest.
  const alert = ownerEmail(o);
  for (const to of alertList(env)) {
    await attempt({ from: env.EMAIL_FROM || TEST_FROM, to: [to], reply_to: o.email || undefined, subject: alert.subject, text: alert.text }, 'owner-' + payment.id + '-' + to);
  }
  // Then the customer, once our own domain can send (EMAIL_FROM is set).
  const customerDue = !!(env.EMAIL_FROM && o.email);
  if (customerDue && order) {
    const c = customerEmail(o);
    await attempt({ from: env.EMAIL_FROM, to: [o.email], reply_to: SHOP_EMAIL, subject: c.subject, html: c.html, text: c.text }, 'customer-' + payment.id);
  }
  // And onto the email list.
  await addToList(o, order, env).catch((e) => console.error('mailchimp_failed', payment.id, e.message));

  if (failed.length || (customerDue && !order)) {
    // Square retries; anything already sent is skipped thanks to the keys.
    console.error('order_email_retry', payment.id, failed.join('; ') || 'order not loaded');
    return res.status(500).json({ error: 'retry' });
  }
  return res.status(200).json({ sent: true });
}
