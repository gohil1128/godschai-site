// God's Chai — what our own receipt (the page at /receipt/ and the receipt email) shows,
// worked out from a Square order and its payment. Everything comes from Square's records:
// a line appears only when the order really has it.

import { ITEMS } from './order.js';

const BLEND = {};
for (const k of Object.keys(ITEMS)) BLEND[ITEMS[k].id] = k === 'r' ? 'rose' : 'masala';

const amt = (m) => (m && m.amount) || 0;
const ENTRY = { KEYED: 'Keyed in', SWIPED: 'Swiped', EMV: 'Chip', CONTACTLESS: 'Contactless', ON_FILE: 'Card on file' };

export function receiptData(order, payment) {
  order = order || {};
  payment = payment || {};
  const discounts = (order.discounts || []).map((d) => ({ uid: d.uid, name: d.name || 'Discount', amount: amt(d.applied_money) }));
  const items = (order.line_items || []).map((l) => {
    const gross = amt(l.gross_sales_money);
    const off = amt(l.total_discount_money);
    const chips = (l.applied_discounts || [])
      .map((a) => {
        const d = discounts.find((x) => x.uid === a.discount_uid) || {};
        return { name: d.name || 'Discount', code: d.uid === 'code', amount: amt(a.applied_money) };
      })
      .filter((c) => c.amount);
    return {
      name: l.name || 'Premix',
      qty: Number(l.quantity) || 1,
      blend: BLEND[l.catalog_object_id] || (/rose/i.test(l.name || '') ? 'rose' : 'masala'),
      regular: gross,
      total: gross - off,
      discounts: chips,
    };
  });
  const off = amt(order.total_discount_money);
  const code = (discounts.find((d) => d.uid === 'code') || {}).amount || 0;
  const tax0 = (order.taxes || [])[0] || {};
  const pct = parseFloat(tax0.percentage);
  const card = (payment.card_details && payment.card_details.card) || null;
  const wallet = (payment.wallet_details && payment.wallet_details.brand) || '';
  const entry = payment.card_details && payment.card_details.entry_method;
  return {
    receipt: payment.receipt_number || (order.id || '').slice(0, 4),
    placedAt: payment.created_at || order.created_at,
    // The payment note starts with the zone ("Saskatoon delivery…" or "Canada Post…").
    zone: /^\s*saskatoon/i.test(payment.note || '') ? 'saskatoon' : 'canada',
    items,
    subtotal: items.reduce((s, i) => s + i.total, 0),
    saved: off,
    savedByCode: code,
    shipping: amt(order.total_service_charge_money),
    tax: amt(order.total_tax_money),
    taxName: tax0.name || 'Tax',
    taxPct: isFinite(pct) ? String(+pct.toFixed(2)) : '',
    total: amt(order.total_money) || amt(payment.total_money),
    refunded: amt(payment.refunded_money),
    paidWith: card
      ? {
          brand: card.card_brand || 'CARD',
          last4: card.last_4 || '',
          how: ENTRY[entry] || '',
          auth: (payment.card_details && payment.card_details.auth_result_code) || '',
        }
      : wallet ? { brand: wallet, last4: '', how: '', auth: '' } : null,
  };
}

// The money and date styles both receipts share.
export const money = (c) => (c < 0 ? '−' : '') + '$' + (Math.abs(c) / 100).toFixed(2);
export function when(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return { date: '', time: '' };
  const f = (o) => d.toLocaleString('en-US', { timeZone: 'America/Regina', ...o });
  return { date: f({ year: 'numeric', month: 'short', day: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit', hour12: true }) };
}
export function brandName(b) {
  const s = String(b || 'card').toUpperCase();
  if (s === 'VISA') return 'Visa';
  if (s === 'MASTERCARD') return 'Mastercard';
  if (s === 'AMERICAN_EXPRESS') return 'American Express';
  return s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
