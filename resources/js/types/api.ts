/** Mirrors the Laravel API Resources under app/Http/Resources. */

export type Role = "patient" | "doctor" | "pharmacy" | "lab" | "admin";
export type AppointmentStatus = "requested" | "confirmed" | "completed" | "cancelled";
export type PrescriptionStatus = "issued" | "dispensed";
export type StaffRequestStatus = "pending" | "approved" | "rejected";
export type RecordKind = "Clinical note" | "Lab result" | "Diagnosis";
/** Kinds a doctor may choose for a new note (lab results go in test reports). */
export type NewRecordKind = Exclude<RecordKind, "Lab result">;

export interface Profile {
  phone: string;
  date_of_birth: string | null;
  gender: string;
  blood_group: string;
  allergies: string;
  address: string;
  nid_number: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  height_cm: number | null;
  weight_kg: number | null;
  occupation: string;
  marital_status: string;
  chronic_conditions: string;
  current_medications: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  /** Signed-in-only URL of the profile photo, or null. */
  avatar_url: string | null;
  roles: Role[];
  home: string;
  profile: Profile | null;
  /** Present for doctors only. */
  doctor_profile?: DoctorProfile | null;
  /** False once an administrator deactivates the account (it can't sign in). */
  is_active?: boolean;
  disabled_at?: string | null;
  created_at: string;
}

export interface Person {
  id: string;
  name: string;
}

export interface Appointment {
  id: string;
  status: AppointmentStatus;
  reason: string;
  scheduled_at: string;
  patient: Person;
  doctor: Person;
  can_cancel: boolean;
  created_at: string;
}

/** GET /doctor/overview: the signed-in doctor's day, decisions waiting and fresh lab results. */
export interface DoctorOverview {
  date: string; // clinic day, YYYY-MM-DD
  today: { total: number; completed: number; remaining: number; next: Appointment | null; appointments: Appointment[] };
  pending_requests: number;
  stale_requests: number;
  overdue: number;
  renewals_pending: number;
  patients: number;
  prescriptions: { today: number; last_7_days: number };
  week: { date: string; confirmed: number; requested: number; completed: number }[];
  lab_results: { id: string; report_no: string; test_name: string; reported_on: string; patient: Person; results: number; abnormal: number }[];
}

/** GET /lab/overview: the technician's own work (an administrator sees the whole lab). */
export interface LabOverview {
  date: string;
  today: { count: number; abnormal: number };
  week_total: number;
  week_abnormal: number;
  month_total: number;
  patients_month: number;
  daily: { date: string; count: number; abnormal: number }[];
  flagged: { id: string; report_no: string; test_name: string; reported_on: string; patient: Person; results: number; abnormal: number }[];
  top_tests: { name: string; count: number }[];
}

/** GET /site (public) and GET /admin/settings: branding, contact details and page text. */
export interface SiteSettings {
  site_name: string;
  site_tagline: string | null;
  login_headline: string | null;
  login_subtitle: string | null;
  help_desk_title: string | null;
  help_desk_phone: string | null;
  clinic_name: string | null;
  clinic_tagline: string | null;
  clinic_licence: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  receipt_footer: string | null;
  report_footer: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  /** Administrators only: the lab report signature as an embedded image (never a public URL). */
  signature_preview?: string | null;
}

export interface MedicalRecord {
  id: string;
  patient_id: string;
  title: string;
  kind: RecordKind;
  body_part: string | null;
  content: string;
  status: string;
  author: Person;
  created_at: string;
}

export interface Vaccination {
  id: string;
  patient_id: string;
  vaccine: string;
  dose: string | null;
  administered_on: string;
  /** When the next dose is due, if any (YYYY-MM-DD). */
  next_due_on: string | null;
  provider: string;
  /** "self": the patient entered it; "clinic": a clinician recorded it. */
  source: "self" | "clinic";
  recorded_by: Person | null;
  can_delete: boolean;
  created_at: string;
}

export interface Prescription {
  id: string;
  /** Pharmacy code; present only for the patient, the issuing doctor, or after a code lookup. */
  code?: string;
  status: PrescriptionStatus;
  expires_at: string;
  is_expired: boolean;
  diagnosis: string | null;
  advice: string | null;
  /** The medicines on this slip, in the order the doctor wrote them. */
  items: PrescriptionItem[];
  patient: Person;
  doctor: Person;
  dispensed_by: Person | null;
  dispensed_at: string | null;
  created_at: string;
  /** The latest renewal request, when the prescription list was asked for it. */
  renewal?: RenewalSummary | null;
}

/** One medicine line on a prescription. */
export interface PrescriptionItem {
  id: string;
  medication: string;
  dosage: string;
  duration: string;
  instructions: string | null;
}

/** What the doctor sends for one medicine line. */
export type PrescriptionItemInput = Omit<PrescriptionItem, "id" | "instructions"> & { instructions: string };

export type RenewalStatus = "pending" | "approved" | "declined";

