# EHR-BD API guide

For developers building a mobile app or another client on the EHR-BD API. The web app uses the same
API.

- **Base URL:** `https://<your-domain>/api/v1` (locally `http://localhost:8010/api/v1`)
- **Interactive reference:** `/docs/api` on the server (try requests in the browser). Open on a local
  machine; elsewhere, sign in to the web app as an administrator first.
- **OpenAPI 3.1 file:** [`openapi.json`](openapi.json), or live at `/docs/api.json`. Import it into
  Insomnia or a code generator.
- **Postman:** [`EHR-BD.postman_collection.json`](EHR-BD.postman_collection.json) and
  [`EHR-BD.postman_environment.json`](EHR-BD.postman_environment.json). See "Checking every endpoint" below.
- **PDF:** [`EHR-BD-API-Guide.pdf`](EHR-BD-API-Guide.pdf) is this guide plus the full endpoint reference,
  ready to send to a developer.

The reference is generated from the code (routes, validation rules, resources), so it always matches
what the server does. After changing an endpoint, rebuild everything with one command:

```bash
php artisan api:docs   # OpenAPI file, Postman collection + environment, endpoint index below, PDF
```

A test (`ApiDocsTest`) fails if an endpoint has no summary or group.

---

## 1. Signing in

There are two ways to authenticate. Use **tokens** for mobile apps and servers, and the **session
cookie** only for the web app on the same domain.

### Tokens (mobile and other clients)

**Create an account (patients only).** Staff accounts are created by an administrator, or approved
after the person applies.

```http
POST /api/v1/auth/register
Content-Type: application/json
Accept: application/json

{ "name": "Karim Mia", "email": "karim@example.com", "password": "clinic-2026",
  "password_confirmation": "clinic-2026", "device_name": "Pixel 8" }
```

`201 Created` → `{ "token": "12|AbC…", "data": { "id": "…", "roles": ["patient"], "home": "/patient", … } }`

**Sign in:**

```http
POST /api/v1/auth/token
{ "email": "karim@example.com", "password": "clinic-2026", "device_name": "Pixel 8" }
```

`201 Created` → `{ "token": "…", "data": { …user… } }`

**Use the token** on every request:

```http
GET /api/v1/me
Authorization: Bearer 12|AbC…
Accept: application/json
```

- Tokens expire after **30 days**. A `401` means the token expired, was revoked, or the account was
  deactivated. Send the person back to sign-in and show the `message`.
- `data.roles` lists the roles; `data.home` is the portal to open (`/patient`, `/doctor`, `/pharmacy`,
  `/lab` or `/admin`). An account can have several roles.

**Sign out** (revokes this token):

```http
POST /api/v1/auth/logout
Authorization: Bearer …
```

`204 No Content`.

### Passwords

| Need | Call |
|---|---|
| Forgot password | `POST /auth/forgot-password { email }`. This always answers the same, whether or not the address has an account. |
| Reset with the emailed link | `POST /auth/reset-password { token, email, password, password_confirmation }`. This signs out every device. |
| Change while signed in | `PUT /auth/password { current_password, password, password_confirmation }`. You stay signed in; other devices are signed out. |

New passwords need **at least 8 characters with letters and numbers**. In production they are also
checked against known breached passwords.

### Deleting an account (app-store requirement)

`DELETE /account { password }` permanently deletes the signed-in **patient** account and returns
`200 { message }`. Then discard the token and go to the sign-in screen.

- `422` on `password`: missing or wrong password.
- `403`: a staff account (doctor, pharmacy, lab, admin). An administrator closes those.
- Erased at once: name, email, password, profile, photo, notifications, every token. Upcoming
  appointments are cancelled. The email can be registered again.
- Kept, no longer linked to a name: medical records, prescriptions, lab reports, vaccinations and past
  appointments, which the clinic must keep by law.

Public pages for store listings (no sign-in): `/delete-account`, `/terms`, `/privacy-policy`, and the
app logo as a 512 × 512 PNG at `GET /api/v1/site/app-logo`.

### Session cookie (the web app only)

`GET /sanctum/csrf-cookie`, then `POST /api/v1/auth/login { email, password, remember }`. After that,
send the `X-XSRF-TOKEN` header from the `XSRF-TOKEN` cookie on every request that changes data. Only
the site's own domain (and `SANCTUM_STATEFUL_DOMAINS`) gets a session.

