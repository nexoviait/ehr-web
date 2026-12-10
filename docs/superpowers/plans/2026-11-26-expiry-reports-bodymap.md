# Validity, Pharmacy Codes, Test Reports & Body Map — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 3-month validity to prescriptions and test reports, code-gated pharmacy dispensing with a QR, doctor-uploaded test reports, and a bilingual skeleton-and-organs body map linked to records.

**Architecture:** Laravel API (`/api/v1`) owns every rule: validity, code visibility, the dispense gate, file access and the body-part catalogue. The React SPA renders them. Patterns already in the codebase are kept: FormRequest + Policy + Action + Resource + feature tests first.

**Tech Stack:** Laravel 12, Sanctum, MySQL/MariaDB (tests on SQLite), React 19 + TS, TanStack Query, Tailwind v4, npm `qrcode`.

**Spec:** `docs/superpowers/specs/2026-11-26-expiry-reports-bodymap-design.md` (approved by the owner: "do it your way, keep it standard").

## Global Constraints
- **Validity:** `config('ehr.validity_months')`, default 3. An item is valid through the end of the expiry day in `config('app.clinic_timezone')`. The expiry day is computed with `addMonthsNoOverflow`.
- **Prescription code:** `RX-` + 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. The QR encodes only the code. The code is visible only to the patient and the issuing doctor.
- **Dispensing:** only via `POST /prescriptions/dispense {code}`. Expired or already dispensed returns 409, an unknown code returns 404.
- **Report file:** optional; pdf/jpg/jpeg/png, max 10 MB, private `local` disk. A report needs a file **or** `result_text`.
- **New notes:** may not use the kind "Lab result". Old rows stay readable.
- **Body parts:** 29 bones + 17 organs, bilingual, keys are `snake_case` with a `_left`/`_right` suffix.
- **No git repo:** after each task, run `php artisan test` and `vendor/bin/pint --test` instead of committing.

