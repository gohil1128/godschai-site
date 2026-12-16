// God's Chai — the refund emails, built from a Square refund and its payment.
//
//   refundSummary(refund, payment, order) → what both emails need
//   refundOwnerEmail(x, { customerTold })  → the plain alert for us (issued, or didn't go through)
//   refundCustomerEmail(x)                 → "Your refund is on its way", in the receipt's style
//
// Built the way mail apps need it, like lib/receipt-email.js: tables, inline styles, safe fonts.

import { orderSummary } from './email.js';
import { money, when, brandName } from './receipt.js';

const SITE = 'https://godschai.com';
const IMG = SITE + '/assets/sp/img/';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sans = 'Arial,Helvetica,sans-serif';
const serif = "Georgia,'Times New Roman',serif";
const amt = (m) => (m && m.amount) || 0;

export function refundSummary(refund, payment, order) {
  refund = refund || {};
  payment = payment || {};
  const o = orderSummary(order, payment);
  const amount = amt(refund.amount_money);
  // Square counts this refund in refunded_money once it has gone through; the
  // larger of the two covers an event that arrives before the payment catches up.
  const refundedSoFar = Math.max(amt(payment.refunded_money), amount);
  const card = (payment.card_details && payment.card_details.card) || null;
  const wallet = (payment.wallet_details && payment.wallet_details.brand) || '';
  return {
    id: refund.id || '',
    status: refund.status || '',
    amount,
    reason: String(refund.reason || '').trim(),
    at: refund.updated_at || refund.created_at || '',
    receipt: o.receipt,
    paymentId: o.paymentId,
    ourReceiptUrl: o.ourReceiptUrl,
    placedAt: o.placedAt,
    name: o.name,
    email: o.email,
    phone: o.phone,
    items: o.items,
    total: o.total,
    refundedSoFar,
    full: o.total > 0 && refundedSoFar >= o.total,
    // "Visa ending 4242", "Apple Pay", or '' when Square doesn't say.
    card: card ? (card.last_4 ? `${brandName(card.card_brand)} ending ${card.last_4}` : brandName(card.card_brand)) : wallet ? brandName(wallet) : '',
  };
}

export function refundOwnerEmail(x, { customerTold = false } = {}) {
  const items = x.items.map((i) => `${i.qty}× ${i.name}`).join(', ');
  if (x.status !== 'COMPLETED') {
    const status = x.status.charAt(0) + x.status.slice(1).toLowerCase();
    return {
      subject: `Refund didn't go through on #${x.receipt}: ${money(x.amount)}`,
      text: [
        `Square couldn't complete the ${money(x.amount)} refund on website order #${x.receipt} (${status}).`,
        'The customer hasn\'t been told. Check it in Square Dashboard → Transactions and try again.', '',
        x.reason ? `Reason given: ${x.reason}` : null,
        x.name ? `Customer: ${x.name}` : null, x.email ? `Email: ${x.email}` : null,
        items ? `Order: ${items}, ${money(x.total)}` : null,
      ].filter((l) => l !== null).join('\n'),
    };
  }
  const subject = `Refund on #${x.receipt}: ${money(x.amount)}${x.full ? ' (whole order)' : ` of ${money(x.total)}`}`;
  const text = [
    `Refund issued on website order #${x.receipt}`, '',
    `Refunded: ${money(x.amount)}${x.card ? ', back to ' + x.card : ''}`,
    x.refundedSoFar > x.amount ? `Refunded so far on this order: ${money(x.refundedSoFar)} of ${money(x.total)}` : `Order total: ${money(x.total)}`,
    x.reason ? `Reason: ${x.reason}` : null, '',
    items ? `Order: ${items}` : null,
    x.name ? `Customer: ${x.name}` : null, x.email ? `Email: ${x.email}` : null, x.phone ? `Phone: ${x.phone}` : null, '',
    customerTold ? 'We\'ve emailed the customer to say it\'s on its way.' : null,
    x.ourReceiptUrl ? `Receipt, with the refund on it: ${x.ourReceiptUrl}` : null,
    x.email ? 'Reply to this email to write to the customer.' : null,
  ].filter((l) => l !== null).join('\n');
  return { subject, text };
}

