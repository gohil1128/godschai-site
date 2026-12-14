# Receipt kit

Two kinds of email reach a customer after they order on godschai.com:

1. **Square's receipt.** Square sends it automatically. You can't redesign it,
   but you can brand it (below).
2. **Our receipt.** Sent by `checkout/api/square-webhook.js` once godschai.com is verified with
   Resend (`checkout/README.md`), and shown on the page godschai.com/receipt/ (the thank-you page's
   "See your receipt" link and the email's link both open it). Both come from the "God's Chai, slow
   pour" design (receipt page and receipt email): `checkout/lib/receipt-email.js`,
   `assets/sp/receipt.*` and `checkout/api/receipt.js`. Every figure comes from the real Square order.
   (`order-email-preview.html` here is the earlier confirmation email, kept for reference.)

Square only emails its own receipt for payments made on its hosted checkout page. Payments taken on
our own page (/checkout/) get ours only.

## Branding Square's receipt (5 minutes)

In **Square Dashboard → Settings → Account & Settings → Receipts** (on some
accounts it's under **Business → Receipts**):

- **Logo:** upload `square-logo-cream.png` (the front of the pouch).
  `square-logo-rust.png` (the back of the pouch) is an alternative.
- **Custom message** (shown on every receipt):
  > Thank you for choosing God's Chai — masala chai made the real way in
  > Saskatoon. Brewing tips: godschai.com/how-to-make-masala-chai
- **Return policy:**
  > Love it or your money back — even on opened pouches. Email
  > sip@godschai.com within 30 days. godschai.com/refunds
- **Social:** add Instagram `godschai`, and website `godschai.com`.
- **Customer feedback** (the two smiley faces): keep it on to hear from
  customers, or switch it off for a cleaner receipt.

Under **Account & Settings → Business → Brand** (if you see it), set the
brand colour to `#B55F3E`.