## Review Focus
- **Expiry-day boundary:** at 23:59 clinic time on the expiry day an item is still valid, and at 00:00 the next day it is expired. Test in Task 1.
- **Disguised upload:** a `.pdf` whose content isn't a PDF must be rejected (server-side MIME sniffing via the `mimes` rule). Test in Task 4.
- **Code leak:** the pharmacy queue, admin views, Patient 360° for a non-issuing doctor, and audit entries must never contain `code`. Test in Task 2.
- **PHP upload limit:** XAMPP `upload_max_filesize`/`post_max_size` below 10 MB makes uploads fail before validation. Check and report it in Task 7 (don't edit php.ini).
- **Empty body map:** a patient with no linked records sees the figure with nothing highlighted and a hint, not an error. Manual check in Task 6.

---

### Task 1: Validity core + prescription code fields
**Files:**
- Create: `config/ehr.php`, `app/Support/Validity.php`, migration `2026_11_27_100000_add_validity_and_code_to_prescriptions.php`
- Modify: `app/Models/Prescription.php`, `app/Http/Resources/PrescriptionResource.php`, `app/Http/Controllers/Api/V1/PrescriptionController.php`, `database/factories/PrescriptionFactory.php`
- Test: `tests/Feature/Api/ValidityTest.php`

**Interfaces (produces):**
- `Validity::expiresAt(CarbonInterface|string $issued): CarbonImmutable` returns 23:59:59 clinic time, as UTC.
- `Prescription`:
  - `isExpired(): bool`
  - scopes `valid()` and `expired()`
  - `static generateCode(): string`
  - a `creating` hook that fills `code` and `expires_at`
- Resource fields: `expires_at`, `is_expired`, `code` (only when viewer id ∈ {patient_id, doctor_id}).
- Index filter: `?validity=valid|expired`.

- [ ] Write the tests:
  - `test_expires_at_is_end_of_clinic_day_three_months_later`: issued 2026-11-30 10:00 UTC → valid at 2027-02-28 17:59:59 UTC (23:59:59 Dhaka), expired at 2027-02-28 18:00:00 UTC
  - `test_new_prescription_gets_unique_code_and_expiry`
  - `test_validity_filter`
  - `test_code_visible_to_patient_and_issuing_doctor_only` (pharmacist index has no `code` key)
- [ ] Run them → FAIL. Implement. The migration adds nullable columns, backfills (`code` via a loop, `expires_at` via `Validity`), then adds a unique index on `code` and an index on `expires_at`.
- [ ] `php artisan test` → PASS.

### Task 2: Code lookup, code-gated dispense, admin stats
**Files:**
- Modify: `routes/api.php`, `app/Actions/Pharmacy/DispensePrescription.php`, `app/Http/Controllers/Api/V1/DispensePrescriptionController.php`, `app/Http/Controllers/Api/V1/Admin/StatsController.php`, `app/Support/Audit.php`, `app/Policies/PrescriptionPolicy.php`
- Create: `app/Http/Controllers/Api/V1/PrescriptionLookupController.php`, `app/Http/Requests/PrescriptionCodeRequest.php`
- Test: `tests/Feature/Api/PharmacyTest.php` (rewrite the dispense tests)

**Interfaces:**
- `Prescription::findByCode(string $input): ?Prescription` normalises case and the optional `RX-` prefix.
- `GET /prescriptions/lookup?code=` → PrescriptionResource (with `code`, because the pharmacist supplied it), plus an audit `VIEW` log.
- `POST /prescriptions/dispense {code}`. The old `/prescriptions/{id}/dispense` route is removed.
- `Audit::record('VIEW', $model)`.
- Stats replace `prescriptions_issued` with `prescriptions_issued_valid` and `prescriptions_issued_expired`.

- [ ] Write the tests:
  - `test_lookup_by_code_case_insensitive_without_prefix`
  - `test_lookup_unknown_code_404`
  - `test_lookup_pharmacy_only`
  - `test_lookup_writes_view_audit`
  - `test_dispense_by_code`
  - `test_dispense_expired_409`
  - `test_dispense_twice_409`
  - `test_old_id_dispense_route_gone`
  - `test_audit_log_never_contains_code`
  - update `AdminTest::test_stats_counts`
- [ ] Run → FAIL. Implement. Run the full suite → PASS.

### Task 3: Body-part catalogue + record kinds
**Files:**
- Create: `app/Enums/BodyPart.php`, `app/Http/Controllers/Api/V1/BodyPartController.php`, migration `2026_11_27_100100_add_body_part_to_medical_records.php`
- Modify: `app/Models/MedicalRecord.php`, `app/Http/Requests/StoreMedicalRecordRequest.php`, `app/Http/Resources/MedicalRecordResource.php`, `routes/api.php`
- Test: `tests/Feature/Api/BodyPartTest.php`

**Interfaces:**
- `BodyPart` (string enum, 46 cases) with `labelEn()`, `labelBn()`, `group(): 'bone'|'organ'` and `side(): ?string`.
- `GET /body-parts` → `{data: [{key, en, bn, group, side}]}`.
- `medical_records.body_part` (nullable).

- [ ] Write the tests:
  - `test_catalogue_has_29_bones_and_17_organs_with_both_labels`
  - `test_record_accepts_valid_body_part`
  - `test_record_rejects_unknown_body_part`
  - `test_new_lab_result_note_rejected_existing_still_listed`
- [ ] Run → FAIL. Implement. Run → PASS.

### Task 4: Test reports API
**Files:**
- Create:
  - migration `2026_11_27_100200_create_test_reports_table.php`
  - `app/Models/TestReport.php` (audited, `creating` hook sets `expires_at` from `reported_on`)
  - `database/factories/TestReportFactory.php`
  - `app/Http/Requests/StoreTestReportRequest.php`
  - `app/Http/Controllers/Api/V1/TestReportController.php` (index, store) and `TestReportFileController.php`
  - `app/Http/Resources/TestReportResource.php`
- Modify: `app/Models/User.php` (`testReports()`), `PatientController::show`, `PatientResource`, `routes/api.php`
- Test: `tests/Feature/Api/TestReportTest.php` (uses `Storage::fake('local')`)

**Interfaces:**
- `TestReportResource`: `{id, patient_id, test_name, reported_on, body_part, result_text, notes, has_file, file_name, mime_type, file_size, uploaded_by: Person, expires_at, is_expired, created_at}`
- Routes: `GET|POST /patients/{patient}/test-reports`, `GET /test-reports/{testReport}/file`

- [ ] Write the tests:
  - `test_doctor_uploads_pdf_for_assigned_patient`: file stored under `test-reports/{patient}/`, audit INSERT written
  - `test_text_only_report_allowed`
  - `test_neither_file_nor_text_422`
  - `test_wrong_type_or_disguised_file_422`
  - `test_over_10mb_422`
  - `test_unassigned_doctor_403`
  - `test_pharmacist_cannot_list_or_download_403`
  - `test_patient_downloads_own_file_with_view_audit`
  - `test_download_without_file_404`
  - `test_report_expires_three_months_after_reported_on`
  - `test_patient_360_includes_test_reports`
- [ ] Run → FAIL. Implement. Run the full suite → PASS.

### Task 5: SPA — validity, reports, pharmacy code flow
**Files:**
- Modify: `resources/js/types/api.ts`, `hooks/queries.ts`, `pages/patient/Records.tsx`, `pages/doctor/Patients.tsx`, `pages/pharmacy/Prescriptions.tsx`, `pages/pharmacy/Dashboard.tsx`, `pages/admin/Dashboard.tsx`, `pages/admin/Audit.tsx`, `pages/patient/Dashboard.tsx`
- Create: `components/validity-badge.tsx`, `components/prescription-pass.tsx` (code + QR dialog, printable), `lib/download.ts` (authorised blob open)
- Dependency: `npm i qrcode @types/qrcode`

- [ ] Implement. `npx tsc --noEmit` and `npm run build` → clean.

### Task 6: Body map
**Files:**
- Create: `resources/js/components/body-map/BodyMap.tsx` (SVG + layers + tooltip + side panel + accessible list), `body-map/shapes.tsx` (`key → SVG element`), `hooks` `useBodyParts`
- Modify: `pages/patient/Dashboard.tsx` (top, "My Body / আমার শরীর"), `pages/doctor/Patients.tsx` (read-only on 360)

- [ ] Every catalogue key has a shape. A dev-only `console.warn` for missing shapes is acceptable.
- [ ] `tsc` and build clean. Visual check at desktop and phone widths via a screenshot, if a browser is available; otherwise report that it wasn't checked.

### Task 7: Verify on MariaDB and finish
- [ ] `php artisan migrate` on `ehr_bd`. Run the suite on a temporary `ehr_bd_test` database, then drop it.
- [ ] `vendor/bin/pint`, `php artisan test`, `tsc`, build.
- [ ] Check `php -i` for `upload_max_filesize` and `post_max_size`, and report them.
- [ ] Re-seed decision: add demo test reports and body-part tags to `DemoSeeder` (text-only reports, so no files are needed).
- [ ] Update the README (endpoints, the code-gated dispensing flow).
- [ ] Final review by a fresh reviewer.
