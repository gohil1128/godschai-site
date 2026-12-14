// Runs the real webhook handler against a fake Square and Resend: `npm test` in checkout/.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import handler, { refundToAnnounce, isNewOrder } from '../api/square-webhook.js';

const KEY = 'test-signature-key';
const URL = 'https://checkout.test/api/square-webhook';
const now = () => new Date().toISOString();

const payment = (over = {}) => ({
  id: 'pay_1', order_id: 'ord_1', status: 'COMPLETED', receipt_number: 'Ab12', created_at: now(),
  application_details: { square_product: 'ECOMMERCE_API' },
  buyer_email_address: 'buyer@example.com',
  total_money: { amount: 2468, currency: 'CAD' },
  refunded_money: { amount: 500, currency: 'CAD' },
  refund_ids: ['ref_1'],
  card_details: { card: { card_brand: 'VISA', last_4: '4242' } },
  note: 'Saskatoon delivery',
  ...over,
});
const order = {
  id: 'ord_1', total_money: { amount: 2468 },
  line_items: [{ name: 'Masala Chai Premix', quantity: '2', gross_sales_money: { amount: 2200 } }],
  fulfillments: [{ shipment_details: { recipient: { display_name: 'Priya Shah', email_address: 'priya@example.com' } } }],
};
const refundEvent = (refund, type = 'refund.updated') => ({
  type, data: { object: { refund: {
    id: 'ref_1', payment_id: 'pay_1', status: 'COMPLETED', amount_money: { amount: 500, currency: 'CAD' },
    reason: 'One pouch arrived split', created_at: now(), updated_at: now(), ...refund,
  } } },
});

let sent, square;
beforeEach(() => {
  sent = [];
  square = { payments: { pay_1: payment() }, orders: { ord_1: order } };
  process.env.SQUARE_WEBHOOK_SIGNATURE_KEY = KEY;
  process.env.SQUARE_WEBHOOK_URL = URL;
  process.env.SQUARE_ACCESS_TOKEN = 'sq';
  process.env.RESEND_API_KEY = 're';
  delete process.env.EMAIL_FROM;
  delete process.env.ORDER_ALERT_TO;
  delete process.env.MAILCHIMP_API_KEY;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const json = (status, body) => ({ ok: status < 300, status, json: async () => body });
    if (u.startsWith('https://api.resend.com/')) {
      sent.push({ key: opts.headers['Idempotency-Key'], ...JSON.parse(opts.body) });
      return json(200, { id: 'em' });
    }
    const m = u.match(/\/v2\/(payments|orders)\/(.+)$/);
    if (m) {
      const kind = m[1].slice(0, -1);
      const v = square[m[1]][decodeURIComponent(m[2])];
      return v ? json(200, { [kind]: v }) : json(404, { errors: [] });
    }
    throw new Error('unexpected fetch ' + u);
  };
});

async function post(event) {
  const body = JSON.stringify(event);
  const req = Readable.from([body]);
  req.method = 'POST';
  req.url = '/api/square-webhook';
  req.headers = { host: 'checkout.test', 'x-square-hmacsha256-signature': crypto.createHmac('sha256', KEY).update(URL + body).digest('base64') };
  const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler(req, res);
  return res;
}

test('only settled, recent refund events are announced', () => {
  assert.ok(refundToAnnounce(refundEvent({})));
  assert.ok(refundToAnnounce(refundEvent({ status: 'FAILED' }, 'refund.created')));
  assert.equal(refundToAnnounce(refundEvent({ status: 'PENDING' })), null);
  assert.equal(refundToAnnounce({ type: 'payment.updated', data: { object: { refund: refundEvent({}).data.object.refund } } }), null);
  const old = new Date(Date.now() - 30 * 3600e3).toISOString();
  assert.equal(refundToAnnounce(refundEvent({ created_at: old, updated_at: old })), null);
  // A refunded payment never counts as a new order.
  assert.equal(isNewOrder({ type: 'payment.updated', data: { object: { payment: payment() } } }), false);
});

test('a part refund emails us; the customer too once EMAIL_FROM is set', async () => {
  let res = await post(refundEvent({}));
  assert.equal(res.code, 200);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ['sip@godschai.com']);
  assert.equal(sent[0].subject, 'Refund on #Ab12: $5.00 of $24.68');
  assert.match(sent[0].text, /Refunded: \$5\.00, back to Visa ending 4242/);
  assert.match(sent[0].text, /Reason: One pouch arrived split/);
  assert.match(sent[0].text, /Customer: Priya Shah/);
  assert.doesNotMatch(sent[0].text, /emailed the customer/);
  assert.equal(sent[0].reply_to, 'priya@example.com');

  sent = [];
  process.env.EMAIL_FROM = "God's Chai <orders@godschai.com>";
  res = await post(refundEvent({}));
  assert.equal(res.code, 200);
  assert.equal(sent.length, 2);
  assert.match(sent[0].text, /emailed the customer/);
  const c = sent[1];
  assert.deepEqual(c.to, ['priya@example.com']);
  assert.equal(c.reply_to, 'sip@godschai.com');
  assert.equal(c.key, 'refund-completed-customer-ref_1');
  assert.equal(c.subject, "Your God's Chai refund: $5.00 (#Ab12)");
  assert.match(c.text, /We've refunded \$5\.00 of your \$24\.68 order\.\s+It goes back to your Visa ending 4242\./);
  assert.match(c.html, /receipt\/\?p=pay_1/);
  assert.doesNotMatch(c.html + c.text, /split/); // the reason stays with us
});

test('a whole-order refund says so', async () => {
  square.payments.pay_1 = payment({ refunded_money: { amount: 2468 } });
  process.env.EMAIL_FROM = "God's Chai <orders@godschai.com>";
  await post(refundEvent({ amount_money: { amount: 2468 } }));
  assert.equal(sent[0].subject, 'Refund on #Ab12: $24.68 (whole order)');
  assert.match(sent[1].text, /We've refunded your order in full\./);
});

test('a failed refund alerts us only', async () => {
  process.env.EMAIL_FROM = "God's Chai <orders@godschai.com>";
  const res = await post(refundEvent({ status: 'FAILED' }));
  assert.equal(res.code, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "Refund didn't go through on #Ab12: $5.00");
  assert.match(sent[0].text, /hasn't been told/);
});

test('pending refunds and card-reader refunds send nothing', async () => {
  assert.deepEqual((await post(refundEvent({ status: 'PENDING' }))).body, { skipped: true });
  square.payments.pay_1 = payment({ application_details: { square_product: 'POINT_OF_SALE' } });
  assert.deepEqual((await post(refundEvent({}))).body, { skipped: true });
  assert.equal(sent.length, 0);
});

test('Square not handing over the payment means a retry', async () => {
  delete square.payments.pay_1;
  const res = await post(refundEvent({}));
  assert.equal(res.code, 500);
  assert.equal(sent.length, 0);
});

test('new orders still send the new-order alert', async () => {
  square.payments.pay_1 = payment({ refund_ids: [], refunded_money: undefined });
  const res = await post({ type: 'payment.created', data: { object: { payment: square.payments.pay_1 } } });
  assert.equal(res.code, 200);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /^New order #Ab12/);
  assert.equal(sent[0].key, 'owner-pay_1-sip@godschai.com');
});
