# EHR-BD — Laravel rebuild of the mobile-to-webflow portal

## Intent
Port the Lovable/Supabase health portal at `E:\mobile-to-webflow` into this Laravel 12 app, backed by a real
database. All features are exposed through a versioned REST API so a future mobile app reuses the same backend.

## Goals
- Four portals with feature parity: Patient, Doctor, Pharmacy, Admin.
- API-first: every screen talks to `/api/v1/*`; no business logic in the frontend.
- Standard Laravel structure: migrations, models, Form Requests, Policies, API Resources, thin controllers, Action classes.
- Same look and colour scheme as the source app.

## Non-goals / anti-goals
- No Supabase, no Blade-rendered pages (only one Blade shell that mounts the SPA).
- Never show fake data as if it were live; seeders are clearly labelled fictional demo data.
- Must not lose the Postgres rules (RLS, triggers, RPCs) — each one moves into Laravel.

## Approaches considered
1. **React SPA in `resources/js` + Sanctum API (chosen).** Reuses the existing React UI and keeps the logic in one place (the API), which the mobile app will share.
2. Blade + Livewire. Throws away the working UI and puts logic in the views, which a mobile app can't use.
3. Inertia. Couples pages to server-side controllers, so a separate API would still be needed for mobile.

## Decided
- Auth: Laravel Sanctum. SPA uses cookie/session auth (stateful domains); mobile uses `POST /api/v1/auth/token` personal access tokens. Same routes.
- DB: MySQL (XAMPP), UUID primary keys (`HasUuids`).
- Roles: `user_roles` table (a user can hold several roles). Public registration = patient; staff roles only through an admin-approved staff request.
- Rules ported from Postgres:
  - `can_access_patient` → `User::canAccessPatient()`, used by the Policies.
  - Appointments: must be in the future when booked; details can't change after booking; patients can only cancel; closed appointments are locked; confirming or completing one auto-creates the care assignment; a doctor can't be double-booked for an active slot.
  - Dispense: pharmacy only, `issued` → `dispensed` only, done atomically.
  - Staff review: admin only, pending requests only; approving grants the role.
  - Audit: writes to medical records and prescriptions log to `access_logs`.
  - Directory: users can see doctor names; pharmacists can see the names of patients who have prescriptions.
- Responses: JSON API Resources with a consistent error envelope; `/api/v1` prefix.

## Left to the builder
- Folder layout under `resources/js`, the component split, and the toast/routing libraries (keep the source's choices where practical).
- Pagination sizes, rate limiting, and the extra indexes.