---

## 2. Roles: who can call what

| Role | Can use |
|---|---|
| Patient | Their own profile, records, prescriptions (with pharmacy code), test reports, vaccinations (add self-reported), appointments (book, cancel), renewal requests, notifications |
| Doctor | Doctor dashboard; patients in their care (records, notes, reports, vaccinations); prescriptions; confirm, complete or cancel their appointments; renewals; their schedule and leave |
| Pharmacist | `/pharmacy/*` (catalogue, stock, purchases, sales, reports), prescription lookup and dispensing |
| Lab technician | `/lab/*`, adding test reports for any patient |
| Administrator | `/admin/*` (accounts, roles, settings, audit log, stats), and every desk: the doctor's (clinic-wide dashboard, notes, prescriptions, renewals), the pharmacy's, the lab's, and a patient's (booking with `patient_id`, vaccinations, renewal requests). What an administrator writes is recorded under their own account |

A call outside your role answers `403`. A record that doesn't exist or isn't yours answers `404`.

---

## 3. Conventions

**Headers.** Send `Accept: application/json`. Bodies are JSON (`Content-Type: application/json`),
except file uploads, which use `multipart/form-data`. Errors are JSON even if you forget the header.

**Errors.** All errors have the same shape:

```json
{ "message": "The given data was invalid.", "errors": { "email": ["Enter a valid email address."] } }
```

| Code | Meaning |
|---|---|
| 400 | Bad request |
| 401 | Not signed in, token expired, or account deactivated |
| 403 | Signed in, but not allowed |
| 404 | Not found, or not yours |
| 405 | Wrong method for this URL |
| 409 | Conflict: the record changed, e.g. the slot was just taken or the appointment is closed |
| 422 | Validation failed. `errors` holds one array of messages per field; show them next to the fields |
| 429 | Too many requests. Wait `Retry-After` seconds |

**Lists** are paginated: `?page=2&per_page=25`. Responses carry `data` plus `meta`
(`current_page`, `last_page`, `per_page`, `total`) and `links`.

**IDs** are UUIDs (time-ordered). **Dates** such as `reported_on` and `administered_on` are
`YYYY-MM-DD` clinic calendar days. **Instants** such as `scheduled_at` and `created_at` are ISO 8601 in
UTC; show them in Asia/Dhaka. **Money** is a decimal string in taka (`"1234.50"`).

**Files.** Downloads (test report PDF and file, receipts, CSV and PDF reports) return the file with
`Content-Disposition`; fetch them with the token like any other call. Uploads are `multipart/form-data`.

**Rate limits**

| What | Limit |
|---|---|
| Sign-in, register, password reset | 10 a minute per account and address; 30 a minute per address |
| Prescription code lookup and dispense | 20 a minute |
| Admin "send reset link", change password | 6 a minute |
| Everything else | 120 a minute per account |

---

## 4. Common flows

**Patient books a visit**

1. `GET /directory/doctors?department=&search=` lists doctors.
2. `GET /directory/doctors/{doctor}/availability?date=YYYY-MM-DD` lists that day's free slots.
3. `POST /appointments { doctor_id, scheduled_at, reason }` books one. Status is `requested`.
4. The doctor answers with `PATCH /appointments/{id}/status { status: "confirmed" | "cancelled" }`, and
   the patient gets a notification.

**Doctor writes a prescription:** `POST /prescriptions { patient_id, diagnosis?, advice?, items: [{ medication, dosage, duration, instructions? }] }`.
The patient gets a `code` for the pharmacy.

**Pharmacy dispenses:** `GET /prescriptions/lookup?code=RX-…` returns the prescription and a
dispensing plan (matching stock, suggested quantities). Then
`POST /prescriptions/dispense { code, items: [{ prescription_item_id, medicine_id, quantity }], payment_method, discount }`
takes the stock first-expiry-first-out and returns the bill as `sale`.

**Lab enters a report:** `GET /lab/patients?search=` finds the patient. Then
`POST /patients/{patient}/test-reports` as multipart with `test_name`, `reported_on`,
`results[i][parameter|value|unit|reference_range]` and/or `file`. Flags (low, high) are worked out on
the server. The patient and their doctors are notified.

**Notifications:** poll `GET /notifications?per_page=10` about once a minute. `meta.unread` is the
badge count. `POST /notifications/{id}/read` marks one read, `POST /notifications/read-all` marks all.
Each item has a `url` that points to the related screen.

