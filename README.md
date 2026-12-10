# EHR-BD

Connected health portal for patients, doctors, pharmacists and administrators. It covers appointments, clinical records, vaccinations, e-prescriptions, pharmacy dispensing and inventory, staff verification and an audit trail.

- **Backend:** Laravel 12 REST API, versioned under `/api/v1`, authenticated with Laravel Sanctum.
- **Frontend:** React 19 + TypeScript single-page app in `resources/js`, built with Vite and Tailwind CSS v4.
- **Database:** MySQL (XAMPP). The test suite runs on in-memory SQLite.

## Setup

```bash
composer install
cp .env.example .env            # then check DB_* (defaults: mysql, ehr_bd, root, no password)
php artisan key:generate
# create the database once:  CREATE DATABASE ehr_bd CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
php artisan migrate --seed      # --seed adds fictional demo accounts (local/testing only)
npm install
composer run dev                # Laravel on http://localhost:8010 + Vite + queue + logs
```

Open **http://localhost:8010** (`composer run dev`) or whatever address `php artisan serve` prints. The SPA is same-origin with the API, so Sanctum trusts the app's own host on any port. `SANCTUM_STATEFUL_DOMAINS` only needs extra front-ends hosted elsewhere. `FRONTEND_URL` is used for password-reset links.

For a production build of the front end, run `npm run build`.

### Bangladesh drug database

```bash
php artisan drugs:import                # ~21,300 registered medicines: brand, generic, strength, form, manufacturer
php artisan pharmacy:import-catalogue   # copy them into the pharmacy catalogue with zero stock
```

`pharmacy:import-catalogue` adds every product to the pharmacy catalogue with no stock and MRP 0.00. Products the pharmacy already has are skipped, so it is safe to run again. Stock arrives only through **Purchases → Receive stock**. A product's first delivery must state its MRP, which becomes its catalogue price. Products that were never stocked do not count as "out of stock" and raise no alerts. Common OTC generics (paracetamol, ORS, antihistamines, vitamins, antacids, antiseptics) are marked OTC. Everything else is prescription-only until the pharmacist changes it.

Downloads the dataset once (about 2 MB), checks it against its published SHA-256, and loads it into `drug_products`. Running it again updates rows in place without creating duplicates. Use `--file=path.csv` to import a local copy. The list powers medicine autocomplete on prescriptions and "Add medicine" in the pharmacy. It is a reference list, not stock.

