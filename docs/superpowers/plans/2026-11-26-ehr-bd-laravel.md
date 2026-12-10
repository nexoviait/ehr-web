# EHR-BD Laravel Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the `E:\mobile-to-webflow` health portal as a Laravel 12 REST API (`/api/v1`) with a React SPA in `resources/js`.

**Architecture:** Laravel Sanctum API. The SPA uses session cookies and mobile clients use bearer tokens, both hitting the same routes. Business rules live in Action classes, authorization in Policies, validation in Form Requests, and output in API Resources. The React SPA is ported from the source TSX and uses React Router + TanStack Query against the API.

**Tech Stack:** PHP 8.2, Laravel 12, Sanctum 4, MySQL (XAMPP; tests on in-memory SQLite), React 19 + TypeScript, Vite 7 + laravel-vite-plugin, Tailwind v4, react-router-dom 7, @tanstack/react-query 5, axios, lucide-react, sonner.

**Spec:** `docs/superpowers/specs/2026-11-26-ehr-bd-laravel-design.md`

**Source reference (read, don't copy blindly):** `E:\mobile-to-webflow\src` — the screens are in `routes/_authenticated/*.tsx`, the rules in `drizzle/migrations/*.sql` and `lib/portal/functions.ts`, and the theme in `styles.css`.

## Global Constraints
- All API routes are under `/api/v1`; responses are JSON; errors look like `{ "message": string, "errors"?: {field: [msg]} }`.
- UUID primary keys on every domain table (`HasUuids`, `foreignUuid`).
- Roles enum: `patient`, `doctor`, `pharmacy`, `admin`. Public registration grants `patient` only.
- Appointment status: `requested|confirmed|completed|cancelled`. Prescription status: `issued|dispensed`. Staff request status: `pending|approved|rejected`. Record kind: `Clinical note|Lab result|Diagnosis`.
- Validation limits come from `functions.ts` `actionSchema` (e.g. reason ≤2000, medication ≤500, record content ≤20000, height 0–300, weight 0–500).
- Keep the source colour scheme: copy the `:root`/`.dark`/`@theme inline` blocks from `styles.css` verbatim.
- Demo seed data must be clearly labelled fictional (e.g. names prefixed "Demo", emails `@example.test`).
- Code style: `vendor/bin/pint` clean; controllers have no business logic beyond calling an Action/query plus a Resource.
- The project is not a git repo: replace "commit" steps with `php artisan test` + `vendor/bin/pint --test` (initialize git only if the user asks).

## Review Focus
- Doctor double-booking: two active (`requested`/`confirmed`) appointments for the same doctor and `scheduled_at` → the second gets a 422 (MySQL has no partial unique index; enforced in the Action inside a transaction with `lockForUpdate`). Test in Task 4.
- Timezones: the SPA sends ISO-8601 UTC; the API stores UTC and returns ISO-8601 with an offset; date-only fields (`date_of_birth`, `administered_on`, `expires_on`) are returned as `YYYY-MM-DD` with no shift. Test in Task 4 (`scheduled_at` round-trip) and Task 5 (`administered_on`).
- IDOR: a doctor fetching an unassigned patient's 360 view, records, or prescriptions → 403, never 200 with empty data. Test in Task 5.
- Session expiry in the SPA: any 401 from the API → redirect to `/login` and clear the cached `me`. Test manually in Task 8 verification.
- Double-dispense race: two dispense calls on the same prescription → exactly one succeeds and the other gets 409. Test in Task 6.

---

### Task 1: API foundation (Sanctum, versioned routes, JSON errors, MySQL)

**Files:**
- Modify: `bootstrap/app.php`, `.env.example`, `.env` (DB keys only), `phpunit.xml`, `config/sanctum.php` (published)
- Create: `routes/api.php` (via `php artisan install:api`), `app/Http/Controllers/Api/V1/HealthController.php`
- Test: `tests/Feature/Api/HealthTest.php`

**Interfaces:**
- Produces: the `routes/api.php` group `Route::prefix('v1')->name('api.v1.')`, with authenticated routes inside `middleware('auth:sanctum')`; `GET /api/v1/health` → `{status:"ok"}`.

- [ ] Step 1: `php artisan install:api` (installs Sanctum and the personal_access_tokens migration). In `bootstrap/app.php`: `->withMiddleware(fn($m) => $m->statefulApi())`; in `withExceptions`, render JSON for `api/*` (`shouldRenderJsonWhen` returning true for `$request->is('api/*')`). Map `ModelNotFoundException` to a 404 `{message:"Resource not found."}`.
- [ ] Step 2: `.env.example`/`.env`: `DB_CONNECTION=mysql`, `DB_DATABASE=ehr_bd`, `DB_USERNAME=root`, `DB_PASSWORD=`, `APP_URL=http://localhost:8000`, `SANCTUM_STATEFUL_DOMAINS=localhost:8000,127.0.0.1:8000,localhost`, `SESSION_DOMAIN=null`. Create the DB `ehr_bd` (utf8mb4). Make sure `phpunit.xml` sets `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`.
- [ ] Step 3: Write `HealthTest::test_health_returns_ok` (`getJson('/api/v1/health')->assertOk()->assertExactJson(['status'=>'ok'])`) and `test_unknown_api_route_returns_json_404` (`assertNotFound()->assertJsonStructure(['message'])`).
- [ ] Step 4: Implement `HealthController::__invoke(): JsonResponse`. Run `php artisan test --filter=HealthTest` → PASS.

### Task 2: Domain schema, enums, models, factories

**Files:**
- Modify: `database/migrations/0001_01_01_000000_create_users_table.php` (uuid `id`, `foreignUuid('user_id')` on sessions/password tokens as relevant), `app/Models/User.php`, `database/factories/UserFactory.php`
- Create migrations (in this order): `profiles`, `user_roles`, `care_assignments`, `staff_requests`, `appointments`, `medical_records`, `prescriptions`, `inventory_items`, `vaccinations`, `access_logs`; make `personal_access_tokens` use `uuidMorphs('tokenable')`
- Create: `app/Enums/{Role,AppointmentStatus,PrescriptionStatus,StaffRequestStatus,RecordKind}.php` (string-backed), `app/Models/{Profile,UserRole,CareAssignment,StaffRequest,Appointment,MedicalRecord,Prescription,InventoryItem,Vaccination,AccessLog}.php`, one factory per model
- Test: `tests/Unit/Models/UserAccessTest.php` (uses `RefreshDatabase`)

**Interfaces:**
- Produces:
  - `User`:
    - relations: `profile(): HasOne`, `roles(): HasMany<UserRole>`
    - role checks: `hasRole(Role $r): bool`, `roleNames(): array<string>`, `assignRole(Role $r): void` (idempotent)
    - care team: `assignedPatients(): BelongsToMany` and `assignedDoctors(): BelongsToMany` (through `care_assignments`)
    - access: `canAccessPatient(User|string $patient): bool` (self, admin, or a doctor with a care assignment)
    - query scope: `scopeWithRole(Builder, Role)`
  - Column definitions follow the source SQL:
    - `profiles`: `user_id` uuid PK/FK cascade, plus `phone, blood_group, allergies, gender, address, nid_number, emergency_contact_name, emergency_contact_phone, occupation, marital_status` as strings defaulting to `''`, `chronic_conditions, current_medications` as text (nullable), `date_of_birth` date nullable, `height_cm`/`weight_kg` decimal(5,2) nullable. `users.name` holds full_name.
    - Unique keys: `user_roles` (`user_id`,`role`); `care_assignments` PK/unique (`patient_id`,`doctor_id`); `staff_requests` (`user_id`,`role`).
    - Indexes: `appointments` (`doctor_id`,`scheduled_at`), (`patient_id`); `medical_records` (`patient_id`); `prescriptions` (`patient_id`,`status`).
    - `prescriptions` has `dispensed_by` (nullable FK to users) and `dispensed_at`.
    - `inventory_items`: `name`, `quantity` unsigned int, `reorder_level` unsigned int default 10, `expires_on` date nullable; `isLow(): bool` = `quantity <= reorder_level`.
    - `access_logs`: `actor_id` nullable, `action`, `entity`, `entity_id` nullable uuid, `patient_id` nullable uuid, `created_at` only (`UPDATED_AT = null`).
  - Every model sets `$fillable` and `casts()` (enums, dates, `scheduled_at` as `immutable_datetime`, `date_of_birth`/`administered_on`/`expires_on` as `date:Y-m-d`).

- [ ] Step 1: Write tests:
  - `test_has_role_and_assign_role_is_idempotent`
  - `test_patient_can_access_self_only`
  - `test_admin_can_access_any_patient`
  - `test_doctor_can_access_only_assigned_patients`
  - `test_inventory_is_low_at_or_below_reorder_level` (quantity 10, reorder 10 → true; 11 → false)
- [ ] Step 2: Run → FAIL (missing classes).
- [ ] Step 3: Implement the migrations, enums, models, and factories. Factories: `UserFactory` gets `->patient()`, `->doctor()`, `->pharmacist()`, `->admin()` states that create a profile and the role.
- [ ] Step 4: `php artisan test --filter=UserAccessTest` → PASS; `php artisan migrate:fresh` against MySQL → no errors.

### Task 3: Authentication & current user API

**Files:**
- Create:
  - `app/Http/Controllers/Api/V1/Auth/{RegisterController,SessionController,TokenController,PasswordResetController}.php` and `app/Http/Controllers/Api/V1/MeController.php`
  - `app/Http/Requests/Auth/{RegisterRequest,LoginRequest,TokenRequest,ForgotPasswordRequest,ResetPasswordRequest}.php`
  - `app/Actions/Auth/RegisterPatient.php`
  - `app/Http/Resources/{UserResource,ProfileResource}.php`
- Modify: `routes/api.php`; `AppServiceProvider` (`ResetPassword::createUrlUsing` → `APP_URL/reset-password?token=…&email=…`; `RateLimiter::for('auth', 6/min per IP+email)`)
- Test: `tests/Feature/Api/AuthTest.php`

**Interfaces:**
- Routes:
  - Public (`throttle:auth`):
    - `POST /auth/register {name,email,password,password_confirmation}` → 201 UserResource and logs the user into the session
    - `POST /auth/login {email,password,remember?}` → 200 UserResource (session; 422 on bad creds)
    - `POST /auth/token {email,password,device_name}` → 201 `{token, user}`
    - `POST /auth/forgot-password {email}` → 200 `{message}` (same response whether or not the email exists)
    - `POST /auth/reset-password {token,email,password,password_confirmation}` → 200
  - Authenticated:
    - `POST /auth/logout` → 204 (invalidates the session, or deletes the current token if it's a bearer request)
    - `GET /me` → UserResource
- `UserResource`: `{id, name, email, roles: string[], home: "/admin"|"/doctor"|"/pharmacy"|"/patient", profile: ProfileResource|null, created_at}`. `home` uses the `portalHome` priority from `rules.ts` (admin > doctor > pharmacy > patient).
- `RegisterPatient::handle(array $data): User` — in one transaction, creates the user, an empty profile, and the `patient` role.

- [ ] Step 1: Write tests:
  - `test_register_creates_patient_with_profile`: roles `['patient']`, `home` `/patient`
  - `test_register_rejects_duplicate_email`: 422 `errors.email`
  - `test_login_with_bad_password_returns_422`
  - `test_token_login_returns_bearer_token_usable_on_me`
  - `test_me_requires_auth`: 401 JSON
  - `test_logout_revokes_token`
  - `test_forgot_password_does_not_reveal_unknown_email`
  - `test_reset_password_with_valid_token`: `Password::createToken`, then the new password logs in
  - `test_home_prefers_admin_over_doctor`
- [ ] Step 2: Run → FAIL.
- [ ] Step 3: Implement. Session login uses `Auth::guard('web')->attempt` + `$request->session()->regenerate()`.
- [ ] Step 4: `php artisan test --filter=AuthTest` → PASS.

### Task 4: Profile, directory, appointments

**Files:**
- Create:
  - Controllers: `app/Http/Controllers/Api/V1/{ProfileController,DirectoryController,AppointmentController,AppointmentStatusController}.php`
  - Requests: `app/Http/Requests/{UpdateProfileRequest,StoreAppointmentRequest,UpdateAppointmentStatusRequest}.php`
  - Actions: `app/Actions/Appointments/{BookAppointment,ChangeAppointmentStatus}.php`
  - Policy: `app/Policies/AppointmentPolicy.php`
  - Resources: `app/Http/Resources/{AppointmentResource,PersonResource}.php`
- Test: `tests/Feature/Api/ProfileTest.php`, `tests/Feature/Api/AppointmentTest.php`

**Interfaces:**
- Profile & directory:
  - `GET /profile`, `PUT /profile` (the source `profile` action fields, with `full_name` → `users.name`) → UserResource.
  - `GET /directory/doctors` → `PersonResource[] {id,name}`.
  - `GET /directory/people` → doctors, plus (for pharmacists) the patients who have prescriptions.
- Appointment routes:
  - `GET /appointments?status=&scope=` (patient: own; doctor: own as doctor; admin: all; pharmacy: 403), paginated 25
  - `POST /appointments {doctor_id, scheduled_at, reason}` (patient only) → 201
  - `PATCH /appointments/{appointment}/status {status}` → 200
- `AppointmentResource`: `{id, status, reason, scheduled_at (ISO-8601), patient: PersonResource, doctor: PersonResource, can_cancel: bool, created_at}`.
- `BookAppointment::handle(User $patient, array $data): Appointment`:
  - `doctor_id` must have the doctor role (422 `errors.doctor_id`)
  - `scheduled_at` must be in the future (422)
  - the slot must be free: no requested/confirmed appointment for that doctor at the same time, checked inside a transaction with `lockForUpdate` (422 `errors.scheduled_at` "This time slot is already booked.")
- `ChangeAppointmentStatus::handle(User $actor, Appointment $a, AppointmentStatus $to): Appointment`:
  - closed appointments (completed/cancelled) → 409 "This appointment is closed."
  - a patient who isn't an admin may only set `cancelled` → 403
  - a doctor may set confirmed/completed/cancelled on their own appointments
  - on `confirmed`/`completed`, `firstOrCreate` the CareAssignment
- `AppointmentPolicy`: `viewAny`, `create` (patient), `updateStatus` (participant or admin).

- [ ] Step 1: Write tests:
  - `ProfileTest`: `test_update_profile_persists_fields_and_name`; `test_height_out_of_range_is_rejected` (301 → 422); `test_doctor_directory_lists_only_doctors`; `test_pharmacist_people_directory_includes_prescription_patients_only`.
  - `AppointmentTest`:
    - `test_patient_books_future_appointment` (201, status `requested`)
    - `test_past_time_rejected`
    - `test_non_doctor_target_rejected`
    - `test_double_booking_same_slot_rejected`
    - `test_cancelled_slot_can_be_rebooked`
    - `test_patient_can_cancel_but_not_confirm` (403)
    - `test_doctor_confirm_creates_care_assignment`
    - `test_closed_appointment_cannot_change` (409)
    - `test_other_patient_cannot_update` (403)
    - `test_patient_index_only_shows_own`
    - `test_scheduled_at_round_trips_as_utc_iso8601` (post `2030-01-15T09:30:00Z`, response `scheduled_at` parses to the same instant)
- [ ] Step 2: Run → FAIL.
- [ ] Step 3: Implement. Register the Policy (auto-discovery is fine). Controllers call `$this->authorize(...)` via `Gate`/`can` middleware.
- [ ] Step 4: `php artisan test --filter='ProfileTest|AppointmentTest'` → PASS.

### Task 5: Clinical — patients 360, records, vaccinations, prescriptions (issue), audit logging

**Files:**
- Create:
  - Controllers: `app/Http/Controllers/Api/V1/{PatientController,MedicalRecordController,VaccinationController,PrescriptionController}.php`
  - Requests: `app/Http/Requests/{StoreMedicalRecordRequest,StoreVaccinationRequest,StorePrescriptionRequest}.php`
  - Policies: `app/Policies/{PatientPolicy (on User),MedicalRecordPolicy,PrescriptionPolicy}.php`
  - Resources: `app/Http/Resources/{PatientResource,MedicalRecordResource,VaccinationResource,PrescriptionResource}.php`
  - Audit: `app/Observers/AuditObserver.php`, `app/Support/Audit.php`
- Test: `tests/Feature/Api/ClinicalTest.php`

**Interfaces:**
- Patients:
  - `GET /patients` → doctor: assigned patients; admin: all patients (PersonResource + profile summary).
  - `GET /patients/{patient}` (PatientPolicy::view → `canAccessPatient`) → `PatientResource {id,name,email,profile, records[], prescriptions[], vaccinations[], appointments[]}`.
- Records:
  - `GET /patients/{patient}/records` → MedicalRecordResource[].
  - `POST /patients/{patient}/records {title,kind,content}` → doctor role + canAccessPatient → 201; `author_id` = actor.
- Vaccinations:
  - `GET /patients/{patient}/vaccinations`.
  - `POST /patients/{patient}/vaccinations {vaccine, administered_on (Y-m-d), provider}` (doctor + access).
- Prescriptions:
  - `GET /prescriptions?status=` → patient: own; doctor: those for accessible patients; pharmacy: all; admin: all.
  - `POST /prescriptions {patient_id, medication, dosage, duration, instructions}` (doctor + access) → 201, status `issued`.
- `PrescriptionResource`: `{id,status,medication,dosage,duration,instructions,patient:PersonResource,doctor:PersonResource,dispensed_by:PersonResource|null,dispensed_at,created_at}`.
- `AuditObserver` on `MedicalRecord` (created) and `Prescription` (created, updated) writes an `AccessLog {actor_id: auth id, action: INSERT|UPDATE, entity: table name, entity_id, patient_id}`.

- [ ] Step 1: Write tests:
  - `test_doctor_sees_only_assigned_patients`
  - `test_doctor_cannot_view_unassigned_patient_360` (403)
  - `test_doctor_cannot_list_unassigned_patient_records` (403)
  - `test_doctor_adds_record_and_audit_log_written`
  - `test_pharmacist_cannot_add_record` (403)
  - `test_patient_sees_own_records_and_prescriptions`
  - `test_vaccination_date_returned_unshifted` (`2026-03-01` in → `2026-03-01` out)
  - `test_doctor_issues_prescription_for_assigned_patient`
  - `test_record_kind_must_be_valid_enum`
- [ ] Step 2: Run → FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: `php artisan test --filter=ClinicalTest` → PASS.

### Task 6: Pharmacy — dispensing & inventory

**Files:**
- Create:
  - `app/Http/Controllers/Api/V1/{DispensePrescriptionController,InventoryItemController}.php`
  - `app/Actions/Pharmacy/DispensePrescription.php`
  - `app/Http/Requests/{StoreInventoryItemRequest,UpdateInventoryItemRequest}.php`
  - `app/Policies/InventoryItemPolicy.php`, `app/Http/Resources/InventoryItemResource.php`
- Test: `tests/Feature/Api/PharmacyTest.php`

**Interfaces:**
- `POST /prescriptions/{prescription}/dispense` (pharmacy only) → 200 PrescriptionResource.
- `DispensePrescription::handle(User $pharmacist, Prescription $rx): Prescription` — does a conditional `update ... where status='issued'`; if zero rows are affected → 409 "Prescription is already dispensed or unavailable."
- `GET /inventory?low=1`, `POST /inventory {name,quantity,reorder_level,expires_on?}`, `PATCH /inventory/{item} {quantity?, reorder_level?, expires_on?}`, `DELETE /inventory/{item}` — pharmacy or admin. `InventoryItemResource {id,name,quantity,reorder_level,expires_on,is_low}`.

- [ ] Step 1: Write tests:
  - `test_pharmacist_dispenses_issued_prescription`: sets `dispensed_by`/`dispensed_at`, audit UPDATE log
  - `test_second_dispense_returns_409`
  - `test_doctor_cannot_dispense` (403)
  - `test_inventory_crud_by_pharmacist`
  - `test_negative_quantity_rejected`
  - `test_patient_cannot_view_inventory` (403)
  - `test_low_filter_returns_items_at_or_below_reorder_level`
- [ ] Step 2: Run → FAIL. Step 3: Implement. Step 4: `php artisan test --filter=PharmacyTest` → PASS.

### Task 7: Admin — staff requests, users, assignments, audit, stats; demo seeder

**Files:**
- Create:
  - `app/Http/Controllers/Api/V1/{StaffRequestController,StaffRequestReviewController}.php`
  - `app/Http/Controllers/Api/V1/Admin/{UserController,CareAssignmentController,AuditLogController,StatsController}.php`
  - `app/Actions/Staff/ReviewStaffRequest.php`
  - `app/Http/Requests/{StoreStaffRequestRequest,ReviewStaffRequestRequest,StoreCareAssignmentRequest}.php`
  - `app/Policies/StaffRequestPolicy.php`
  - `app/Http/Resources/{StaffRequestResource,AccessLogResource}.php`
  - `database/seeders/DemoSeeder.php`
- Modify: `database/seeders/DatabaseSeeder.php`
- Test: `tests/Feature/Api/AdminTest.php`

**Interfaces:**
- Staff requests:
  - `GET /staff-requests` → own requests (admin: all, `?status=`).
  - `POST /staff-requests {role: doctor|pharmacy, credentials}` → 201 (duplicate user+role → 422).
  - `POST /staff-requests/{staffRequest}/review {approve: bool}` (admin) → `ReviewStaffRequest::handle(User $admin, StaffRequest $r, bool $approve)`: non-pending → 409; approving assigns the role.
- Admin routes (`can:admin` Gate, defined in AppServiceProvider as `hasRole(Role::Admin)`), all under `/admin`:
  - `GET /admin/users?role=&search=` (paginated UserResource)
  - `POST /admin/care-assignments {patient_id, doctor_id}` (each must hold the right role → 422; idempotent → 201/200)
  - `GET /admin/audit-logs` (paginated 50, newest first, AccessLogResource with actor name)
  - `GET /admin/stats` → `{patients, doctors, pharmacists, appointments_total, appointments_upcoming, prescriptions_issued, prescriptions_dispensed, records, pending_staff_requests}`
- `DemoSeeder`: one admin (`admin@example.test` / `password`), 2 doctors, 1 pharmacist, 5 patients (all named "Demo …"), care assignments, upcoming and past appointments, records, prescriptions (issued + dispensed), vaccinations, and 8 inventory items (2 low stock). `DatabaseSeeder` calls it only when `app()->environment('local','testing')`.

- [ ] Step 1: Write tests:
  - `test_patient_submits_staff_request`
  - `test_duplicate_staff_request_rejected`
  - `test_admin_approves_and_role_granted`
  - `test_reviewing_twice_returns_409`
  - `test_non_admin_cannot_review` (403)
  - `test_assignment_requires_patient_and_doctor_roles`
  - `test_admin_users_filter_by_role`
  - `test_stats_counts` (use known factory counts)
  - `test_audit_log_admin_only`
  - `test_demo_seeder_runs` (`$this->seed(DemoSeeder::class)` then assert user count 9)
- [ ] Step 2: Run → FAIL. Step 3: Implement. Step 4: `php artisan test` (whole suite) → PASS; `php artisan migrate:fresh --seed` on MySQL → OK.

### Task 8: SPA foundation — shell, API client, auth pages

**Files:**
- Modify: `package.json` (add react, react-dom, react-router-dom, @tanstack/react-query, lucide-react, sonner, clsx, tailwind-merge, tw-animate-css, typescript, @types/react, @types/react-dom, @vitejs/plugin-react), `vite.config.js` (react plugin, input `resources/css/app.css`, `resources/js/main.tsx`, alias `@` → `resources/js`), `routes/web.php` (catch-all `Route::view('/{any?}','app')->where('any','^(?!api|sanctum).*$')`)
- Create:
  - Setup: `tsconfig.json`, `resources/views/app.blade.php` (`@viteReactRefresh @vite(...)`, Plus Jakarta Sans font, `<div id="app">`), `resources/css/app.css` (theme copied from the source `styles.css`, `@source "../js"`)
  - Entry & core: `resources/js/main.tsx`, `resources/js/router.tsx`, `resources/js/lib/{api.ts,utils.ts,format.ts,rules.ts}`, `resources/js/types/api.ts`
  - Auth: `resources/js/auth/{AuthProvider.tsx,RequireRole.tsx}`
  - Shared components (ported from `app-ui.tsx`, `auth-layout.tsx`, `portal-shell.tsx`): `resources/js/components/{app-ui.tsx,auth-layout.tsx,portal-layout.tsx,empty.tsx}`
  - Pages: `resources/js/pages/auth/{Login.tsx,Register.tsx,ForgotPassword.tsx,ResetPassword.tsx}`, `resources/js/pages/Home.tsx`
- Delete: `resources/js/app.js`, `resources/js/bootstrap.js`, `resources/views/welcome.blade.php`

**Interfaces:**
- `lib/api.ts`:
  - `api` axios instance: `baseURL '/api/v1'`, `withCredentials`, `withXSRFToken`, `Accept: application/json`
  - `ensureCsrf()`: GET `/sanctum/csrf-cookie`
  - `apiError(e): string`: first validation message, else `message`
  - on a 401 response it dispatches `window` event `auth:expired`
- `AuthProvider` exposes `useAuth(): { user: User|null, loading, login(email,password), register(data), logout(), refresh() }`, backed by the `['me']` query. The `auth:expired` event clears it and navigates to `/login`.
- `RequireRole({role})`: no user → `/login`; missing role → the "Access not granted" card from `portal-shell.tsx`, or redirect to `user.home`.
- `types/api.ts` mirrors the Resources from Tasks 3–7 (`User, Profile, Person, Appointment, MedicalRecord, Vaccination, Prescription, InventoryItem, StaffRequest, AccessLog, Paginated<T>`).
- Routes: `/` → redirect to `user.home` or `/login`; `/login`, `/register`, `/forgot-password`, `/reset-password`; `/patient/*`, `/doctor/*`, `/pharmacy/*`, `/admin/*` each wrapped in `RequireRole` + `PortalLayout` with the nav items from the source `patient.tsx`/`doctor.tsx`/`pharmacy.tsx`/`admin.tsx`.

- [ ] Step 1: `npm install` the deps; `npx tsc --noEmit` → no errors after implementation.
- [ ] Step 2: Implement the files above; the auth pages match `auth.tsx`/`forgot-password.tsx`/`reset-password.tsx` visually (register replaces `supabase.auth.signUp`).
- [ ] Step 3: Verify: `npm run build` succeeds; `php artisan serve` + `npm run dev`. In the browser:
  - register a new account → lands on `/patient`
  - logout → `/login`
  - log in as the demo admin → `/admin`
  - delete the session cookie and click any nav → redirected to `/login`

### Task 9: SPA portals — patient, doctor, pharmacy, admin screens

**Files:**
- Create:
  - Data hooks: `resources/js/hooks/queries.ts` (TanStack Query hooks + mutations per endpoint)
  - Shared: `resources/js/components/profile-editor.tsx`
  - Patient pages: `resources/js/pages/patient/{Dashboard,Records,Appointments,Profile}.tsx`
  - Doctor pages: `resources/js/pages/doctor/{Dashboard,Patients,Prescribe,Profile}.tsx`
  - Pharmacy pages: `resources/js/pages/pharmacy/{Dashboard,Prescriptions,Inventory,Profile}.tsx`
  - Admin pages: `resources/js/pages/admin/{Dashboard,Staff,Users,Audit}.tsx`

**Interfaces:**
- Consumes: the Task 4–7 endpoints. Each page replaces `usePortal()` and its client-side filtering with the matching endpoint, e.g.:
  - patient dashboard → `/appointments` + `/prescriptions` + `/patients/{me}`
  - doctor Patients → `/patients` + `/patients/{id}`
  - admin dashboard → `/admin/stats`
- Mutations invalidate the affected query keys and show `sonner` toasts using `apiError`.
- Markup and classes are ported from the matching source route file (same filenames under `src/routes/_authenticated/`). `ProfileEditor` keeps the staff-request form (the `request` action).

- [ ] Step 1: Implement the patient pages → manual check with a demo patient: book, cancel, view records/vaccinations, edit profile.
- [ ] Step 2: Implement the doctor pages → manual check: confirm/complete an appointment, open Patient 360, add a record and a vaccination, issue a prescription.
- [ ] Step 3: Implement the pharmacy pages → manual check: dispense (the second click shows an error toast), add stock, edit quantity, low-stock badge.
- [ ] Step 4: Implement the admin pages → manual check: approve a staff request (the user gets the new portal), assign a doctor, users filter, audit log shows the earlier writes, stats.
- [ ] Step 5: `npx tsc --noEmit`, `npm run build`, `php artisan test`, `vendor/bin/pint --test` → all clean. Update `README.md` with the setup steps (`composer install`, `.env`, `php artisan migrate --seed`, `npm install`, `composer run dev`), the demo logins, and the API overview (auth modes: SPA cookie vs `POST /api/v1/auth/token` bearer).