---

## 5. Checking every endpoint

1. **Automated tests:** `php artisan test` runs over 300 tests that call the API as each role.
2. **Postman, by hand:**
   - Import both Postman files and choose the "EHR-BD (local)" environment (top right).
   - Set `base_url` to your server (for example `http://127.0.0.1:8000/api/v1`), and `email` and
     `password` to an account.
   - Open **Authentication → Sign in and get a bearer token** and press **Send**. The token is saved, so
     every other request is signed in.
   - Requests with an ID in the path (`:patient`, `:appointment` …) need an ID from an earlier response.
3. **Postman, all at once:** right-click the collection, choose **Run collection**, then **Run**. Every
   request checks that the server answers with JSON and without a server error (5xx). Sign in as
   different roles (patient, doctor, pharmacy, lab, admin) to see each one's view; calls outside a role
   correctly answer `403`.

   > **Use a test copy of the database for a full run.** The collection also creates, changes and
   > deletes data (settings, accounts, stock …) with example values. On a live server, run only the
   > folders or requests you need, or untick the POST, PUT, PATCH and DELETE requests in the runner.
4. **In the browser:** `/docs/api` has a **Send API Request** button on every endpoint.

## 6. Endpoint index

Generated from `openapi.json`. See `/docs/api` for parameters, request bodies and response shapes.

<!-- endpoint-index:start -->
### Authentication

| Method | Path | What it does |
|---|---|---|
| `POST` | `/auth/forgot-password` | Email a password reset link *(public)* |
| `POST` | `/auth/login` | Sign in with a session cookie (the web app only) *(public)* |
| `POST` | `/auth/logout` | Sign out: end the session, or revoke the bearer token used for this request |
| `PUT` | `/auth/password` | Change the signed-in account's password; other devices are signed out |
| `POST` | `/auth/register` | Create a patient account *(public)* |
| `POST` | `/auth/reset-password` | Set a new password using the token from the reset email *(public)* |
| `POST` | `/auth/token` | Sign in and get a bearer token (mobile and other API clients) *(public)* |
| `GET` | `/me` | The signed-in account: roles, home portal and profile |

### Account

| Method | Path | What it does |
|---|---|---|
| `DELETE` | `/account` | Permanently delete the signed-in account (patients only) |
| `PUT` | `/doctors/{doctor}/profile` | PUT /doctors/{doctor}/profile — an administrator (or the doctor) edits it |
| `GET` | `/notifications` | The caller's notifications, newest first; ?unread=1 for unread only. meta.unread is the badge count |
| `POST` | `/notifications/read-all` | Mark every notification as read |
| `POST` | `/notifications/{id}/read` | Mark one notification as read |
| `GET` | `/profile` | The caller's own profile |
| `PUT` | `/profile` | Update the caller's own personal, medical and emergency-contact details |
| `DELETE` | `/profile/avatar` | Remove the profile photo |
| `POST` | `/profile/avatar` | Upload a profile photo (JPG/PNG/WebP, 5 MB); it is cropped to a square |
| `PUT` | `/profile/doctor` | PUT /profile/doctor — the signed-in doctor edits their own profile |
| `GET` | `/staff-requests` | Own applications, or every application for administrators |
| `POST` | `/staff-requests` | Apply for a staff role (doctor, pharmacist or lab technician) with credentials |
| `GET` | `/users/{user}/avatar` | A profile photo (staff: anyone signed in; patients: themselves, their doctors, admins) |

### Site and reference data

| Method | Path | What it does |
|---|---|---|
| `GET` | `/body-parts` | Body parts (organs and bones) records and reports can be tagged with |
| `GET` | `/departments` | Clinical departments with the number of doctors in each |
| `GET` | `/drug-products` | Search the Bangladesh drug database by brand or generic name (clinical staff) |
| `GET` | `/health` | Service health check *(public)* |
| `GET` | `/site` | Public branding and page text (name, logo, help desk, sign-in text). No sign-in needed *(public)* |
| `GET` | `/site/app-logo` | The app logo as a 512 × 512 PNG (store listings, app icon). No sign-in needed *(public)* |
| `GET` | `/site/{kind}` | The uploaded logo or favicon image. No sign-in needed *(public)* |

### Doctors

