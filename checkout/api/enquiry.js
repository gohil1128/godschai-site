// God's Chai — catering and bulk order enquiries (Vercel function).
//
// The catering form (/catering/) and the bulk order form (/bulk-orders/) post
// { kind, subject, text, name, email } here. We email it to the shop
// (ORDER_ALERT_TO, default sip@godschai.com) through Resend, with Reply-To set
// to the customer, so answering the email answers them. Before this, both
// forms opened the visitor's own email app, which does nothing on many phones
// and work computers, so enquiries could be lost.
//
// Uses the same settings as the order emails (README): RESEND_API_KEY, and
// EMAIL_FROM once godschai.com is verified with Resend (until then it sends
// from Resend's test address, which can only reach the address Resend was
// signed up with). GET says whether it's ready. If this ever fails, the forms
// fall back to opening an email, exactly as before.

import crypto from 'node:crypto';
import { cors, jsonBody } from '../lib/order.js';

const SHOP_EMAIL = 'sip@godschai.com';
const TEST_FROM = "God's Chai Website <onboarding@resend.dev>"; // works before the domain is verified
const KINDS = { catering: 'Catering enquiry', bulk: 'Bulk order request' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clip = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, n);
const oneLine = (v, n) => clip(v, n).replace(/[\r\n]+/g, ' ');

function recipients(env) {
  return (env.ORDER_ALERT_TO || SHOP_EMAIL).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export default async function handler(req, res) {
  const env = process.env;
  res.setHeader('Cache-Control', 'no-store');
  const allowed = cors(req, res);
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end();
  if (req.method === 'GET') return res.status(200).json({ ready: !!env.RESEND_API_KEY, from: env.EMAIL_FROM ? 'domain' : 'resend-test' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!allowed) return res.status(403).json({ error: 'origin' });
  if (!env.RESEND_API_KEY) return res.status(503).json({ error: 'not_configured' });

  const body = jsonBody(req) || {};
  // A hidden field people never see. Bots fill it in; pretend it worked.
  if (body.website) return res.status(200).json({ ok: true });

  const kind = KINDS[body.kind] ? body.kind : null;
  const email = oneLine(body.email, 254).toLowerCase();
  const name = oneLine(body.name, 120);
  const subject = oneLine(body.subject, 160);
  const text = clip(body.text, 5000);
  if (!kind || !EMAIL_RE.test(email) || !name || !subject || !text) return res.status(400).json({ error: 'bad_request' });

  // The same enquiry sent twice within a day (a double tap) only emails once.
  const key = 'enquiry-' + crypto.createHash('sha256').update([kind, email, subject, text].join('\n')).digest('hex').slice(0, 40);
  const mail = {
    from: env.EMAIL_FROM || TEST_FROM,
    to: recipients(env),
    reply_to: email,
    subject: KINDS[kind] + ': ' + subject,
    text: text + '\n\n—\nSent from the ' + kind + ' form on godschai.com. Reply to this email to answer ' + name + '.',
  };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(mail),
  });
  if (r.status === 409) return res.status(200).json({ ok: true, duplicate: true });
  if (!r.ok) {
    const why = await r.json().then((d) => d && (d.message || d.name), () => '');
    console.error('enquiry_email_failed', r.status, why);
    return res.status(502).json({ error: 'send_failed' });
  }
  return res.status(200).json({ ok: true });
}
