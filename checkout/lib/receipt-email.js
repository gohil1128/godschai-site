// God's Chai — the receipt email, from the "God's Chai, slow pour" design (receipt-email.html).
// Built the way mail apps need it: tables, inline styles, safe fonts, and full https image addresses.
// Every figure comes from the real order (lib/receipt.js); a line shows only when the order has it.

import { money, when, brandName } from './receipt.js';

const SITE = 'https://godschai.com';
const IMG = SITE + '/assets/sp/img/';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// The site's fonts where a mail app loads web fonts (Apple Mail does; Gmail keeps the fallbacks).
const sans = "'Hanken Grotesk',Arial,Helvetica,sans-serif";
const display = "'Bricolage Grotesque','Hanken Grotesk',Arial,Helvetica,sans-serif";
const serif = "'Instrument Serif',Georgia,'Times New Roman',serif";
const FONTS = `.f-serif{font-family:'Instrument Serif',Georgia,'Times New Roman',serif!important}
.f-disp{font-family:'Bricolage Grotesque','Hanken Grotesk',Arial,Helvetica,sans-serif!important}
.f-sans{font-family:'Hanken Grotesk',Arial,Helvetica,sans-serif!important}
@font-face{font-family:'Bricolage Grotesque';src:url(${SITE}/assets/sp/fonts/bricolage.woff2) format('woff2');font-weight:600 800;font-style:normal}
@font-face{font-family:'Hanken Grotesk';src:url(${SITE}/assets/sp/fonts/hanken.woff2) format('woff2');font-weight:400 700;font-style:normal}
@font-face{font-family:'Instrument Serif';src:url(${SITE}/assets/sp/fonts/instrument-serif.woff2) format('woff2');font-weight:400;font-style:normal}
@font-face{font-family:'Instrument Serif';src:url(${SITE}/assets/sp/fonts/instrument-serif-italic.woff2) format('woff2');font-weight:400;font-style:italic}`;
// Keep a date or a time together on one line: spaces become &nbsp; entities (a raw non-breaking space can be lost on the way; the entity can't). Escapes too.
const nb = (x) => esc(String(x == null ? '' : x)).replace(/[ \u202f\u00a0]/g, '&nbsp;');
const dots = (pad) => `<tr><td class="pad" style="background:#fbf7f1;padding:${pad}"><div style="border-top:2px dotted #d9cbbb;font-size:0;line-height:0">&nbsp;</div></td></tr>`;

const ZONE = {
  saskatoon: {
    title: 'Saskatoon delivery',
    pic: true,
    text: 'Your chai rides across Saskatoon, right to your door. We usually deliver within 3 days.',
  },
  canada: {
    title: 'Canada Post, tracked',
    pic: false,
    text: 'We ship it by Canada Post Expedited Parcel, with tracking. Packed within 2 business days, then usually 2–7 business days in the post.',
  },
};

function brandBadge(brand) {
  const b = String(brand || '').toUpperCase();
  if (b === 'VISA') return `<span style="display:inline-block;padding:7px 9px;border:1px solid #e1d6c9;border-radius:6px;background:#fff;color:#1a1f71;font:italic 900 14px/1 ${sans}">VISA</span>`;
  return `<span style="display:inline-block;padding:7px 9px;border:1px solid #e1d6c9;border-radius:6px;background:#fff;color:#3C2116;font:bold 12px/1 ${sans}">${esc(brandName(brand).toUpperCase())}</span>`;
}