export function refundCustomerEmail(x) {
  const t = when(x.placedAt);
  const subject = `Your God's Chai refund: ${money(x.amount)} (#${x.receipt})`;
  const what = x.full
    ? `We've refunded your order in full.`
    : `We've refunded ${money(x.amount)} of your ${money(x.total)} order.`;
  const where = x.card ? `It goes back to your ${x.card}.` : 'It goes back to the card you paid with.';
  const bank = 'Most banks show it within 5–10 business days.';
  const pre = `${what} ${where} ${bank}`;
  const link = x.ourReceiptUrl || SITE + '/';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>@media (max-width:620px){.wrapper{width:100%!important}.pad{padding-left:20px!important;padding-right:20px!important}.tot{font-size:42px!important}}</style></head>
<body style="margin:0;padding:0;background:#e9e0d4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#e9e0d4">
<tr><td align="center" style="padding:24px 10px">
<table role="presentation" class="wrapper" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px">

 <tr><td align="center" class="pad" bgcolor="#3C2116" style="background:#3C2116;border-radius:24px 24px 0 0;padding:32px 32px 36px">
  <img src="${IMG}logo-cream.png" width="64" alt="God's Chai" style="display:block;width:64px;height:auto;border:0;margin:0 auto 16px">
  <div style="font:400 40px/1.1 ${serif};color:#F2EBE1">Your refund is <i style="color:#F2A27E">on its way.</i></div>
 </td></tr>

 <tr><td class="pad" style="background:#fbf7f1;padding:30px 36px 8px">
  <div class="tot" style="font:bold 56px/1 ${sans};color:#3C2116;letter-spacing:-2px;padding-bottom:10px">${money(x.amount)}</div>
  <div style="font:15px/1.5 ${sans};color:#6b5145"><b style="color:#3C2116">Order #${esc(x.receipt)}</b>${t.date ? ` &middot; ordered ${esc(t.date)}` : ''}</div>
 </td></tr>

 <tr><td class="pad" style="background:#fbf7f1;padding:16px 36px 28px;font:16px/1.55 ${sans};color:#3C2116">
  ${esc(what)} ${esc(where)}<br>
  <span style="color:#6b5145">${esc(bank)}</span>
  <div style="padding-top:22px"><a href="${link}" style="display:inline-block;padding:14px 26px;border-radius:14px;background:#3C2116;border-bottom:4px solid #1d0f08;color:#F2EBE1;font:bold 15px/1 Arial,sans-serif;text-decoration:none">See your receipt</a></div>
 </td></tr>

 <tr><td class="pad" style="background:#F2EBE1;padding:22px 36px;font:15px/1.5 ${sans};color:#6b5145">
  Anything else we can put right? Just reply to this email.
 </td></tr>

 <tr><td class="pad" align="center" style="background:#3C2116;border-radius:0 0 24px 24px;padding:26px 32px;font:13.5px/1.6 ${sans};color:#cbbcae">
  <div style="font:400 20px/1.2 ${serif};color:#F2EBE1">God's Chai</div>
  Not your average chai<br>
  Questions? <a href="mailto:sip@godschai.com" style="color:#F2EBE1">sip@godschai.com</a> &middot; <a href="${SITE}/refunds/" style="color:#F2EBE1">Refunds</a><br>
  <span style="display:block;padding-top:10px;font-size:12.5px">Refund processed securely by Square</span>
 </td></tr>

</table>
</td></tr></table>
</body></html>`;

  const text = [
    `Your refund is on its way.`, '',
    `${money(x.amount)} · Order #${x.receipt}${t.date ? ' · ordered ' + t.date : ''}`, '',
    what, where, bank, '',
    `Your receipt: ${link}`,
    'Anything else we can put right? Just reply to this email.', '',
    `Questions? sip@godschai.com · ${SITE}/refunds/`,
    `— God's Chai, Saskatoon. Not your average chai.`,
  ].join('\n');
  return { subject, html, text };
}