| Method | Path | What it does |
|---|---|---|
| `GET` | `/directory/doctors` | Doctors with their professional details, for booking. Filters: ?department=<id>, ?search= (name, specialty, qualifications, workplace or department) |
| `GET` | `/directory/doctors/{doctor}/availability` | The doctor's slots for one clinic date, each marked available or not |
| `GET` | `/directory/doctors/{doctor}/schedule` | Working weekdays and upcoming time off, so calendars can disable closed days |
| `GET` | `/doctor/overview` | The signed-in doctor's own practice; an administrator who doesn't practise sees the whole clinic |
| `GET` | `/doctors/{doctor}/schedule` | A doctor's weekly consultation hours (the doctor or an admin) |
| `PUT` | `/doctors/{doctor}/schedule` | Replace a doctor's weekly consultation hours and slot length |
| `GET` | `/doctors/{doctor}/time-off` | A doctor's upcoming leave |
| `POST` | `/doctors/{doctor}/time-off` | Add leave; those days can't be booked |
| `DELETE` | `/doctors/{doctor}/time-off/{timeOff}` | Remove a period of leave |

### Appointments

| Method | Path | What it does |
|---|---|---|
| `GET` | `/appointments` | List the caller's appointments (patients: their bookings; doctors: their clinic) |
| `POST` | `/appointments` | Book an appointment in one of the doctor's free slots (patients only) |
| `GET` | `/appointments/{appointment}` | One appointment the caller takes part in |
| `PATCH` | `/appointments/{appointment}/status` | Confirm, complete or cancel an appointment (patients may only cancel) |

### Patients and records