Data: Rahman & Khan (2024), *Medicinal Products in Bangladesh: A Dataset of Generic and Brand Names, Dosage Strengths, and Manufacturers*, Mendeley Data, v1, [doi:10.17632/zhtvkny53n.1](https://doi.org/10.17632/zhtvkny53n.1). Licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app trims whitespace, merges duplicates and maps dosage forms. Credit is shown wherever the data appears.

### Demo accounts (fictional, password `password`)

| Role | Email |
|---|---|
| Administrator | admin@example.test |
| Doctor | doctor@example.test, doctor2@example.test |
| Pharmacist | pharmacy@example.test |
| Lab technician | lab@example.test |
| Patient | patient@example.test … patient5@example.test |

## Tests & code style

```bash
php artisan test         # feature + unit tests (API rules and permissions)
vendor/bin/pint          # PHP code style
npx tsc --noEmit         # front-end type check
```

## Architecture

| Layer | Location | Responsibility |
|---|---|---|
| Routes | `routes/api.php` | `/api/v1` only. `routes/web.php` serves the SPA shell for every other path |
| Controllers | `app/Http/Controllers/Api/V1` | Thin: authorize, call an Action or query, return a Resource |
| Form Requests | `app/Http/Requests` | Validation, plus authorization where it depends on input |
| Actions | `app/Actions` | Business rules: booking, status changes, dispensing, staff review, registration |
| Policies / Gates | `app/Policies`, `AppServiceProvider` | Who may read or write what (see below) |
| Resources | `app/Http/Resources` | The JSON contract shared by web and mobile clients |
| Models / Enums | `app/Models`, `app/Enums` | UUID keys, casts, relations, role and status enums |
| Audit | `app/Observers/AuditObserver.php` | Logs writes to medical records, prescriptions and vaccinations |
| SPA | `resources/js` | `pages/*` per portal, `hooks/queries.ts` (API hooks), `auth/AuthProvider.tsx` |

### Access rules

- Public registration creates a **patient**. Doctor and pharmacy access is requested from the profile page and approved by an administrator.
- A patient's medical data can be read by the patient, by administrators, and by doctors with a **care assignment**. A care assignment is created when the doctor confirms or completes an appointment, or when an administrator assigns the doctor.
- Only a patient's assigned doctors can add records, vaccinations and prescriptions.
- Patients can only cancel appointments. Completed or cancelled appointments are locked. A doctor's time slot cannot be double-booked.
- **Validity:** prescriptions and test reports are valid for 3 months (`EHR_VALIDITY_MONTHS`), through the end of the expiry day in `CLINIC_TIMEZONE`. Expired items stay visible, marked "Expired — 3 months over".
- **Pharmacy codes:** every prescription has a code such as `RX-7K3P9Q`. Only the patient and the issuing doctor see it, and the patient shows it (with a QR code) at the pharmacy.
- **Dispensing:** only by that code. It is refused (`409`) when the prescription is expired or already dispensed. The pharmacy queues are view-only.
- **Test reports:** doctors add them for their patients. Each has an optional PDF/JPG/PNG file (max 10 MB, stored privately and served only through an authorised, audited endpoint) and/or typed results. New clinical notes can no longer use the "Lab result" kind.
- **Body map:** records and reports can be tagged with one of 46 body parts (29 bones, 17 organs, named in Bangla and English). Patients see them highlighted on the skeleton-and-organs figure on their dashboard.

## API overview (`/api/v1`)

**Authentication**

| Client | How |
|---|---|
| Web SPA | `GET /sanctum/csrf-cookie`, then `POST /auth/login` (session cookie) |
| Mobile | `POST /auth/token {email, password, device_name}` returns `{ token, data: user }`. Send `Authorization: Bearer <token>` |

Shared routes: `POST /auth/register` (add `device_name` to receive a token), `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `GET /me`.

**Resources**

| Method | Path | Who |
|---|---|---|
| GET/PUT | `/profile` | any user |
| GET | `/directory/doctors`, `/directory/people` | any user (names only) |
| GET/POST | `/appointments` (`?status=requested,confirmed`) | patient books; participants list |
| PATCH | `/appointments/{id}/status` | doctor, admin; patient may cancel |
| GET | `/patients`, `/patients/{id}` (Patient 360°) | doctor (own panel), admin |
| GET/POST | `/patients/{id}/records`, `/patients/{id}/vaccinations` | read: access; write: assigned doctor |
| GET/POST | `/prescriptions` (`?status=issued&validity=valid\|expired`) | doctor issues |
| GET | `/prescriptions/lookup?code=RX-XXXXXX` | pharmacist (audited) |
| POST | `/prescriptions/dispense {code}` | pharmacist |
| GET/POST | `/patients/{id}/test-reports` (multipart) | read: access; write: assigned doctor |
| GET | `/test-reports/{id}/file` | patient, assigned doctor, admin (audited) |
| GET | `/body-parts` | any user (bilingual catalogue) |
| CRUD | `/inventory` (`?low=1`) | pharmacist, admin |
| GET/POST | `/staff-requests`, POST `/staff-requests/{id}/review` | apply: any user; review: admin |
| GET | `/admin/stats`, `/admin/users`, `/admin/audit-logs` | admin |
| POST | `/admin/care-assignments` | admin |

Errors are JSON: `{ "message": "...", "errors": { "field": ["..."] } }`, with status codes 401, 403, 404, 409 and 422. Lists are paginated with `data`, `links` and `meta`.

## Site settings (branding and content)

Administrators open **Admin → Settings** to change, without touching code:

- **Branding:** site name, tagline, logo (PNG/JPG/WebP, up to 2 MB) and favicon (square PNG or ICO, up to 512 KB).
- **Sign-in page:** the headline and subtitle beside the form.
- **Contact and help desk:** help desk text and phone (shown in every portal), phone, email, website, address.
- **Documents:** the letterhead name, subtitle and licence on lab reports, receipts and sales reports, plus receipt and report footers.

Values live in the `settings` table (`App\Support\SiteSettings`). Anything never saved falls back to
`config/ehr.php` (`CLINIC_*` in `.env`). Images are stored on the private `local` disk and served by
`GET /api/v1/site/{logo|favicon}`. SVG is refused because it can carry script.

**Portal switcher:** an account that can open more than one portal gets a "Switch portal" menu in the
header. Administrators can always open Pharmacy and Laboratory as well as Administration.

## Managing accounts (Admin → Users)

- **Add user** (also **Add doctor** on Admin → Doctors): name, email, optional phone, one or more roles
  (doctor, pharmacist, lab technician, patient, administrator). For doctors, department,
  specialization and BMDC number can be filled in straight away. The new person either gets an email
  with a link to set their own password (recommended), or the admin sets a first password.
- **Edit details**, **Change roles**, **Send reset link**, **Deactivate / Reactivate** from the user's
  panel. A deactivated account is signed out everywhere (sessions and API tokens) and cannot sign in;
  its records stay. Reactivating restores access.
- Safeguards: an admin cannot remove their own admin role or deactivate themself, and the last active
  administrator cannot be removed. Every change is in the audit log.
- Staff can still apply for a role themselves (Profile → Staff access); admins approve under Staff Access.

## Security

What the app enforces:

- **Sign-in:** 10 attempts a minute per account and address, and 30 a minute per address (so one
  machine can't try many accounts). Wrong email and wrong password give the same message.
  Deactivated accounts are refused only after the password matched, so nothing leaks to guessers.
- **Passwords:** at least 8 characters with letters and numbers; in production also checked against
  known breached passwords. People can change theirs under Profile → Password; that signs out their
  other browsers and devices. A reset by email signs out everything.
- **Sessions and tokens:** session cookies are HttpOnly and SameSite=Lax; the session ID changes at
  sign-in. Mobile API tokens expire (30 days by default) and expired ones are pruned daily (run the
  scheduler: `php artisan schedule:work`, or cron `* * * * * php artisan schedule:run`).
- **Access:** every API route checks the role (route gates) or the record (policies). Patients see
  only their own data; doctors only their patients'; pharmacy and lab only their desks. A patient's
  photo is visible only to them, their doctors and administrators.
- **Audit log:** sign-ins, failed sign-ins, password changes and resets, record views and changes,
  account and settings changes.
- **Browser headers:** no MIME sniffing, no framing, strict referrer, camera/mic/location off, HSTS
  over HTTPS, and a Content-Security-Policy in production.

Before going live:

1. `APP_ENV=production`, `APP_DEBUG=false`, `LOG_LEVEL=warning`, a fresh `APP_KEY`.
2. HTTPS only, then `SESSION_SECURE_COOKIE=true` and `SESSION_ENCRYPT=true`.
3. `SANCTUM_STATEFUL_DOMAINS` and `APP_URL` set to the real domain.
4. A real mailer (`MAIL_MAILER=smtp`) so password links reach people.
5. Run the scheduler (above) and `composer audit` / `npm audit` regularly.

## Notifications

The bell in every portal shows unread notifications (checked every minute; the count also appears in
the browser tab). Opening one marks it read and goes to the page it is about; **View all** opens the
full list with an Unread filter and **Mark all read**.

| Who | Is told when |
|---|---|
| Patient | an appointment is confirmed or cancelled by the doctor; a prescription is issued; a test report is ready; a renewal is approved or declined; a vaccine dose is due within 7 days (once per dose) |
| Doctor | a patient books or cancels; a patient asks for a renewal; a new lab result arrives for one of their patients (abnormal results are marked) |
| Administrator | someone applies for staff access |
| Applicant | their staff access is approved or not |

Vaccine reminders are sent by `php artisan notifications:vaccines-due`, scheduled every morning at
08:00 clinic time, so keep the scheduler running (see Security). Notifications are in-app only;
email or SMS can be added to `App\Notifications\Alert::via()` later.

## API documentation

- **Guide:** [docs/api/README.md](docs/api/README.md) explains sign-in (tokens and cookies), roles,
  errors, pagination, rate limits and the common flows, and lists every endpoint.
- **Interactive reference:** `/docs/api` (open locally; administrators only elsewhere).
- **OpenAPI 3.1:** [docs/api/openapi.json](docs/api/openapi.json), also live at `/docs/api.json`.
- **Postman collection + environment** and a **PDF guide** for developers are in `docs/api/`.
- Rebuild all of them after changing the API: `php artisan api:docs`.
"# ehr-web" 
