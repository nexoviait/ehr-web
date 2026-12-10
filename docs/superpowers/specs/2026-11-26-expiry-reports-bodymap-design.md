# EHR-BD — Prescription/report validity, pharmacy codes, test reports and the patient body map

Status: design, awaiting approval · Builds on `2026-11-26-ehr-bd-laravel-design.md` (Laravel 12 API `/api/v1` + React SPA).

## Intent

The client is a diagnostic centre (Best Health Diagnostic). Patients log in to see what their doctors gave them: prescriptions and test reports. They take prescriptions to a pharmacy, and they get an at-a-glance picture of their body showing where their reports and records belong. Prescriptions and test reports are valid for a limited time, so stale ones can't be reused.

## Decisions made by the product owner

1. **3-month validity.** Every prescription and test report is valid for 3 months. Afterwards it is **still shown**, but with an "Expired — 3 months over" label and the expiry date. Nothing is hidden from the patient.
2. **Test reports are uploaded by doctors.** On the patient's 360° page, a doctor uploads a PDF or image with the test name and date. There is no separate lab role.
3. **Body map linked to records.** The figure shows the skeleton plus important organs (lungs, kidneys, liver and others). Parts with records or reports are highlighted. Clicking a part lists that part's records and reports.
4. **Body-part names are bilingual**, Bangla and English.
5. **Rendering is a hand-built inline SVG** (chosen over an image with hotspots, or a 3D model): crisp at any size, no extra libraries, easy to highlight.
6. **The patient's prescription code is required to dispense.** It proves the patient (or someone they gave it to) presented the prescription. Only the patient, and the doctor who issued it, can see the code. The pharmacy queue becomes view-only, and dispensing happens only from a code lookup.
7. **One place for lab results.** "Lab result" is removed as a choice for new clinical notes; all lab results go through test reports. A test report's **file is optional**, so a doctor can type the result values instead (or as well). Existing "Lab result" notes are left as they are and do not expire.

## Proposals by the implementer (owner may correct)

- **Expired prescriptions cannot be dispensed.** The API refuses with 409, and the pharmacy UI shows "Expired on …" instead of a Dispense button.
- **Patients show a prescription code plus QR at the pharmacy.**
  - Each prescription gets a short unique code such as `RX-7K3P9Q`.
  - The QR encodes only that code, never patient data.
  - The pharmacist types or scans the code, which opens exactly that prescription with its validity. USB QR scanners type into the same text box, so no camera code is needed.
- **Clinical notes do not expire.** Only prescriptions and test reports have the validity window.
- **Body-part list:** 29 bone regions and 17 organs (below), with left/right kept separate where it matters clinically. "Left" means the **patient's** left, drawn on the viewer's right, with a small note in the UI.

## Goals

- Validity is enforced in the API, not only in the UI, so the future mobile app inherits it.
- Report files are private: they can only be downloaded through an authorised API call, and never through a public URL.
- One body-part catalogue owned by the backend (enum and endpoint), reused by the web app and later by the mobile app.

## Non-goals and anti-goals

- **Not in scope:** a lab/diagnostic staff role, the 12-body-system examination forms from the presentation, MFA, patient consent controls, or deleting or editing uploaded reports.
- **Anti-goals:**
  - Hiding a patient's own expired records.
  - Exposing report files at guessable public URLs.
  - Putting patient data inside the QR code.
  - A body figure so cluttered or medically wrong that a doctor would be embarrassed to show it.

## Design

### 1. Validity (prescriptions and test reports)