| Method | Path | What it does |
|---|---|---|
| `GET` | `/patients` | A doctor's care panel, or every patient for administrators |
| `GET` | `/patients/{patient}` | Patient 360°: profile, history, prescriptions, vaccinations and visits |
| `GET` | `/patients/{patient}/records` | A patient's clinical notes (anyone who may see the patient) |
| `POST` | `/patients/{patient}/records` | Add a clinical note or diagnosis (the patient's doctor) |
| `GET` | `/patients/{patient}/test-reports` | A patient's test reports with structured results |
| `POST` | `/patients/{patient}/test-reports` | Add a test report: a results table, typed findings and/or a file (PDF/JPG/PNG, 10 MB) |
| `GET` | `/patients/{patient}/vaccinations` | A patient's vaccinations, with dose, next due date and who recorded it |
| `POST` | `/patients/{patient}/vaccinations` | Record a vaccination (the patient's doctor, or the patient as self-reported) |
| `DELETE` | `/patients/{patient}/vaccinations/{vaccination}` | Delete a vaccination (the patient for self-reported entries, or whoever recorded it) |
| `GET` | `/test-reports/{testReport}/file` | Download the file attached to a test report |
| `GET` | `/test-reports/{testReport}/pdf` | Download a test report as a PDF |

### Prescriptions

| Method | Path | What it does |
|---|---|---|
| `GET` | `/prescription-renewals` | Patients see their own requests, doctors the ones addressed to them, admins all. as=doctor narrows to the caller's own queue (a doctor who is also an admin) |
| `POST` | `/prescription-renewals/{renewal}/approve` | Approve a renewal: issues a new prescription (items may be changed) |
| `POST` | `/prescription-renewals/{renewal}/decline` | Decline a renewal with a reason the patient sees |
| `GET` | `/prescriptions` | Pharmacists and administrators see every prescription; doctors see those for their patients; patients see their own |
| `POST` | `/prescriptions` | Issue a prescription with one or more medicines (the patient's doctor) |
| `POST` | `/prescriptions/dispense` | Dispenses by the code the patient presents. With items it also bills them (prices from stock), takes them off the shelf first-expiry-first-out and returns the bill as sale |
| `GET` | `/prescriptions/lookup` | Pharmacy: look up a prescription by its code, with matching stock and suggested quantities |
| `POST` | `/prescriptions/{prescription}/renewals` | Ask the issuing doctor to renew a used or expired prescription (the patient) |

### Laboratory

| Method | Path | What it does |
|---|---|---|
| `GET` | `/lab/overview` | Lab dashboard: today's work, abnormal results, 7-day trend, most done tests |
| `GET` | `/lab/patients` | Find a patient for a new report by name, email or phone (no medical data) |
| `GET` | `/lab/test-reports` | Reports entered by this technician (admins see all), searchable |
| `GET` | `/lab/test-templates` | Test templates with parameters, units and reference ranges |

### Pharmacy

| Method | Path | What it does |
|---|---|---|
| `GET` | `/pharmacy/medicines` | Search the pharmacy catalogue with stock levels; filter low, out, expiring or in stock |
| `POST` | `/pharmacy/medicines` | Add a medicine to the catalogue |
| `GET` | `/pharmacy/medicines/{medicine}` | The medicine with every batch still holding stock (earliest expiry first) |
| `PUT` | `/pharmacy/medicines/{medicine}` | Edit a catalogue medicine (price, reorder level, OTC, active) |
| `GET` | `/pharmacy/overview` | Pharmacy dashboard: today's sales, queue, low stock, expiry alerts, top sellers |
| `GET` | `/pharmacy/purchases` | Stock deliveries received, newest first |
| `POST` | `/pharmacy/purchases` | Receive a delivery: creates stock batches and ledger entries |
| `GET` | `/pharmacy/purchases/{purchase}` | One delivery with its lines |
| `GET` | `/pharmacy/reports/sales` | Sales by day with cost and profit for a date range; ?format=csv\|pdf to download |
| `GET` | `/pharmacy/reports/stock` | Stock valuation by medicine; ?format=csv to download |
| `GET` | `/pharmacy/sales` | Bills matching the filters, with a summary of the whole filtered set (net of refunds, split by payment method, compared with the period just before). format=csv exports them |
| `POST` | `/pharmacy/sales` | Walk-in sale at the counter. Prescription-only medicines are refused here |
| `GET` | `/pharmacy/sales/{sale}` | One bill with its lines, batches and returns |
| `GET` | `/pharmacy/sales/{sale}/receipt` | An 80 mm receipt, the size thermal counter printers use |
| `POST` | `/pharmacy/sales/{sale}/returns` | Medicines brought back: refund net of discount, restock what is still sellable |
| `POST` | `/pharmacy/stock-adjustments` | Correct a batch's stock (damaged, expired, count correction, returned to supplier) |
| `GET` | `/pharmacy/stock-movements` | The stock ledger: every change with who, when, why and balance after |
| `GET` | `/pharmacy/suppliers` | Suppliers, searchable |
| `POST` | `/pharmacy/suppliers` | Add a supplier |
| `PUT` | `/pharmacy/suppliers/{supplier}` | Edit a supplier |

### Administration

| Method | Path | What it does |
|---|---|---|
| `GET` | `/admin/audit-logs` | Filters: ?action=, ?entity=, ?search= (user or patient name), ?from=/?to= (clinic calendar dates, inclusive), ?per_page=. Newest first |
| `POST` | `/admin/care-assignments` | Idempotent: 201 when created, 200 when the assignment already existed |
| `GET` | `/admin/doctors` | List doctors with their department, profile and schedule status (admin) |
| `GET` | `/admin/settings` | Read every site setting, including logo and favicon URLs and a preview of the report signature |
| `PUT` | `/admin/settings` | Update site settings; only the fields sent are changed |
| `DELETE` | `/admin/settings/{kind}` | Remove the uploaded logo, favicon or signature (the logo and favicon go back to the default) |
| `POST` | `/admin/settings/{kind}` | Upload the logo (PNG/JPG/WebP, 2 MB), favicon (square PNG/ICO, 512 KB) or the lab report signature (PNG/JPG/WebP, 1 MB; a transparent PNG looks best) |
| `GET` | `/admin/stats` | Platform figures for the admin dashboard: people, visits, prescriptions, 30-day trend |
| `GET` | `/admin/users` | List accounts, filtered by role, status, blood group or a name/email/phone search |
| `POST` | `/admin/users` | Create an account for a member of staff or a patient |
| `PATCH` | `/admin/users/{user}` | Edit an account's name, email and phone |
| `POST` | `/admin/users/{user}/activate` | Reactivate a deactivated account |
| `POST` | `/admin/users/{user}/deactivate` | Deactivate an account: it is signed out everywhere and can no longer sign in |
| `POST` | `/admin/users/{user}/password-reset` | Email the account a link to set a new password |
| `PUT` | `/admin/users/{user}/roles` | Replace an account's roles (at least one; the last active admin can't be removed) |
| `POST` | `/staff-requests/{staffRequest}/review` | Approve or reject a staff application (admin) |

<!-- endpoint-index:end -->