export interface RenewalSummary {
  id: string;
  status: RenewalStatus;
  doctor_note: string | null;
  new_prescription_id: string | null;
  created_at: string;
  decided_at: string | null;
}

/** A patient's request that the issuing doctor renew an expired or used-up prescription. */
export interface PrescriptionRenewal {
  id: string;
  status: RenewalStatus;
  patient_note: string | null;
  doctor_note: string | null;
  decided_at: string | null;
  created_at: string;
  prescription: Prescription;
  new_prescription: Prescription | null;
  patient: Person;
  doctor: Person;
}

export interface Patient {
  id: string;
  name: string;
  email: string;
  profile: Profile | null;
  records?: MedicalRecord[];
  prescriptions?: Prescription[];
  vaccinations?: Vaccination[];
  test_reports?: TestReport[];
  appointments?: Appointment[];
}

export interface StaffRequest {
  id: string;
  role: StaffRole;
  status: StaffRequestStatus;
  credentials: string;
  user?: { id: string; name: string; email: string };
  reviewed_by: Person | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AccessLog {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  actor: Person | null;
  patient: Person | null;
  created_at: string;
}

export interface AdminStats {
  users: number;
  appointments_completed_week: number;
  patients: number;
  doctors: number;
  pharmacists: number;
  lab_technicians: number;
  appointments_total: number;
  appointments_upcoming: number;
  prescriptions_issued_valid: number;
  prescriptions_issued_expired: number;
  prescriptions_dispensed: number;
  records: number;
  pending_staff_requests: number;
  /** Completed consultations per clinic day, last 30 days, oldest first. */
  completed_daily: { date: string; count: number }[];
}

export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
  links: { next: string | null; prev: string | null };
}

export interface Wrapped<T> {
  data: T;
}

/** Roles someone can apply for through a staff application. */
export type StaffRole = "doctor" | "pharmacy" | "lab";

export type ResultFlag = "low" | "normal" | "high";

/** One measured value on a lab report; the flag is worked out by the server from the range. */
export interface TestResult {
  id: string;
  parameter: string;
  value: string;
  unit: string | null;
  reference_range: string | null;
  flag: ResultFlag | null;
}

export type TestResultInput = { parameter: string; value: string; unit: string; reference_range: string };

export interface TestReport {
  id: string;
  /** Printed on the PDF, e.g. TR-261128-7K3P9. */
  report_no: string;
  patient_id: string;
  /** Present in lab listings. */
  patient?: Person;
  test_name: string;
  specimen: string | null;
  referred_by: Person | null;
  results: TestResult[];
  reported_on: string;
  body_part: string | null;
  result_text: string | null;
  notes: string | null;
  has_file: boolean;
  file_name: string | null;
  mime_type: string | null;
  file_size: number | null;
  uploaded_by: Person;
  expires_at: string;
  is_expired: boolean;
  created_at: string;
}

/** Identity-only patient match for the lab desk. */
export interface LabPatient {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  gender: string | null;
  age: number | null;
}

export interface LabTemplate {
  code: string;
  name: string;
  specimen: string;
  parameters: { parameter: string; unit: string | null; reference_range: string | null }[];
}

export interface BodyPartInfo {
  key: string;
  en: string;
  bn: string;
  group: "bone" | "organ";
  side: "left" | "right" | null;
}

export interface Department {
  id: string;
  slug: string;
  name: string;
  name_bn: string;
  doctor_count?: number;
}

/** A doctor as shown when booking (no contact details or registration number). */
export interface DoctorCard {
  id: string;
  name: string;
  avatar_url: string | null;
  department: Department | null;
  specialization: string | null;
  qualifications: string | null;
  designation: string | null;
  workplace: string | null;
  experience_years: number | null;
  bio: string | null;
}

/** A doctor's own professional profile (on /me and /profile). */
export interface DoctorProfile {
  department: Department | null;
  specialization: string | null;
  qualifications: string | null;
  designation: string | null;
  workplace: string | null;
  experience_years: number | null;
  bmdc_number: string | null;
  bio: string | null;
}

/** One working weekday (clinic time, "HH:mm"). weekday: 0 = Sunday … 6 = Saturday. */
export interface ScheduleDay {
  weekday: number;
  start: string;
  end: string;
  break_start: string | null;
  break_end: string | null;
}

/** A doctor's weekly consultation hours; `custom: false` means clinic default hours apply. */
export interface WeeklySchedule {
  custom: boolean;
  slot_minutes: number;
  days: ScheduleDay[];
}

export interface TimeOff {
  id: string;
  starts_on: string;
  ends_on: string;
  reason: string | null;
}

export interface DayAvailability {
  date: string;
  timezone: string;
  open: boolean;
  reason: string | null;
  slots: { time: string; available: boolean }[];
  taken: string[];
}

export interface ScheduleSummary {
  working_weekdays: number[];
  slot_minutes: number;
  time_off: TimeOff[];
}

/** A doctor as administrators see them. */
export interface AdminDoctor extends DoctorCard {
  email: string;
  bmdc_number: string | null;
  schedule: WeeklySchedule;
  upcoming_time_off: number;
}
