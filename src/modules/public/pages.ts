import type { Settings } from '../../core/settings.js';

/*
 * Public web pages the app stores ask for: the privacy policy and how to delete an account. Served by the API so they
 * are always online, and filled in from Settings > Business details (name, address, support email), so they never
 * need editing here when those change. Keep the privacy policy in step with what the app and server really collect.
 */

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>body{font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:720px;margin:0 auto;padding:32px 20px;color:#15161a;line-height:1.6}
h1{font-size:28px;margin-bottom:4px}h2{font-size:19px;margin-top:32px}li{margin:6px 0}.muted{color:#5b5e66}.box{background:#fff8e1;border:1px solid #f0d27a;border-radius:10px;padding:14px 16px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#f6f6f6}</style></head><body>${body}</body></html>`;
}

/** The business's name and contact details from Settings. */
function business(s: Settings) {
  const name = s['company.name'] || 'Supercarstars';
  const email = s['company.supportEmail'].trim();
  const contact = email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : 'our support team (contact details are in the app)';
  return { name: esc(name), email, contact };
}

/** How to delete an account, in the app or without it (Google Play asks for this as a web link). */
export function accountDeletionPage(s: Settings) {
  const { name, email } = business(s);
  const contact = email ? `<a href="mailto:${esc(email)}?subject=Delete%20my%20account">${esc(email)}</a>` : 'our support team';
  return page(`Delete your ${name} account`, `
<h1>Delete your ${name} account</h1>
<h2>In the app (quickest)</h2>
<ol><li>Open the ${name} app and sign in.</li><li>Go to <b>Profile</b>, then <b>Delete account</b>.</li><li>Enter your password to confirm. Your account is deleted straight away.</li></ol>
<h2>Without the app</h2>
<p>Email ${contact} from the email address on your account and ask us to delete it. We'll confirm within 30 days.</p>
<h2>What is deleted, and what is kept</h2>
<ul><li><b>Deleted:</b> your name, email address, phone number, postcode and city, your password, notes and occasion details you added to bookings, self-drive driver details and driving licence photos, your notifications and the phones registered for notifications.</li>
<li><b>Kept, without your name or contact details:</b> booking, payment and receipt records, because UK law requires businesses to keep financial records (usually for 6 years).</li></ul>
<p class="box">If you have a booking that is still to come or under way, cancel it or wait until it has finished before deleting your account.</p>`);
}

/** The privacy policy (UK GDPR). Linked from the app and from both app store listings. */
export function privacyPage(s: Settings, deletionUrl: string) {
  const { name, contact } = business(s);
  const address = s['company.address'].trim();
  const reg = s['company.registrationNumber'].trim();
  const who = `${name}${s['company.type'].trim() ? ` (${esc(s['company.type'].trim())})` : ''}${reg ? `, company number ${esc(reg)}` : ''}${address ? `, ${esc(address)}` : ''}`;
  return page(`${name} privacy policy`, `
<h1>Privacy policy</h1>
<p class="muted">Last updated 1 December 2026</p>

<p>This policy explains what personal information ${name} collects when you use our app and book with us, why we need it, who we share it with and your rights. In this policy "we" means ${who}. We are the controller of your personal data under UK data protection law (UK GDPR and the Data Protection Act 2018).</p>
<p>Questions, or want to use your rights? Contact ${contact}.</p>

<h2>What we collect</h2>
<table>
<tr><th>Information</th><th>When</th></tr>
<tr><td>Your name, email address and password (stored only in scrambled, hashed form). Optionally your phone number, postcode and town.</td><td>When you create an account or update your profile</td></tr>
<tr><td>Booking details: the car, date and time, the occasion, how many children are coming, your notes, delivery or pick-up and drop-off addresses with the map point you set, and the choices you tick at checkout (terms, parent or guardian confirmation, and whether photos may be used for marketing)</td><td>When you book</td></tr>
<tr><td>Self-drive driver details: full name, date of birth, email, phone, home address, driving licence number, issue and expiry dates, DVLA check code, penalty points, any convictions or endorsements you declare, and photos of the front and back of the driving licence</td><td>Only when you book a car without a chauffeur</td></tr>
<tr><td>Payment records: amounts, dates and receipts. Card details are entered into Stripe's secure form and never reach us.</td><td>When you pay</td></tr>
<tr><td>Your phone's location</td><td>Only when you tap "use my location" on the map, to place the pin. It is not tracked in the background.</td></tr>
<tr><td>A notification token for your phone</td><td>If you allow notifications, so we can send booking updates</td></tr>
<tr><td>Messages and notes about your bookings, and the history of changes to them</td><td>When you or our staff update a booking</td></tr>
<tr><td>Technical information such as your IP address, kept in our server logs for security</td><td>When the app talks to our servers</td></tr>
</table>
<p>If you give us someone else's details as the self-drive driver, please make sure they have seen this policy.</p>
<p>We do not use advertising, tracking or analytics tools, and we do not sell your information.</p>

<h2>Why we use it, and our legal reasons</h2>
<ul>
<li><b>To provide your booking</b> (taking the booking, delivering the car, sending confirmations, receipts and reminders, and handling cancellations and refunds). Legal reason: to carry out our contract with you.</li>
<li><b>To check self-drive drivers</b> against our rules on age, years with a full licence, penalty points and declared convictions, so we only hand cars to drivers we can safely accept. The app checks the basic rules automatically when you book, and our staff review every application before the car is handed over. If you disagree with a decision, contact us and a person will look at it again. Legal reason: to carry out our contract with you, and, for information about convictions, because it is needed to assess the risk of hiring the car as permitted by the Data Protection Act 2018.</li>
<li><b>To keep financial records</b> such as payments, refunds and receipts. Legal reason: legal obligation (UK tax and accounting law).</li>
<li><b>To keep our service and your account secure</b> (for example limiting repeated sign-in attempts and logging staff access to licence photos). Legal reason: our legitimate interest in preventing fraud and misuse.</li>
<li><b>To use photos from your event for marketing</b>, only if you ticked that option for that booking. Legal reason: your consent, which you can withdraw at any time.</li>
<li><b>To use your location</b>, only when you ask the app to. Legal reason: your consent, given through your phone's permission prompt.</li>
</ul>

<h2>Children</h2>
<p>Our experiences are often for children, but bookings are made by adults. The app is for people aged 18 or over. We only ask how many children are coming and the occasion. We don't ask for children's names or photos, and a parent or guardian confirms the booking.</p>

<h2>Who we share it with</h2>
<ul>
<li><b>Stripe</b>, to take card payments and refunds.</li>
<li><b>Apple, Google and Expo</b>, to deliver push notifications to your phone.</li>
<li><b>Our email provider</b>, to send booking emails.</li>
<li><b>Map providers</b> (OpenStreetMap services, or Google Maps), to show maps, find addresses and measure driving distances. They receive the addresses or map points being looked up.</li>
<li><b>Our hosting provider</b>, which runs the servers that store your information.</li>
<li><b>Our staff</b>, only as far as their job needs. Driving licence details are limited to senior staff, and every view of a licence photo is recorded.</li>
<li><b>Authorities</b>, such as the police or insurers, only where the law requires it or to deal with an accident, damage or a claim.</li>
</ul>
<p>Some of these providers process information outside the UK. Where they do, they protect it with safeguards recognised by UK law, such as approved contract terms.</p>

<h2>How long we keep it</h2>
<ul>
<li>Your account and profile: until you delete your account.</li>
<li>Self-drive driver details and licence photos: until you delete your account, at which point they are erased completely.</li>
<li>Booking, payment and receipt records: for as long as UK tax and accounting law requires (at least 6 years). If you delete your account these are kept without your name or contact details.</li>
<li>Password reset codes expire after 15 minutes.</li>
</ul>

<h2>Your rights</h2>
<p>You can ask us to: give you a copy of your information; correct it; delete it; restrict or object to how we use it; or send it to you in a portable format. Where we rely on your consent, you can withdraw it at any time. We'll reply within one month. To use any of these rights, contact ${contact}.</p>
<p>You can delete your account yourself at any time in the app (Profile, then Delete account), or by following <a href="${esc(deletionUrl)}">these steps</a>.</p>
<p>If you're unhappy with how we handle your information, please tell us first. You also have the right to complain to the Information Commissioner's Office (ICO): <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</a>, 0303 123 1113.</p>

<h2>Security</h2>
<p>Information is sent over encrypted connections (HTTPS). Passwords are stored in hashed form, payment provider keys are encrypted, your sign-in is kept in your phone's secure storage, and driving licence photos are kept in private storage that is never publicly accessible.</p>

<h2>On your phone</h2>
<p>The app stores your sign-in, the cars you save and whether you've seen the welcome screens. It does not use cookies or advertising identifiers.</p>

<h2>Changes to this policy</h2>
<p>If we make important changes, we'll update the date at the top and tell you in the app or by email.</p>`);
}
