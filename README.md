# ABC Pharmacy website

A website and admin dashboard for **one** medical store: public stock, licence and pharmacist pages, weekly stock publishing, a QR code, and PDF and Excel reports.

## Run it on this computer

```bash
bash start.sh
```

This starts a private PostgreSQL database, loads demo data the first time, and opens:

- Website: http://localhost:5173
- Admin: http://localhost:5173/admin (sign in with the `SEED_ADMIN_` values in `.env`)

To erase everything and reload the demo data, keep `bash start.sh` running and use:

```bash
npm run db:seed -- --reset
```

Run the tests while the database is running. They use a separate database whose name ends in `_test`.

```bash
npm test
```

If `npm` is not found, run `export PATH="$HOME/.local/node/bin:$PATH"` first.

## Demo data

ABC Pharmacy, its licence, pharmacist, medicines, stock and prices are made up. Each of those records is marked as demo data in the database, and visitors see a red **DEMO DATA** label on every one, plus a banner on every page. Reports and QR files carry the same mark.

- The dashboard cannot create demo data, and cannot turn a demo medicine or price into a real one. Delete them and add your own.
- The profile, licence and pharmacist can be edited into real records. Turning off "This is demo data" is refused while demo wording or a demo file is left.
- **Go Live** in the dashboard removes all demo data with one button, or run `npm run admin -- remove-demo`.
- A live website never shows or publishes demo records.

## Before you go live

1. **Get the signed UP FSDA order and your Drug Inspector's confirmation.** See "Rules" below. The website stays in preview until you record both.
2. **Get your domain.** `abcpharmacy.in` was already registered, and its hosting suspended, when checked on 31 December 2026. If it is not yours, choose another. Do not print a QR code until your address opens your website.
3. Create the hosting: a Node.js 22.18+ server, a PostgreSQL database, and a **private** S3-compatible bucket. Keep all three in India if you can (AWS `ap-south-1` is Mumbai).
4. Set the environment variables from `.env.example`. In production:
   - `NODE_ENV=production`
   - `APP_ORIGIN=https://www.abcpharmacy.in`, or your own domain. If it starts with `www.`, visitors to the address without `www.` are sent there. Point both names at the server.
   - `STORAGE_DRIVER=s3` with the `S3_` values
   - `TRUST_PROXY=1` when one proxy (Render, Railway, Nginx) sits in front. The proxy must pass on the original `Host` header, or sign-in is refused.
   - `SMTP_URL` and `MAIL_FROM` if you want reminder emails
5. Install and build, then create your own admin account:

   ```bash
   npm ci && npm run build && npm run db:migrate
   ```

   ```bash
   npm run admin -- create
   ```

   ```bash
   npm start
   ```

6. Sign in, open **Go Live**, and work down the list. To add your medicines at once, use Medicine Management, "Import from Excel".
7. Press **Go live** when every step is done. You can return to preview at any time.
8. Print the QR poster, scan it with your phone, then display it.
9. Turn on daily database backups with your host, and test restoring one.

The demo data will not load in production, and the server will not start while the demo admin account exists.

Forgotten password: `npm run admin -- reset` on the server.

## How it works

| Part | Where |
|---|---|
| Public pages and dashboard (React, Vite, Tailwind, shadcn-style components) | `client/` |
| API, sign-in, reports, QR (Express) | `server/` |
| Validation, fixed lists and types used by both | `shared/` |
| Database tables, rules and demo data (Prisma) | `prisma/` |
| Tests | `tests/` |

**Stock publishing.** The dashboard edits a working copy. Publishing saves a numbered snapshot, and the public page shows only the latest snapshot. If stock changes between preview and publish, the publish is refused. The database rejects edits and deletions of published versions and of the activity log.

**Private files.** Uploads go to private storage and are always served through the API. A visitor can open a file only while it is the logo, a published pharmacist's photograph, or a licence copy you chose to show. Certificates are never public. Images are re-encoded, which removes location data.

**Tables.** The 11 in the brief, plus `admin_sessions`, which sign-in needs so that sessions can be ended.

## Rules: what is and is not verified

Nothing here claims legal compliance. The website is built around a scanned copy of an order from the Commissioner, Food Safety and Drug Administration, Uttar Pradesh: no. FSDA/2026-27/838, dated 1 October 2026. The copy is on a QR code company's website ([PDF](https://dawaiqr.com/fsda/up-fsda-order-838.pdf)), not a government one, and the department's own website did not open when tried. **Treat it as unconfirmed until your Drug Inspector gives you a copy.** The order itself tells inspectors to do so.

| What that copy says | What this website does |
|---|---|
| Show the pharmacy's name, licence number, licence holder and premises address | Drug licence page |
| Show the pharmacist's name, registration number and photograph | Pharmacist page. Going live needs all three |
| Show stock details every week | Weekly Disclosure, due every 7 days, with reminders |
| Hospital and in-patient pharmacies also show manufacturer, brand, generic name, PTR and PTC | Hospital Pricing, off for a retail store |
| Display the website address at the counter, and offer it by app or QR code | The poster has both |

It does not say these things, so ask:

- From what date it applies. News reports say 1 November 2026 for retail stores and 31 December 2026 for hospital pharmacies.
- Whether exact quantities must be shown. The website shows the status only; one switch in Website Settings adds quantities.
- Whether a website address has to be submitted or approved. **Go Live** has a letter to your Drug Inspector, in English and Hindi, that asks for this.

The site never shows a "government verified" badge. Details are labelled as submitted by the pharmacy unless you record a source, a date and a reference for a check, and even then the page says it is not a government approval.

**Personal data.** The site has no visitor accounts, tracking or contact form. Pharmacist details need a recorded consent date before they can be published. Have a lawyer review the privacy policy against the Digital Personal Data Protection Act, 2023 and its rules before launch.