// Mail apps differ in what they keep. Gmail, for one, ignores web fonts and can drop declarations it doesn't like, so the inline styles
// carry only plain fonts (Georgia and Arial), the site fonts come in through classes in a second <style> block (apps that load web
// fonts apply them, the rest never notice), and every full-width table also says width:100% in its style, not only in its attribute.
const WEB = [
  ["'Bricolage Grotesque','Hanken Grotesk',Arial,Helvetica,sans-serif", 'Arial,Helvetica,sans-serif', 'f-disp'],
  ["'Instrument Serif',Georgia,'Times New Roman',serif", "Georgia,'Times New Roman',serif", 'f-serif'],
  ["'Hanken Grotesk',Arial,Helvetica,sans-serif", 'Arial,Helvetica,sans-serif', 'f-sans'],
];
export function harden(html) {
  const body = html.slice(html.indexOf('<body'));
  const head = html.slice(0, html.indexOf('<body'));
  const out = body.replace(/<([a-z][a-z0-9]*)((?:\s[^>]*?)?)\sstyle="([^"]*)"([^>]*)>/gi, (m, tag, pre, style, post) => {
    let cls = '';
    for (const [web, plain, c] of WEB) if (style.includes(web)) { style = style.split(web).join(plain); cls = c; break; }
    if (/^table$/i.test(tag) && /\swidth="100%"/.test(pre + post) && !/(^|;)\s*width:/.test(style)) style = 'width:100%;' + style;
    let attrs = pre + post;
    if (cls) {
      if (/\sclass="/.test(attrs)) attrs = attrs.replace(/\sclass="([^"]*)"/, (x, c0) => ` class="${c0} ${cls}"`);
      else attrs += ` class="${cls}"`;
    }
    return `<${tag}${attrs} style="${style}">`;
  });
  // full-width tables with no style at all
  const out2 = out.replace(/<table((?:\s[^>]*?)?)\swidth="100%"((?:\s[^>]*?)?)>/gi, (m, a, b) => (/\sstyle="/.test(a + b) ? m : `<table${a} width="100%"${b} style="width:100%">`));
  return head + out2;
}

// → { subject, html, text }. `r` is receiptData(); `id` is the Square payment id (for the links back to our page).
export function receiptEmail(r, id) {
  const z = ZONE[r.zone] || ZONE.canada;
  const t = when(r.placedAt);
  const link = id ? `${SITE}/receipt/?p=${encodeURIComponent(id)}` : SITE + '/';
  const fb = id ? link + '#fbH' : SITE + '/';
  const subject = `Your God's Chai receipt (#${r.receipt})`;
  const savedLine = r.savedByCode
    ? `Chai Club saved you <i style="color:#AE5839">${money(r.savedByCode)}.</i>`
    : r.saved ? `You saved <i style="color:#AE5839">${money(r.saved)}.</i>` : '';
  const savedText = r.savedByCode ? `Chai Club saved you ${money(r.savedByCode)}.` : r.saved ? `You saved ${money(r.saved)}.` : '';
  const pre = `Your God's Chai order #${r.receipt} is in. Total ${money(r.total)}.${savedText ? ' ' + savedText : ''}`;

  const items = r.items.map((i, n) => {
    const chips = i.discounts.map((d) => `<span style="display:inline-block;margin-top:6px;padding:4px 9px;border-radius:8px;background:#f3e1d8;color:#AE5839;font:bold 13px/1.3 ${sans}">${d.code ? 'Chai Club &middot; ' : ''}${esc(d.name).replace(/ · /g, ' &middot; ')} <span style="white-space:nowrap">(&minus;${money(d.amount)})</span></span>`).join(' ');
    return `
 ${n ? dots('0 36px') : ''}
 <tr><td class="pad" style="background:#fbf7f1;padding:18px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
   <td width="64" valign="top"><img src="${IMG}thumb-${i.blend}.jpg" width="52" height="52" alt="${esc(i.name)} pouch" style="display:block;width:52px;height:52px;border:0;border-radius:12px"></td>
   <td valign="top" style="font:15px/1.45 ${sans};color:#6b5145">
    <b style="font-size:16px;color:#3C2116">${esc(i.name)}</b> &times; ${i.qty}${i.regular !== i.total ? `<br>
    Regular price <s>${money(i.regular)}</s>` : ''}${chips ? `<br>
    ${chips}` : ''}
   </td>
   <td valign="top" align="right" style="font:bold 16px/1.45 ${sans};color:#3C2116;white-space:nowrap">${money(i.total)}</td>
  </tr></table>
 </td></tr>`;
  }).join('');

  const taxLabel = `${esc(r.taxName)}${r.taxPct ? ` (${esc(r.taxPct)}%)` : ''}`;
  const sumRow = (l, v) => `<tr><td>${l}</td><td align="right" style="color:#3C2116"><b>${v}</b></td></tr>`;
  const p = r.paidWith;
  const cardLine = p
    ? `${p.last4 ? `${esc(brandName(p.brand))} ending ${esc(p.last4)}` : esc(brandName(p.brand))}<br><span style="color:#6b5145;font-size:14px">${[p.how, `<span style="white-space:nowrap">${nb(t.date)},&nbsp;${nb(t.time)}</span>`, p.auth ? `<span style="white-space:nowrap">Auth&nbsp;code&nbsp;${esc(p.auth)}</span>` : ''].filter(Boolean).join(' &middot; ')}</span>`
    : '';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>@media (max-width:620px){.wrapper{width:100%!important}.pad{padding-left:20px!important;padding-right:20px!important}.tot{font-size:42px!important}}</style>
<style>${FONTS}</style></head>
<body style="margin:0;padding:0;background:#e9e0d4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#e9e0d4">
<tr><td align="center" style="padding:24px 10px">
<table role="presentation" class="wrapper" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px">

 <!-- photo header with logo -->
 <tr><td align="center" bgcolor="#3C2116" background="${IMG}full-tray-m.jpg" style="background:#3C2116 url(${IMG}full-tray-m.jpg) center 58%/cover no-repeat;border-radius:24px 24px 0 0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" class="pad" style="background:rgba(40,20,10,.78);border-radius:24px 24px 0 0;padding:36px 32px 40px">
   <img src="${IMG}logo-cream.png" width="76" alt="God's Chai" style="display:block;width:76px;height:auto;border:0;margin:0 auto 16px">
   <div style="font:400 44px/1 ${serif};color:#F2EBE1">Thank you, <i style="color:#F2A27E">chai friend.</i></div>
   <div style="font:16px/1.5 ${sans};color:#e3d6c8;padding-top:10px">Your order is in. Here's your receipt.</div>
  </td></tr></table>
 </td></tr>

 <!-- receipt -->
 <tr><td class="pad" style="background:#fbf7f1;padding:30px 36px 8px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
   <td valign="middle">
    <div class="tot" style="font:800 56px/1 ${display};color:#3C2116;letter-spacing:-2px;padding-bottom:10px">${money(r.total)}</div>
    <div style="font:15px/1.5 ${sans};color:#6b5145"><b style="color:#3C2116;white-space:nowrap">Order&nbsp;#${esc(r.receipt)}</b> &middot; <span style="white-space:nowrap">${nb(t.date)}</span> &middot; <span style="white-space:nowrap">${nb(t.time)}</span></div>
   </td>
   <td valign="middle" align="center" width="64" style="font:700 14px/1 ${display};color:#AE5839">
    <div style="width:44px;height:44px;margin:0 auto 6px;border:2px solid #AE5839;border-radius:24px;font:bold 22px/44px Arial,sans-serif;text-align:center">&#10003;</div>Paid
   </td>
  </tr></table>
 </td></tr>

 ${dots('14px 36px 0')}

 <tr><td class="pad" style="background:#fbf7f1;padding:16px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2EBE1;border-radius:16px">
   ${z.pic ? `<tr><td style="padding:0"><img src="${IMG}deliver-wide.gif" width="528" height="264" alt="Illustration of a car driving through Saskatoon by the river" style="display:block;width:100%;max-width:528px;height:auto;border:0;border-radius:16px 16px 0 0"></td></tr>` : ''}
   <tr><td style="padding:12px 16px 14px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
     <td style="font:bold 16px/1.3 ${sans};color:#3C2116">${z.title}</td>
     <td align="right" style="font:bold 12px/1 ${sans};letter-spacing:1px;text-transform:uppercase;color:#AE5839">${r.shipping ? money(r.shipping) : 'Free'}</td>
    </tr></table>
    <div style="font:14px/1.45 ${sans};color:#6b5145;padding-top:4px">${z.text}</div>
   </td></tr>
  </table>
 </td></tr>

 ${dots('0 36px')}
${items}

 ${dots('0 36px')}

 <!-- totals -->
 <tr><td class="pad" style="background:#fbf7f1;padding:16px 36px 6px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font:15px/1.9 ${sans};color:#6b5145">
   ${sumRow('Purchase subtotal', money(r.subtotal))}
   ${sumRow('Delivery', money(r.shipping))}
   ${r.tax ? sumRow(taxLabel, money(r.tax)) : ''}
   <tr><td style="border-top:2px solid #3C2116;padding-top:8px;font:800 19px/1.4 ${display};color:#3C2116">Total</td><td align="right" style="border-top:2px solid #3C2116;padding-top:8px;font:800 19px/1.4 ${display};color:#3C2116">${money(r.total)}</td></tr>
   ${r.refunded ? `<tr><td>Refunded</td><td align="right" style="color:#AE5839"><b>${money(-r.refunded)}</b></td></tr>` : ''}
  </table>
  ${savedLine ? `<div style="text-align:center;font:400 21px/1.3 ${serif};color:#3C2116;padding:14px 0 4px">${savedLine}</div>` : ''}
 </td></tr>
${p ? `
 ${dots('10px 36px 0')}

 <!-- card used -->
 <tr><td class="pad" style="background:#fbf7f1;padding:16px 36px 22px">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
   <td valign="top" style="padding-right:12px">${brandBadge(p.brand)}</td>
   <td style="font:15px/1.5 ${sans};color:#3C2116">${cardLine}</td>
  </tr></table>
 </td></tr>` : `
 <tr><td class="pad" style="background:#fbf7f1;padding:0 36px 20px"></td></tr>`}

 <!-- torn edge, then a small gap -->
 <tr><td style="background:#e9e0d4;padding:0;font-size:0;line-height:0"><img src="${IMG}receipt-tear.png" width="600" height="10" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
 <tr><td style="background:#e9e0d4;height:14px;font-size:0;line-height:0">&nbsp;</td></tr>

 <!-- feedback -->
 <tr><td class="pad" align="center" style="background:#F2EBE1;padding:28px 36px">
  <div style="font:400 30px/1.1 ${serif};color:#3C2116">How was your <i style="color:#AE5839">chai?</i></div>
  <div style="font:15px/1.5 ${sans};color:#6b5145;padding:6px 0 16px">Your note comes straight to the people who blend your chai.</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
   <td style="padding:0 6px"><a href="${fb}" style="display:inline-block;padding:13px 20px;border-radius:14px;background:#fffdf9;border-bottom:4px solid #cdbca7;color:#3C2116;font:bold 15px/1 ${sans};text-decoration:none">&#9786;&nbsp; Loved it</a></td>
   <td style="padding:0 6px"><a href="${fb}" style="display:inline-block;padding:13px 20px;border-radius:14px;background:#fffdf9;border-bottom:4px solid #cdbca7;color:#3C2116;font:bold 15px/1 ${sans};text-decoration:none">&#9785;&nbsp; Not quite</a></td>
  </tr></table>
 </td></tr>

 <!-- brew guide -->
 <tr><td class="pad" style="background:#fbf7f1;padding:22px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
   <td width="136" valign="middle" style="padding-right:16px"><img src="${IMG}${r.items[0] && r.items[0].blend === 'rose' ? 's-rose-m.jpg' : 's2-masala-m.jpg'}" width="120" height="160" alt="" style="display:block;width:120px;height:160px;border:0;border-radius:18px"></td>
   <td valign="middle" align="left">
    <div style="font:400 26px/1.1 ${serif};color:#3C2116">Brew it <i style="color:#AE5839">right.</i></div>
    <div style="font:15px/1.5 ${sans};color:#6b5145;padding:6px 0 16px">Four short steps, with a video for each.</div>
    <a href="${SITE}/how-to-make-masala-chai/" style="display:inline-block;padding:14px 18px;border-radius:14px;background:#3C2116;border-bottom:4px solid #1d0f08;color:#F2EBE1;font:bold 15px/1 ${sans};text-decoration:none;white-space:nowrap">Open the brew guide</a>
   </td>
  </tr></table>
 </td></tr>

 <!-- footer -->
 <tr><td class="pad" align="center" style="background:#3C2116;border-radius:0 0 24px 24px;padding:26px 32px;font:13.5px/1.6 ${sans};color:#cbbcae">
  <div style="font:400 20px/1.2 ${serif};color:#F2EBE1">God's Chai</div>
  Not your average chai<br>
  Questions? <a href="mailto:sip@godschai.com" style="color:#F2EBE1">sip@godschai.com</a> &middot; <a href="${SITE}/shipping/" style="color:#F2EBE1">Shipping</a> &middot; <a href="${SITE}/refunds/" style="color:#F2EBE1">Refunds</a><br>
  <span style="display:block;padding-top:10px;font-size:12.5px">Payment processed securely by Square<br><a href="https://squareup.com/ca/en/legal/general/privacy-no-account" style="color:#cbbcae">Square Buyer Privacy Policy</a></span>
 </td></tr>

</table>
</td></tr></table>
</body></html>`;

  const lines = [
    `Thank you, chai friend. Your order is in. Here's your receipt.`, '',
    `Total ${money(r.total)} · Paid`,
    `Order #${r.receipt} · ${t.date} · ${t.time}`, '',
    `${z.title}${r.shipping ? ' · ' + money(r.shipping) : ' · Free'}`,
    z.text, '',
    ...r.items.flatMap((i) => [
      `${i.qty} × ${i.name} — ${money(i.total)}`,
      ...(i.regular !== i.total ? [`   Regular price ${money(i.regular)}`] : []),
      ...i.discounts.map((d) => `   ${d.code ? 'Chai Club · ' : ''}${d.name} (−${money(d.amount)})`),
    ]), '',
    `Purchase subtotal: ${money(r.subtotal)}`,
    `Delivery: ${money(r.shipping)}`,
    r.tax ? `${r.taxName}${r.taxPct ? ` (${r.taxPct}%)` : ''}: ${money(r.tax)}` : null,
    `Total: ${money(r.total)}`,
    r.refunded ? `Refunded: ${money(-r.refunded)}` : null,
    savedText ? '' : null, savedText || null,
    p ? '' : null,
    p ? `${p.last4 ? `${brandName(p.brand)} ending ${p.last4}` : brandName(p.brand)}${[p.how, `${t.date}, ${t.time}`, p.auth ? `Auth code ${p.auth}` : ''].filter(Boolean).length ? ' · ' + [p.how, `${t.date}, ${t.time}`, p.auth ? `Auth code ${p.auth}` : ''].filter(Boolean).join(' · ') : ''}` : null,
    '',
    `Your receipt online, and a note to us about your chai: ${link}`,
    `Brew it right: ${SITE}/how-to-make-masala-chai/`, '',
    `Questions? sip@godschai.com · ${SITE}/shipping/ · ${SITE}/refunds/`,
    `Payment processed securely by Square · https://squareup.com/ca/en/legal/general/privacy-no-account`,
    `— God's Chai, Saskatoon. Not your average chai.`,
  ].filter((l) => l !== null);
  return { subject, html: harden(html), text: lines.join('\n') };
}