- **Setting:** `config/ehr.php` → `'validity_months' => env('EHR_VALIDITY_MONTHS', 3)`.
- **Exact boundary (implementer's call):** an item is valid through the **end of the expiry day in the clinic time zone** (`ClinicCalendar`). The expiry day is computed with `addMonthsNoOverflow` (30 Nov + 3 months = 28/29 Feb, not 2 Mar). `expires_at` stores that day's 23:59:59 in clinic time, converted to UTC, so the "Valid until {date}" badge and the API's 409 always agree.
- **Prescriptions:** new `expires_at` datetime column, set on creation to `created_at + 3 months`. The migration backfills existing rows the same way.
- **Test reports:** `expires_at` is set to `reported_on + 3 months` (the test date, so a late upload does not extend it).
- **API output:** Resources expose `expires_at` (ISO-8601) and `is_expired` (bool, computed from `now()`).
- **Pharmacy queue (implementer's call):** `GET /prescriptions` gains `?validity=valid|expired` (index on `expires_at`).
  - The pharmacy "To Dispense" queue and dashboard count use `status=issued&validity=valid`, so prescriptions that can never be dispensed don't clog them.
  - A separate "Expired (not dispensed)" list shows the rest. No new status is added; expiry stays computed.
  - Admin stats split issued prescriptions into valid and expired.
- **Dispensing:** `DispensePrescription` adds a check. If the prescription is expired it throws 409 with the message `"Prescription expired on {date}."`. This happens inside the existing row lock.
- **UI:**
  - A valid item shows a green "Valid until {date}" badge.
  - An expired item shows a red "Expired — 3 months over" badge with the date.
  - This applies on the patient Records page, Patient 360°, the pharmacy queue and the lookup result.

### 2. Prescription code and pharmacy lookup

- **Code:** `prescriptions.code` is a unique string of the form `RX-` plus 6 characters from an unambiguous alphabet (no 0/O/1/I). It is generated on creation with a retry on collision, and existing rows are backfilled.
- **Who sees the code:** `PrescriptionResource` includes `code` **only** when the viewer is the prescription's patient or its issuing doctor (who may print it for the patient). It is omitted for pharmacists and admins in every listing, in Patient 360° and in the audit log.
- **Patient view:**
  - A "Show at pharmacy" button opens a dialog with the large code, a QR code (npm `qrcode`, rendered client-side as SVG), the medication details and the validity.
  - A print-friendly layout is included.
- **Lookup endpoint:** `GET /api/v1/prescriptions/lookup?code=RX-XXXXXX`.
  - Pharmacy role only.
  - Case-insensitive, and tolerates a missing `RX-` prefix.
  - Returns 404 if the code is not found.
  - Writes an audit `VIEW` log.
- **Dispensing requires the code:** the endpoint becomes `POST /api/v1/prescriptions/dispense {code}`, replacing `POST /prescriptions/{id}/dispense`.
  - It is pharmacy-only and resolves the code the same way the lookup does.
  - Responses: 404 for an unknown code, 409 if expired or already dispensed. The existing row lock and audit `UPDATE` log are kept.
  - Without the code there is no way to dispense.
- **Pharmacy UI:**
  - A "Find prescription by code" box at the top of the Prescriptions page.
  - The result card shows a Dispense button, disabled with a reason when the prescription is expired or already dispensed.
  - The queue lists (to dispense / expired / dispensed) stay for awareness and stock preparation, but have **no Dispense button** and no code.

### 3. Test reports

- **Table `test_reports`:**
  - `id` (uuid)
  - `patient_id` → users
  - `uploaded_by` → users (doctor)
  - `test_name` (string 200)
  - `reported_on` (date)
  - `body_part` (nullable string, a BodyPart key)
  - `result_text` (nullable text, max 20000): typed result values
  - `notes` (nullable text, max 2000)
  - `file_path`, `file_name` (original name), `mime_type`, `file_size`: all nullable, because the file is optional
  - At least one of the file or `result_text` is required.
  - `expires_at` (datetime)
  - timestamps
  - index `(patient_id, reported_on)`
- **Storage:** the private `local` disk at `test-reports/{patient_id}/{uuid}.{ext}`. Files are never stored under `public/`.
- **Endpoints:**

  | Method | Path | Who | Notes |
  |---|---|---|---|
  | GET | `/patients/{patient}/test-reports` | patient themself, assigned doctor, admin (existing `canAccessPatient`) | |
  | POST | `/patients/{patient}/test-reports` | doctor with `writeClinical` | multipart; `file` is optional (pdf/jpg/jpeg/png, max 10 MB) and `result_text` is optional, but one of the two is required (422 otherwise); `test_name` required; `reported_on` is a `Y-m-d` date, not in the future (clinic calendar), and may be older than 3 months (the report is then stored already expired); `body_part` is an optional enum value; `notes` optional |
  | GET | `/test-reports/{report}/file` | same as the list | streams the file with `Content-Disposition: inline; filename=…`; writes an audit `VIEW` log; 404 when the report has no file |

- **Patient 360°:** `PatientResource` gains `test_reports`. Pharmacists have no access.
- **Retiring the "Lab result" note kind:** `StoreMedicalRecordRequest` accepts only `Clinical note` and `Diagnosis` for new notes. The `RecordKind::LabResult` case stays in the enum, so existing rows still load and display. The doctor's note form drops the option, and the Patient 360° page points doctors to "Test Reports" for lab results.
- **Audit:** `INSERT` on upload (through the existing observer) and `VIEW` on download. The admin audit page shows a "viewed" verb.
- **UI:**
  - The doctor's Patient 360° page gets an upload form and a list.
  - The patient's Records page gets a "Test Reports" section with Open/Download and the validity badge.
  - Downloads fetch through axios as a blob, because the session cookie is needed, then open in a new tab or save.

### 4. Body parts and the body map

- **Catalogue:** `App\Enums\BodyPart`, a string enum with `labelEn()`, `labelBn()`, `group()` (`bone` or `organ`) and `side()` (`left`, `right` or null). It is exposed through `GET /api/v1/body-parts` as `[{key, en, bn, group, side}]` for any signed-in user. The backend validates against the enum.
- **Linking:** a nullable `body_part` column on `medical_records` and `test_reports`. The doctor's "Add record" and "Upload report" forms get an optional "Body part" select, grouped Bones/Organs and labelled "বাম ফুসফুস · Left lung". `MedicalRecordResource` and `TestReportResource` expose `body_part`.
- **Bones (29):**
  - Head and neck: skull, mandible (jaw), cervical spine
  - Shoulder girdle: clavicle L/R, scapula L/R
  - Chest and back: sternum, ribs, thoracic spine, lumbar spine
  - Arms: humerus L/R, forearm (radius and ulna) L/R, hand L/R
  - Pelvis: pelvis, sacrum and coccyx, hip joint L/R (added: hip fractures and arthritis are common report sites)
  - Legs: femur L/R, knee (patella) L/R, lower leg (tibia and fibula) L/R, foot L/R
- **Organs (17):**
  - Head and neck: brain, eyes, thyroid
  - Chest: lung L/R, heart
  - Abdomen: liver, gallbladder, stomach, spleen, pancreas, kidney L/R, small intestine, large intestine
  - Pelvis: urinary bladder, reproductive organs
- **Body map component (`resources/js/components/body-map/`):**
  - A front-view SVG, with each part a `<g data-part="key">` shape.
  - Layer toggle: হাড় / Bones, অঙ্গ / Organs, সব / All. The default is All, with organs drawn semi-transparent over the skeleton.
  - Hovering or focusing shows a tooltip with the Bangla and English name.
  - Parts that have records or reports are filled in the primary colour, with a count badge in the side list.
  - Clicking a part opens a panel listing that part's records and reports (with validity badges and Open buttons).
  - It is keyboard accessible: parts are focusable, and Enter opens the panel. There is also a text list of all parts below the figure for screen readers and small phones.
- **Placement:** at the top of the patient Dashboard ("My Body / আমার শরীর"). Doctors see the same component, read-only, on Patient 360° for the selected patient.

## Testing

- **Feature tests (TDD):**
  - Expiry is computed and backfilled.
  - Dispensing an expired prescription returns 409.
  - Dispensing requires the code: no code-less endpoint exists, the code is hidden from pharmacy and admin listings, and it is visible to the patient and the issuing doctor.
  - A test report with neither a file nor result text returns 422.
  - A new "Lab result" note returns 422, while existing Lab result notes still load.
  - The lookup is pharmacy-only, case-insensitive, returns 404 for an unknown code, and writes an audit log.
  - Report upload: doctor-only, assigned patient only, file type and size limits enforced.
  - Report download: allowed for patient, doctor and admin; 403 for a pharmacist or other patient; 404 when the file is missing; writes an audit log.
  - The body-part enum is validated.
  - The `/body-parts` endpoint returns every case with both labels.
  - Use `Storage::fake('local')` for files.
- **Frontend:** a type check, a build, and a manual check of the body map at desktop and phone widths.

## Left to the builder

- The exact SVG artwork (simple, recognisable, medically sensible proportions).
- The QR size and print styling.
- The random-code generator details.
- The Bangla label wording, using standard Bangla medical terms (e.g. ফুসফুস, যকৃৎ/লিভার, বৃক্ক/কিডনি, ঊর্বাস্থি/ফিমার). Common words are preferred where patients wouldn't know the formal term.
