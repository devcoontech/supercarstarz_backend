# Supercarstars: project guide

This is the only guide for the whole project. It covers the server, the admin dashboard, the phone app and the website: what each part does, where the code is, how to run it, how to change it and how to put it live.

## Contents

1. [The four parts](#1-the-four-parts)
2. [Where everything is](#2-where-everything-is)
3. [Run it on your computer](#3-run-it-on-your-computer)
4. [Environment variables](#4-environment-variables)
5. [How the business rules work](#5-how-the-business-rules-work)
6. [Making changes](#6-making-changes)
7. [Tests](#7-tests)
8. [Putting it live (Coolify)](#8-putting-it-live-coolify)
9. [Updating, rolling back and fixing problems](#9-updating-rolling-back-and-fixing-problems)
10. [Phone app builds and push notifications](#10-phone-app-builds-and-push-notifications)
11. [The website](#11-the-website)
12. [Security](#12-security)
13. [Still to do](#13-still-to-do)

---

## 1. The four parts

Supercarstars rents supercars by the hour in the UK for birthdays, weddings, photoshoots and other events. The company owns the cars and runs everything from one admin dashboard.

| Folder | What it is | Built with | Used by |
|---|---|---|---|
| `backend/` | The server (API) and the database. Every price, booking and payment is decided here. | Node 24, TypeScript, Fastify, PostgreSQL | The dashboard and the phone app |
| `dashboard/` | The admin website for staff | React, Vite | The company owner |
| `mobile/` | The customer app for iPhone and Android | React Native, Expo | Customers |
| `supercarz-website/` | The public marketing website (one page, no booking) | Next.js | Anyone |

Two more folders hold images, not code: `brand/` (logo files) and `fleet-photos-originals/` (original car photos).

Each of the four code folders is its own git repository. On GitHub the backend is `supercarstarz_backend` and the dashboard is `supercarstarz_dashboard`.

**The golden rule:** the apps never work out prices or payment status themselves. They ask the server. So when something about money or bookings looks wrong, look in `backend/`.

---

## 2. Where everything is

### Server (`backend/`)

```
backend/
  src/
    server.ts          Starts the server and the timers for background jobs
    app.ts             Sets up the server: sign-in checks, security headers, error answers, all routes
    core/              Building blocks used everywhere
      config.ts          Reads environment variables; refuses to start with unsafe settings
      db.ts              Database connection, and tx() for transactions
      errors.ts          Standard errors (not found, forbidden, ...)
      security.ts        Password hashing; encryption for saved secrets
      settings.ts        Business settings stored in the database, with their defaults
      util.ts            Small helpers: audit log, image type check
    lib/               Talking to outside services
      mailer.ts          Sending email (SMTP)
      maps.ts            Address search and road distances (OpenStreetMap or Google)
      storage.ts         Saving uploaded photos (disk, or Supabase if configured)
    modules/           One folder per feature (see the table below)
    scripts/           Commands you run by hand: migrate, seed, email-preview, storage moves
  migrations/          Database changes, one numbered .sql file each, applied in order
  assets/email/        Images used in emails
  test/                Automated tests
  Dockerfile           How the server is packaged for the live server
  docker-compose.yml   A local database for development
  .env.example         Every environment variable, with notes
```

Each feature folder in `src/modules/` holds the logic in plain files (for example `orders.ts`) and the web addresses in files ending `.routes.ts`. Files starting `my-` are for the phone app (signed-in customers). The others are for the dashboard (staff).

| Feature folder | What it does |
|---|---|
| `auth` | Sign in, sign up, forgotten password codes |
| `public` | Anything the app shows without signing in: cars, events, offers, prices |
| `customers` | Customer profiles, staff customer list, account deletion |
| `vehicles` | Cars, their photos, availability blocks, calendar |
| `events` | Event types (birthdays, weddings...) |
| `addons` | Optional extras customers can add |
| `pricing` | The price calculator and price rules |
| `offers` | Discounts and promo codes |
| `bookings` | Creating bookings and orders, status changes, free time slots, extensions, history |
| `self-drive` | Driver details and licence photos for bookings without a chauffeur |
| `drivers` | Staff drivers, their licences, assigning them to bookings |
| `finance` | Totals and balances, extra charges, receipts and PDFs |
| `payments` | Stripe payments and webhooks, cash or card payments recorded by staff, refunds |
| `notifications` | In-app messages, emails, push notifications |
| `reports` | Reports and CSV downloads |
| `settings` | The dashboard Settings page |
| `catalog`, `admin` | Group the staff routes together behind the staff sign-in check |
| `jobs.ts` | Background work: release unpaid holds, send queued emails and pushes, reminders |

### Dashboard (`dashboard/`)

```
dashboard/src/
  main.tsx, App.tsx    Starts the app; sign-in screen and page switching
  styles.css           All styling. Colours are at the top
  components/          Shared pieces: buttons, forms, tables, dialogs, the side menu (Shell.tsx)
  lib/                 api.ts (all calls to the server), format.ts (money and dates), nav.ts (the menu)
  features/            One folder per page: overview, bookings, vehicles, calendar, events, addons,
                       drivers, payments, offers, customers, reports, settings
nginx.conf             Web server settings for the live dashboard, including security headers
```

### Phone app (`mobile/`)

```
mobile/
  App.tsx, index.ts    Starts the app
  app.json, eas.json   App name, icons, permissions and build profiles
  src/
    theme.ts           Colours and fonts
    components/        Shared pieces: buttons, fields, tab bar, map
    lib/               Calls to the server, dates, saving files, phone storage
    navigation/        Which screen shows when
    store/             Signed-in state shared across screens
    data/              The shapes of data the server sends
    features/          One folder per area: onboarding, auth, cars, booking (checkout), bookings,
                       payments, maps, notifications, profile, account
  scripts/embed-leaflet.mjs   Run after changing the map library version
```

A file ending `.web.tsx` is the browser version of the file next to it.

### Website (`supercarz-website/`)

All wording, prices, FAQs and contact details are in `lib/site.ts`. Page sections are in `components/` (one file per section). The page itself is `app/page.tsx`.

---

## 3. Run it on your computer

You need Node.js 20.19 or newer and Docker Desktop.

**1. Server and database**

```powershell
cd backend
docker compose up -d
copy .env.example .env
```

Open `.env` and set `JWT_SECRET` and `SETTINGS_ENCRYPTION_KEY` to long random values (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), and set `SEED_OWNER_PASSWORD`. Leave `DATABASE_URL` pointing at `127.0.0.1:5440`.

> **Never put the live database address in your local `.env`.** If you do, `npm run dev` runs a second copy of the background jobs on live data. It can release customers' held cars and send or skip their emails.

```powershell
docker exec supercarstars-postgres psql -U supercars -c "create database supercars_test;"
npm install
npm run migrate
npm run seed -- --demo
npm run dev
```

The server runs at http://localhost:4000. `--demo` adds sample cars. Without an email server set up, emails (including password reset codes) are printed in this window instead of sent.

**2. Dashboard**

```powershell
cd dashboard
copy .env.example .env
npm install
npm run dev
```

Open http://localhost:5173 and sign in with `SEED_OWNER_EMAIL` and `SEED_OWNER_PASSWORD` from `backend/.env`.

**3. Phone app**

```powershell
cd mobile
copy .env.example .env
npm install
npx expo start
```

Scan the QR code with the Expo Go app, or press `w` to open it in a browser. On a real phone, set `EXPO_PUBLIC_API_URL` in `mobile/.env` to your computer's network address (for example `http://192.168.1.20:4000`), not `localhost`. Card payments only work in a phone build, not in the browser.

**4. Website**

```powershell
cd supercarz-website
npm install
npm run dev
```

---

## 4. Environment variables

Server (`backend/.env` locally; Coolify's Environment Variables screen when live). `.env.example` lists them all with notes.

| Variable | What it's for |
|---|---|
| `NODE_ENV` | `production` on the live server, `development` on your computer |
| `PORT` | Usually `4000` |
| `DATABASE_URL` | The database address |
| `TEST_DATABASE_URL` | A separate database for tests. Its name must contain `_test` |
| `JWT_SECRET` | Signs sign-in tokens. At least 32 random characters. Changing it signs everyone out |
| `SETTINGS_ENCRYPTION_KEY` | Encrypts the Stripe, email and Google keys saved in Settings. **Never change it** once set, or those keys can't be read |
| `CORS_ORIGINS` | Which websites may call the server (the dashboard's address) |
| `TRUST_PROXY` | `1` on the live server (one proxy in front). Needed for the sign-in attempt limits to work |
| `PUBLIC_API_URL` | The server's public address, used in image links |
| `UPLOAD_DIR` | Folder for public photos (cars, events, logo) |
| `PRIVATE_UPLOAD_DIR` | Folder for licence photos. Never served publicly; must not be inside `UPLOAD_DIR` |
| `SMTP_URL`, `MAIL_FROM` | Optional. Email can also be set up in the dashboard |
| `CRON_SECRET` | Optional. Turns on `/internal/run-jobs` for an outside scheduler |
| `EXPO_ACCESS_TOKEN` | Optional. Only if "enhanced push security" is on in Expo |
| `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD` | Only for creating the first owner account |
| `SUPABASE_*` | Only for the old Supabase setup. Leave empty |

The server **refuses to start** on the live server if `JWT_SECRET` or `SETTINGS_ENCRYPTION_KEY` is short or a placeholder, or if the licence photo folder is inside the public folder. The error message names the variable to fix.

Dashboard: `VITE_API_URL`, the server's address. It is fixed when the dashboard is built, so changing it means building the dashboard again.

Phone app: `EXPO_PUBLIC_API_URL`, the server's address. Optional: `EXPO_PUBLIC_TILE_URL` for a paid map tile service.

Stripe keys, the email server and Google Maps keys are entered in the dashboard under **Settings**, not in files.

---

## 5. How the business rules work

### Money and time

- All money is stored as whole pence (£12.50 is `1250`). Currency is GBP.
- All times are stored with their time zone. The business runs on UK time (`Europe/London`). Customers pick a date and a start time in UK time.
- Booking references look like `SCS-50001`.

### A booking's life

```
pending --approve--> awaiting_payment --paid--> confirmed --> driver_assigned --> in_progress --> completed
   |   \--reject--> rejected
   \---> cancelled (from most steps)          also: cancellation_requested, payment_failed
```

- Settings decides whether new bookings need staff approval first (`pending`) or go straight to payment (`awaiting_payment`).
- An unpaid booking holds the car for a limited time (Settings, Booking rules). A job runs every minute and releases holds that ran out.
- Changing a booking's status **never** marks money as received. Only a real payment does.
- Customers can cancel unpaid bookings themselves. Paid ones become `cancellation_requested` and staff handle the refund. The dashboard suggests a refund from the cancellation policy (Settings, Booking rules), judged at the time the customer asked, not when staff open it. Staff can change the amount.
- Every change is written to the booking's history. Staff changes to prices, cars and settings go in the audit log.

### No double booking

- Every booking keeps a preparation gap (default 1 hour) free before and after it for cleaning and handover. A 10:00 to 12:00 booking blocks 09:00 to 13:00.
- The database itself refuses two bookings for the same car at the same time, even if the code had a bug. The same goes for drivers.
- Staff can block a car for maintenance under Fleet.

### How prices are worked out

The price calculator is in `src/modules/pricing/pricing.ts`. In order:

1. **Hire charge.** The most specific price rule wins: a rule for this car and this event, then this car, then this event, then the car's hourly price. Packages (for example "3 hours for £X") apply when the booking is long enough.
2. **Special dates** can multiply the price (one multiplier at most).
3. **Add** the driver charge (if "with driver"), add-ons and any showroom collection fee.
4. **Take off** any offer or promo code.
5. **Add** VAT if it's turned on.

That is the quoted price. **Delivery is not included.** The customer sees an estimate (£4.35 a mile by default); staff confirm the real delivery charge on the booking, and only then is it added.

A copy of the full price breakdown is saved on every booking. Changing prices later never changes existing bookings.

### Totals, payments and receipts

`src/modules/finance/finance.ts` is the one place that works out totals and balances. Every screen and receipt uses it.

- **Total** = quoted price + confirmed extra charges (delivery, adjustments; credits are negative).
- **Paid** = successful payments minus refunds.
- **Balance due** = total minus paid, never below zero.
- Payment status (unpaid, deposit paid, paid, refunded...) is always worked out from the payments, never typed in.
- **Card payments** are only marked as paid when Stripe confirms it to the server (the webhook), never because the app says so.
- **Cash or card-machine payments** are recorded by staff. They can't be more than what's owed, and a double click records them once.
- Only the owner, administrators and finance managers can record payments, refund or change charges, see the Payments list and its CSV, or run reports with money in them. Other staff can only run the Popular events and Driver workload reports.
- Payments and receipts can never be edited or deleted; the database blocks it. Mistakes are fixed with a new adjustment or refund.
- Every payment, refund and charge change gets its own numbered receipt (`DEP-`, `RCT-`, `RFD-`, `ADJ-`, `CRN-`).

### Self-drive bookings

When a customer books without a driver, they give the driver's details and a photo of their driving licence. Staff approve or reject these on the booking. The minimum age, years with a licence and maximum penalty points are in Settings. Licence photos are private: only the owner, administrators and driver coordinators can see them, and every view is logged.

### Customer reviews

Once a booking is completed, the customer can rate it (1 to 5 stars, with an optional comment) in the app, once per booking. Staff see each new review under **Reviews** in the dashboard and choose **Show** or **Hide**. Only shown reviews appear in the app (home page and each car's page) and on the website, under the customer's first name and initial. Deleting an account deletes that customer's reviews.

### Messages to customers

In-app notifications, emails and push notifications are queued in the same step as the booking change and sent by a background job. If email is down, the booking still goes through, and the email is retried. SMS is not built.

### Staff roles

Today only the owner account exists. The code already knows these roles for later: administrator, booking manager, fleet manager, driver coordinator and finance manager. Settings can only be changed by the owner. Every staff member can change their own password with the key button next to Sign out; this signs out their other devices.

---

## 6. Making changes

**Change a page in the dashboard.** Find its folder in `dashboard/src/features/`. Server calls go through `api()` in `dashboard/src/lib/api.ts`.

**Add a new server address (endpoint).** Add it to the right `*.routes.ts` file in `backend/src/modules/<feature>/`. Check the input with `zod` like the routes around it. Routes in a staff file are automatically staff-only, and routes in a `my-*` file are customer-only. The test `test/route-auth.test.ts` checks every route for this automatically, so run the tests.

**Change the database.** Never edit an old migration. Add a new file in `backend/migrations/` with the next number (for example `021_what_it_does.sql`). It runs automatically when the server starts. Write it so running it twice is harmless (`IF NOT EXISTS`), and never delete data in it.

**Add a business setting.** Add it with its default to `DEFAULT_SETTINGS` in `backend/src/core/settings.ts`, add a check for its value in `backend/src/modules/settings/settings.routes.ts`, then add the field to the right tab in `dashboard/src/features/settings/`.

**Change an email.** The wording is in `backend/src/modules/notifications/emails.ts` and the shared layout is in `layout.ts`. Run `npm run email:preview` in `backend/` to write every email as an HTML file into `backend/email-previews/`, then open them in a browser.

**Change a price rule.** Prices are managed in the dashboard under Pricing. Only change `pricing.ts` to change *how* prices are calculated, and add a test in `test/pricing.test.ts`.

**Change the app's look.** Colours and fonts are in `mobile/src/theme.ts` and at the top of `dashboard/src/styles.css`.

**Change the website text.** Edit `supercarz-website/lib/site.ts`.

**Before you push**, run the tests (next section) and build:

```powershell
cd backend; npm test; npm run build
cd ..\dashboard; npm run build
```

---

## 7. Tests

The server has about 205 automated tests in `backend/test/`. They cover bookings, prices, payments, receipts, refunds, self-drive, emails, push notifications and security. One test (`route-auth.test.ts`) checks every server address: staff addresses must refuse customers and anonymous users, customer addresses must refuse staff, and bad input must never crash the server.

```powershell
cd backend
npm test
```

Tests need `TEST_DATABASE_URL` in `backend/.env`. They wipe that database each time, so they refuse to run unless its name contains `_test`. Tests are never sent to the live server.

The website has browser tests (`npm test` in `supercarz-website/`; the first time, run `npx playwright install chromium`). The dashboard and phone app have no automated tests; check them by hand.

---

## 8. Putting it live (Coolify)

The live server is a Hostinger VPS running Coolify, which builds and runs each part from GitHub and handles HTTPS.

| Part | Source | Port | Address |
|---|---|---|---|
| Database | Coolify PostgreSQL 17 | 5432 (private) | none |
| Server | `backend` repo, Dockerfile | 4000 | `https://api.supercarstars.com` |
| Dashboard | `dashboard` repo, Dockerfile | 80 | `https://admin.supercarstars.com` |

These are the steps for setting it up from scratch. Coolify's menu names can differ a little between versions.

**Step 1: Coolify's own address.** In GoDaddy add an A record: name `coolify`, value `193.160.119.12`. When `nslookup coolify.supercarstars.com` shows that address, set it under Coolify **Settings > General > URL** as `https://coolify.supercarstars.com`, and use that address from then on.

**Step 2: Project and GitHub.** Create a project `Supercarstars` (environment `production`). Under **Sources > New source > GitHub App**, connect GitHub with the webhook address `https://coolify.supercarstars.com`, and give it access to `supercarstarz_backend` and `supercarstarz_dashboard`.

**Step 3: Database.** **+ New > PostgreSQL**, choose **PostgreSQL 17** (`postgres:17-alpine`), name it `supercars-db`, leave the public port off, start it. Copy its **Postgres URL (internal)** for the next step.

**Step 4: Server.** **+ New > Private Repository (with GitHub App)**, choose `supercarstarz_backend`, then:

| Setting | Value |
|---|---|
| Branch | `main` |
| Build Pack | Dockerfile |
| Base Directory / Dockerfile | `/` and `/Dockerfile` |
| Ports Exposes | `4000` |
| Ports Mappings | empty (otherwise the server skips the proxy) |
| Domain | `https://api.supercarstars.com` |
| Advanced > Build arguments | Managed manually in Dockerfile (keeps secrets out of the image) |
| Auto deploy | Deploy on push |

Add two **Persistent Storage** volumes, or every deploy loses uploaded photos: `supercars-uploads` at `/app/uploads`, and `supercars-private-uploads` at `/app/private-uploads`.

Add these environment variables, with **Available during build** turned off:

```ini
NODE_ENV=production
PORT=4000
DATABASE_URL=<Postgres URL (internal) from step 3>
DATABASE_SSL=false
JWT_SECRET=<openssl rand -hex 32>
SETTINGS_ENCRYPTION_KEY=<the same value as before; never a new one once secrets are saved>
CORS_ORIGINS=https://admin.supercarstars.com
TRUST_PROXY=1
PUBLIC_API_URL=https://api.supercarstars.com
UPLOAD_DIR=/app/uploads
PRIVATE_UPLOAD_DIR=/app/private-uploads
```

Leave Coolify's Healthcheck page alone (the image has its own). Deploy. Database changes run automatically at start. Check that `https://api.supercarstars.com/health` answers `{"ok":true}`.

**Step 5: Dashboard.** Another Private Repository resource with `supercarstarz_dashboard`: branch `main`, Dockerfile, Ports Exposes `80`, domain `https://admin.supercarstars.com`. Add one variable, **with** Available during build turned on: `VITE_API_URL=https://api.supercarstars.com`. Deploy.

**Step 6: First owner account.** On a new, empty database: add `SEED_OWNER_EMAIL` and `SEED_OWNER_PASSWORD` to the server's variables, redeploy, run `node dist/scripts/seed.js` in its Terminal, then remove both variables. Never use `--demo` on the live server.

(If you're moving existing data from the old Supabase system instead, the old copy-across steps are in the git history of this file. That copy wipes the new database first, so never do it after going live.)

**Step 7: Finish the settings and check.**

1. Sign in at `https://admin.supercarstars.com`. Open a car and a driver to check photos load.
2. **Settings, Email (SMTP):** test the connection and send a test email.
3. **Stripe:** in test mode first, add the webhook `https://api.supercarstars.com/api/webhooks/stripe` with the events `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`, `refund.created`, `refund.updated`. Save its signing secret under **Settings, Payments and Stripe**. Without it, paid bookings never show as paid.
4. In the business settings, set the dashboard address to `https://admin.supercarstars.com` so links in owner emails work.
5. Check the sign-in limit works. On the server this should print `401` several times, then `429`:

```bash
for i in $(seq 1 12); do curl -s -o /dev/null -w "%{http_code} " -H 'content-type: application/json' -H "X-Forwarded-For: 9.9.9.$i" -d '{"email":"nobody@example.com","password":"wrong-password"}' https://api.supercarstars.com/api/auth/staff/login; done; echo
```

6. Check the server can only be reached through the proxy. From your PC this should time out:

```powershell
curl.exe -m 5 http://193.160.119.12:4000/health
```

7. Check the security headers: `curl.exe -sI https://api.supercarstars.com/health` should show `x-frame-options: DENY`, and `curl.exe -sI https://admin.supercarstars.com/` should show `content-security-policy`. Also add `Strict-Transport-Security: max-age=31536000` for both addresses in Coolify's proxy settings if it isn't already sent.

**Step 8: Backups.**

1. Database: `supercars-db` > **Backups > + Add**, daily, keep 14 days.
2. Photos: server > **Backups > Storage backups**, daily, for both volumes.
3. Off the server: add S3-compatible storage under **S3 storage** and turn it on for both, or the backups only live on the same machine. They contain customer data and licence photos, so keep them private.
4. Test a restore once: database **Backups > Import backup**. Photo backups have to be restored by hand.

**Step 9: Lock the server down.**

1. In the Hostinger firewall remove the rules for ports `8000`, `6001` and `6002`, then check Coolify still works.
2. Turn off password logins for SSH. First check key login works from a second window: `ssh -i "$env:USERPROFILE\.ssh\supercars_vps" root@193.160.119.12`. Only then, on the server:

```bash
echo "PasswordAuthentication no" > /etc/ssh/sshd_config.d/00-no-password.conf && sshd -t && systemctl reload ssh
```

If you're ever locked out, the Hostinger **Web console** still works.

---

## 9. Updating, rolling back and fixing problems

**Updating.** Push to `main` in the `backend` or `dashboard` repo and Coolify builds and deploys it. Database changes run automatically. If the new version fails to start or fails its health check, Coolify keeps the old one running. Before a big change, take a manual database backup (`supercars-db` > Backups > Backup now). For anything risky, deploy the branch to a separate staging app with its own database first.

**Rolling back.** In Coolify, open the app, go to **Deployments**, pick the previous one and **Redeploy**. Or undo the change in git (`git revert <commit>`) and push. Database changes only ever add things, so older code still works with a newer database. Restoring a database backup is a last resort: it loses everything since the backup.

| Problem | Likely cause |
|---|---|
| Server build fails | Read the deployment log in Coolify; check the build arguments setting in step 4 |
| Server keeps restarting, log says "Refusing to start" | A variable is unsafe or missing; the message names it |
| Server keeps restarting, other error | Wrong `DATABASE_URL` or a missing variable |
| `No available server` or `503` | The container isn't healthy yet, or Ports Exposes is wrong |
| Certificate error | DNS isn't pointing at the server, or port 80 is blocked |
| Dashboard shows a network or CORS error | Check `CORS_ORIGINS`. If `VITE_API_URL` changed, redeploy the dashboard |
| Dashboard is blank | Open the browser console. A "Content Security Policy" error means `nginx.conf` is blocking something; the server address must be `https` |
| Stripe or email settings stop working | `SETTINGS_ENCRYPTION_KEY` was changed |
| Photos disappear after a deploy | The Persistent Storage volumes are missing |
| Paid bookings don't show as paid | Stripe webhook missing, or its signing secret not saved in Settings |
| No push notifications | See "Checking pushes" below |

---

## 10. Phone app builds and push notifications

The live server must be running first, because the app talks to `https://api.supercarstars.com`. Run these in `mobile/`.

```powershell
npx expo install --fix
eas login
eas build --profile preview --platform android
```

That gives you an Android test app with an install link. iPhone test builds need a paid Apple Developer account and each test phone registered first (`eas device:create`), then `eas build --profile preview --platform ios`. Test a booking with Stripe's test card `4242 4242 4242 4242` and check it shows as paid in the dashboard.

For the app stores, use `--profile production`, then `eas submit`.

**Links the store listings ask for** (both served by the server and filled in from Settings, Business details):

- Privacy policy: `https://api.supercarstars.com/api/public/privacy` (wording in `backend/src/modules/public/pages.ts`; keep it in step with what the app collects). The app links to it automatically unless you enter your own policy link in Settings.
- Account deletion: `https://api.supercarstars.com/api/public/account-deletion`

**Push notifications.**

- Android: create a Firebase project with an Android app named `com.supercarstars.app`. Put its `google-services.json` in `mobile/` (it's already linked in `app.json`). In Firebase, **Project settings > Service accounts > Generate new private key**; keep that file secret and out of git. Upload it with `eas credentials --platform android` (choose the FCM V1 push key).
- iPhone: the first iOS build offers to create the push key; say yes. Or use `eas credentials --platform ios`.
- Make new app builds after setting this up. Pushes don't work in Expo Go on Android.

**Checking pushes**, on the server: `sent` means Expo accepted it; an error such as `InvalidCredentials` appears about 15 minutes later if Google or Apple refused it.

```bash
DB=$(docker ps --format '{{.Names}} {{.Image}}' | awk '/postgres:17/{print $1}')
docker exec "$DB" psql -U postgres -d postgres -c "select created_at, title, status, attempts, last_error from push_outbox order by created_at desc limit 15"
```

---

## 11. The website

A one-page Next.js site. Booking happens in the app, not here. All wording, events, services, FAQs, store links and contact details are in `lib/site.ts`; an empty contact value hides that line.

**Launch checklist.** The site stays hidden from search engines until `launched` in `lib/site.ts` is `true`. Before turning it on:

- [ ] Replace the dummy store links in `site.stores`
- [ ] Confirm the events, services, add-ons and FAQs
- [ ] Add contact details, city and social links
- [ ] Decide whether the safety promises need their own section
- [ ] Confirm whether "fully insured" can be said
- [ ] Replace the sample photos in `public/images/events` and `public/images/gallery`, then remove `galleryNote`
- [ ] Confirm the domain in `site.url`
- [ ] Run Lighthouse on the live site; aim for 90+ on mobile

To show customer reviews on the website, set `REVIEWS_API_URL` on the website to this server's address (for example `https://api.supercarstars.com`).

---

## 12. Security

What protects the system today:

- Passwords are hashed (scrypt). Sign-in tokens last 12 hours. Staff accounts are checked on every request, so switching one off or changing its password works at once.
- Every staff address needs a staff sign-in and every customer address needs that customer's own sign-in. A customer can only ever see their own bookings, payments and receipts. This is tested automatically on every address.
- Sign-in, password reset, price quotes and address search are limited per visitor, to stop guessing and abuse. Password reset codes stop working after 10 wrong guesses a day.
- Stripe, email and Google keys are encrypted in the database and never shown again after saving (only the last 4 characters).
- Uploaded photos are checked to really be images. Licence photos are kept private, only for licence roles, and every view is logged.
- All database queries are written safely (no text pasted into SQL). CSV downloads are protected against spreadsheet formula tricks.
- The server and dashboard send security headers that stop other sites framing them and limit what scripts can run.
- Two security reviews and a full QA audit were done (October and December 2026). Every issue found was fixed and has a test so it can't come back.

**Rules to keep it that way:**

- Never commit `.env` files, Firebase service account keys or any password. `.env` is already ignored by git.
- Keep live passwords and database addresses only in Coolify.
- Never change `SETTINGS_ENCRYPTION_KEY` once set.
- Use Stripe test mode until everything has been checked end to end.
- Run `npm audit` in `backend/` and `dashboard/` now and then, and update packages as their own change.

Smaller known points, accepted for now: sign-up says when an email is already registered; staff sign-in has no second factor (MFA) yet; promo code errors say why a code didn't work; the attempt limits are kept in the server's memory (fine for one server, but move them to Redis if you ever run two).

---

## 13. Still to do

- Run a real Stripe test-mode payment, refund and webhook on the live setup before taking card payments.
- Check the dashboard on a phone and in Safari, including printing a receipt.
- Card payments in the browser version of the app are not built (phones only). SMS is not built. Reviews are not built.
- Delete licence photos that were uploaded but never used on a booking (for example after 30 days).
- Refunds or disputes made directly in the Stripe dashboard are not copied back. Do refunds from the admin dashboard.
- Before the app stores: switch Stripe to live keys and a live webhook, clear test bookings and customers, replace the placeholder car photos, and set the privacy policy link in Settings.
- Update packages after launch: small updates for the server packages, and the bigger Vite 8 update for the dashboard when things are quiet.
