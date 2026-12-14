// God's Chai — the order emails, built from a Square order.
//
//   customerEmail(o) → our branded receipt email (lib/receipt-email.js)
//   ownerEmail(o)    → the plain new-order alert for us
//
// `o` comes from orderSummary() below.

import { receiptData } from './receipt.js';
import { receiptEmail } from './receipt-email.js';

const SITE = 'https://godschai.com';
const money = (cents) => '$' + (cents / 100).toFixed(2);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Square order + payment → just what the emails need. `order` can be null
// (Square didn't hand it over); the alert then makes do with the payment.
export function orderSummary(order, payment) {
  order = order || {};
  payment = payment || {};
  const f = (order.fulfillments || [])[0] || {};
  const rec = (f.shipment_details && f.shipment_details.recipient) || {};
  const a = rec.address || payment.shipping_address || {};
  // The payment note starts with the zone ("Saskatoon delivery…" or "Canada Post…").
  const zone = /^\s*saskatoon/i.test(payment.note || '') ? 'saskatoon' : 'canada';
  const noteFromPayment = (String(payment.note || '').split(' · Delivery note: ')[1] || '').trim();
  const ship = (order.service_charges || []).reduce((s, c) => s + ((c.total_money || {}).amount || 0), 0);
  return {
    receipt: payment.receipt_number || (order.id || '').slice(0, 4),
    receiptUrl: payment.receipt_url || '',
    paymentId: payment.id || '',
    // What our own receipt (page and email) shows, worked out from the order
    r: order.id ? receiptData(order, payment) : null,
    // Our own branded receipt page (api/receipt.js), keyed by the payment.
    ourReceiptUrl: payment.id ? SITE + '/receipt/?p=' + encodeURIComponent(payment.id) : '',
    placedAt: payment.created_at || order.created_at,
    zone,
    firstName: a.first_name || (rec.display_name || '').split(' ')[0] || '',
    lastName: a.last_name || (rec.display_name || '').split(' ').slice(1).join(' ') || '',
    name: rec.display_name || [a.first_name, a.last_name].filter(Boolean).join(' '),
    email: rec.email_address || payment.buyer_email_address || '',
    phone: rec.phone_number || '',
    address: [a.address_line_1, a.address_line_2, [a.locality, a.administrative_district_level_1].filter(Boolean).join(', ') + (a.postal_code ? '  ' + a.postal_code : '')].filter(Boolean),
    items: (order.line_items || []).map((l) => ({ name: l.name, qty: Number(l.quantity), total: (l.gross_sales_money || {}).amount || 0 })),
    subtotal: (order.line_items || []).reduce((s, l) => s + ((l.gross_sales_money || {}).amount || 0), 0),
    discount: (order.total_discount_money || {}).amount || 0,
    // Each discount on its own line: the pair price, a code, a Square coupon.
    discounts: (order.discounts || []).map((x) => ({ name: x.name || 'Discount', amount: (x.applied_money || {}).amount || 0 })).filter((x) => x.amount),
    tax: (order.total_tax_money || {}).amount || 0,
    taxName: ((order.taxes || [])[0] || {}).name || 'Tax',
    shipping: ship,
    total: (order.total_money || payment.total_money || {}).amount || 0,
    // The buyer's delivery note (buzzer code, "leave it at the door"…), if any.
    deliveryNote: ((order.metadata || {}).delivery_note || f.shipment_details && f.shipment_details.shipping_note || noteFromPayment || '').trim(),
  };
}

// The email the customer gets: our own receipt (lib/receipt-email.js), from the design.
export function customerEmail(o) {
  return receiptEmail(o.r, o.paymentId);
}

export function ownerEmail(o) {
  const items = o.items.map((i) => `${i.qty}× ${i.name}`).join(', ');
  const where = o.zone === 'saskatoon' ? 'Saskatoon delivery' : 'Canada Post';
  const subject = `New order #${o.receipt}: ${items ? items + ', ' : ''}${money(o.total)} (${where})`;
  const text = [
    `New website order #${o.receipt}`, '',
    ...(o.items.length
      ? o.items.map((i) => `${i.qty} × ${i.name} — ${money(i.total)}`)
      : ['(Square didn’t send the items just now. They’re on the receipt below and in Square Dashboard → Orders.)']),
    ...o.discounts.map((x) => `${x.name}: −${money(x.amount)}`),
    o.tax ? `${o.taxName}: ${money(o.tax)}` : null,
    `Delivery: ${where}${o.items.length ? ' — ' + (o.shipping ? money(o.shipping) : 'free') : ''}`,
    `Total: ${money(o.total)}`, '',
    o.name ? `Customer: ${o.name}` : null, o.email ? `Email: ${o.email}` : null, o.phone ? `Phone: ${o.phone}` : null,
    o.address.length ? `Address: ${o.address.join(', ')}` : null,
    o.deliveryNote ? `DELIVERY NOTE: ${o.deliveryNote}` : null, '',
    o.receiptUrl ? `Receipt: ${o.receiptUrl}` : null,
    'Fulfil it in Square Dashboard → Orders. Canada Post orders: add the tracking number there.',
    o.email ? 'Reply to this email to write to the customer.' : null,
  ].filter((l) => l !== null).join('\n');
  return { subject, text };
}
