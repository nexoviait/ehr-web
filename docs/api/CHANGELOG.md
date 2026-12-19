# EHR-BD API changelog

Base URL: `https://ehr.bestdiagnostic.com.bd/api/v1`. Full reference: `EHR-BD-API-Guide.pdf`,
`openapi.json` and the Postman collection in this folder.

## 2026-12-19

No breaking changes. Adds what Google Play and the App Store ask for: in-app account deletion and
public links for the store listing.

### Delete account

| Endpoint | Change |
|---|---|
| `DELETE /account` | **New.** Body `{ "password": "…" }`. Permanently deletes the signed-in patient account. `200 { "message": "Your account has been deleted." }`. `422` on `password` if it is missing or wrong. `403` for staff accounts (an administrator closes them). Limited to 6 tries a minute. |

After a successful call every token of the account is revoked: discard the stored token and show the
sign-in screen. Name, email, password, profile, photo and notifications are erased and upcoming
appointments are cancelled. Medical records, prescriptions, lab reports, vaccinations and past
appointments are kept, no longer linked to a name, because the clinic must keep them by law. The
email address can be registered again.

`POST /admin/users/{user}/activate` returns `409` for an account its owner deleted.

### Public links and app logo

No sign-in needed:

| What | URL |
|---|---|
| Delete account page | `https://ehr.bestdiagnostic.com.bd/delete-account` |
| Terms & Conditions | `https://ehr.bestdiagnostic.com.bd/terms` |
| Privacy Policy | `https://ehr.bestdiagnostic.com.bd/privacy-policy` |
| App logo, 512 × 512 PNG | `https://ehr.bestdiagnostic.com.bd/api/v1/site/app-logo` (new endpoint `GET /site/app-logo`; `404` until a logo is uploaded in Settings) |

## 2026-12-10

No breaking changes. Every change adds something; existing patient, doctor, pharmacy and lab
clients keep working unchanged.

### Administrators can work every desk

An account with the `admin` role can now do what doctors, pharmacists and patients do. Anything
an administrator writes is recorded under the administrator's own account.

| Endpoint | Change |
|---|---|
| `GET /doctor/overview` | Administrators who are not doctors get `200` instead of `403`. The figures cover the whole clinic (all doctors), and `patients` is the number of registered patients. Doctors still see only their own practice. |
| `POST /patients/{patient}/records`<br>`POST /prescriptions`<br>`POST /patients/{patient}/vaccinations` | Administrators may write for any **patient** account. Writing for an account without the patient role returns `403`. A prescription issued by an administrator has `doctor.id` = the administrator. |
| `DELETE /patients/{patient}/vaccinations/{vaccination}` | Administrators may remove any entry. |
| `POST /prescription-renewals/{renewal}/approve`<br>`POST /prescription-renewals/{renewal}/decline` | Administrators may decide any request. The new prescription from an approval is issued in the name of whoever approved it. |
| `POST /prescriptions/{prescription}/renewals` | Administrators may request a renewal on the patient's behalf. |
| `GET /prescriptions/lookup`<br>`POST /prescriptions/dispense` | Administrators may look up and dispense (before, pharmacists only). |
| Prescription objects | `code` is now also returned to administrators. |
| Renewal objects | `new_prescription.doctor` (`id`, `name`) is now included: who issued the renewed prescription. |

### Appointments

- `POST /appointments` takes an optional `patient_id` (uuid), so an administrator can book for a patient.
  - Required when the caller is not a patient themself.
  - The account must be a patient: otherwise `422` on `patient_id` ("Choose a patient account.").
  - A patient sending `patient_id` gets `403`. Patients always book for themselves.
- `GET /appointments` takes an optional `patient_id` filter. It only narrows what the caller may already see; it never widens it.

### Site settings (administrators)

- New text fields in `GET/PUT /admin/settings` (and in public `GET /site`):
  - `signatory_name` (max 120)
  - `signatory_title` (max 200)
- New image kind `signature` for `POST /admin/settings/signature` (multipart, field `file`) and `DELETE /admin/settings/signature`.
  - Accepted: PNG, JPG or WebP, up to 1 MB, 60–3000 px wide.
- `GET /admin/settings` returns `signature_preview`: the image as a `data:` URI, or `null`.
  - The signature is private. It is not in `GET /site` and has no public URL: `GET /site/signature` returns `404`.

### Lab report PDF

`GET /test-reports/{testReport}/pdf` keeps the same request and response; only the document changed:

- new letterhead
- the uploaded signature, signatory name and designation, fixed at the foot of each page
