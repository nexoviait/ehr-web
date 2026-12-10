import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, apiError } from "@/lib/api";
import type {
  AccessLog, AdminDoctor, DoctorOverview, LabOverview, LabPatient, LabTemplate, StaffRole, AdminStats, BodyPartInfo, DayAvailability, Department, DoctorCard, DoctorProfile, ScheduleSummary, TimeOff, WeeklySchedule, NewRecordKind, TestReport, Appointment, AppointmentStatus, MedicalRecord, Paginated, Patient,
  Prescription, PrescriptionItemInput, PrescriptionRenewal, PrescriptionStatus, Profile, RenewalStatus, Role, StaffRequest, StaffRequestStatus, User,
  Wrapped,
} from "@/types/api";

/** Query keys, grouped so a mutation can invalidate a whole family. */
export const keys = {
  me: ["me"] as const,
  doctors: ["directory", "doctors"] as const,
  appointments: (p: object) => ["appointments", p] as const,
  patients: (p: object) => ["patients", "list", p] as const,
  patient: (id: string) => ["patients", id] as const,
  prescriptions: (p: object) => ["prescriptions", p] as const,
  staffRequests: (p: object) => ["staff-requests", p] as const,
  users: (p: object) => ["admin", "users", p] as const,
  stats: ["admin", "stats"] as const,
  audit: (p: object) => ["admin", "audit", p] as const,
};

const get = <T,>(url: string, params?: object) => api.get<T>(url, { params }).then((r) => r.data);

/** Lists are paginated server-side; screens show one page and read totals from `meta.total`. */
type Page = { page?: number; per_page?: number };

// ------------------------------------------------------------------ Queries

/** Doctors with professional details; filter by department id and/or free-text search. */
export const useDoctors = (p: { department?: string; search?: string } = {}) => {
  const params = Object.fromEntries(Object.entries(p).filter(([, v]) => v));
  return useQuery({
    queryKey: [...keys.doctors, params],
    queryFn: () => get<Wrapped<DoctorCard[]>>("/directory/doctors", params).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
};

export const useDepartments = () =>
  useQuery({ queryKey: ["departments"], queryFn: () => get<Wrapped<Department[]>>("/departments").then((r) => r.data), staleTime: 5 * 60_000 });

/** `when: "upcoming"` = not yet started (soonest first); `"past"` = already happened (newest first). */
export const useAppointments = (p: Page & { status?: AppointmentStatus[]; as?: "doctor" | "patient"; patient_id?: string; when?: "upcoming" | "past" } = {}) => {
  const params = { ...p, status: p.status?.join(",") };
  return useQuery({ queryKey: keys.appointments(params), queryFn: () => get<Paginated<Appointment>>("/appointments", params), placeholderData: keepPreviousData });
};

/** The doctor's dashboard in one read; refreshed every minute so "next patient" stays current. */
export const useDoctorOverview = () =>
  useQuery({ queryKey: ["doctor", "overview"], queryFn: () => get<Wrapped<DoctorOverview>>("/doctor/overview").then((r) => r.data), refetchInterval: 60_000 });

export const usePatients = (p: Page & { search?: string } = {}) =>
  useQuery({ queryKey: keys.patients(p), queryFn: () => get<Paginated<Patient>>("/patients", { ...p, search: p.search || undefined }), placeholderData: keepPreviousData });

export const usePatient = (id: string | null | undefined) =>
  useQuery({
    queryKey: keys.patient(id ?? ""),
    queryFn: () => get<Wrapped<Patient>>(`/patients/${id}`).then((r) => r.data),
    enabled: !!id,
  });

export const usePrescriptions = (p: Page & { status?: PrescriptionStatus; validity?: "valid" | "expired" } = {}) =>
  useQuery({ queryKey: keys.prescriptions(p), queryFn: () => get<Paginated<Prescription>>("/prescriptions", p), placeholderData: keepPreviousData });

export const useRenewals = (p: Page & { status?: RenewalStatus; as?: "doctor" } = {}) =>
  useQuery({ queryKey: ["prescription-renewals", p], queryFn: () => get<Paginated<PrescriptionRenewal>>("/prescription-renewals", p), placeholderData: keepPreviousData });


export const useStaffRequests = (p: Page & { status?: StaffRequestStatus; role?: StaffRole | ""; search?: string } = {}) => {
  const params = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== "" && v !== undefined));
  return useQuery({ queryKey: keys.staffRequests(params), queryFn: () => get<Paginated<StaffRequest>>("/staff-requests", params), placeholderData: keepPreviousData });
};

export type UserSort = "name" | "-name" | "created_at" | "-created_at";

export const useAdminUsers = (p: Page & { role?: Role | ""; search?: string; sort?: UserSort; status?: "" | "active" | "disabled"; blood_group?: string } = {}) =>
  useQuery({
    queryKey: keys.users(p),
    queryFn: () => get<Paginated<User>>("/admin/users", { ...p, role: p.role || undefined, search: p.search || undefined, status: p.status || undefined, blood_group: p.blood_group || undefined }),
    placeholderData: keepPreviousData,
  });

/** The bilingual body-part catalogue; it only changes with a release, so cache it for the session. */
export const useBodyParts = () =>
  useQuery({ queryKey: ["body-parts"], queryFn: () => get<Wrapped<BodyPartInfo[]>>("/body-parts").then((r) => r.data), staleTime: Infinity });

export const useAdminStats = () => useQuery({ queryKey: keys.stats, queryFn: () => get<Wrapped<AdminStats>>("/admin/stats").then((r) => r.data) });

export type AuditFilters = { action?: string; entity?: string; search?: string; from?: string; to?: string; page?: number; per_page?: number };

export const useAuditLogs = (filters: AuditFilters = {}) => {
  // Drop empty values so the URL and cache key stay clean.
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "" && v !== undefined));
  return useQuery({ queryKey: keys.audit(params), queryFn: () => get<Paginated<AccessLog>>("/admin/audit-logs", params), placeholderData: keepPreviousData });
};

// ------------------------------------------------------------------ Mutations

/** Wraps a request with success/error toasts and invalidation of the affected query families. */
function useAction<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  opts: { success: string; invalidate: QueryKey[] },
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      toast.success(opts.success);
      await Promise.all(opts.invalidate.map((queryKey) => qc.invalidateQueries({ queryKey })));
    },
    onError: (error) => toast.error(apiError(error)),
  });
}

export const useBookAppointment = () =>
  // patient_id: an administrator booking on a patient's behalf.
  useAction((v: { doctor_id: string; scheduled_at: string; reason: string; patient_id?: string }) => api.post("/appointments", v), {
    success: "Appointment requested",
    invalidate: [["appointments"], ["admin"]],
  });

export const useAppointmentStatus = () =>
  useAction((v: { id: string; status: Exclude<AppointmentStatus, "requested"> }) => api.patch(`/appointments/${v.id}/status`, { status: v.status }), {
    success: "Appointment updated",
    invalidate: [["appointments"], ["patients"], ["admin"], ["doctor"]],
  });

export const useAddRecord = (patientId: string) =>
  useAction((v: { title: string; kind: NewRecordKind; content: string; body_part: string | null }) => api.post<Wrapped<MedicalRecord>>(`/patients/${patientId}/records`, v), {
    success: "Record added",
    invalidate: [["patients"], ["admin"]],
  });

export const usePrescribe = () =>
  useAction((v: { patient_id: string; diagnosis: string; advice: string; items: PrescriptionItemInput[] }) => api.post<Wrapped<Prescription>>("/prescriptions", v).then((r) => r.data.data), {
    success: "Prescription issued",
    invalidate: [["prescriptions"], ["patients"], ["admin"], ["doctor"]],
  });

/** Renewal changes show up in prescription lists, the patient's records and the doctor's queue. */
const renewalFamilies: QueryKey[] = [["prescription-renewals"], ["prescriptions"], ["patients"], ["doctor"]];

export const useRequestRenewal = () =>
  useAction((v: { prescriptionId: string; note: string }) =>
    api.post<Wrapped<PrescriptionRenewal>>(`/prescriptions/${v.prescriptionId}/renewals`, { note: v.note || null }).then((r) => r.data.data), {
    success: "Renewal request sent to your doctor",
    invalidate: renewalFamilies,
  });

export const useApproveRenewal = () =>
  useAction((v: { id: string; items: PrescriptionItemInput[]; note: string }) =>
    api.post<Wrapped<PrescriptionRenewal>>(`/prescription-renewals/${v.id}/approve`, { items: v.items, note: v.note || null }).then((r) => r.data.data), {
    success: "Renewed. A new prescription was issued",
    invalidate: renewalFamilies,
  });

export const useDeclineRenewal = () =>
  useAction((v: { id: string; note: string }) =>
    api.post<Wrapped<PrescriptionRenewal>>(`/prescription-renewals/${v.id}/decline`, { note: v.note }).then((r) => r.data.data), {
    success: "Request declined",
    invalidate: renewalFamilies,
  });

export const useUpdateProfile = () =>
  useAction((v: Partial<Profile> & { full_name: string }) => api.put("/profile", v), {
    success: "Profile saved",
    invalidate: [keys.me],
  });

export const useRequestStaffRole = () =>
  useAction((v: { role: StaffRole; credentials: string }) => api.post("/staff-requests", v), {
    success: "Request sent to administrators",
    invalidate: [["staff-requests"]],
  });

export const useReviewStaffRequest = () =>
  useAction((v: { id: string; approve: boolean }) => api.post(`/staff-requests/${v.id}/review`, { approve: v.approve }), {
    success: "Request reviewed",
    invalidate: [["staff-requests"], ["admin"]],
  });

export const useAssignDoctor = () =>
  useAction((v: { patient_id: string; doctor_id: string }) => api.post("/admin/care-assignments", v), {
    success: "Doctor assigned",
    invalidate: [["patients"]],
  });

/** Finds the prescription matching a patient-presented code (pharmacy only). */
export const useUploadTestReport = (patientId: string) =>
  useAction(
    (form: FormData) => api.post<Wrapped<TestReport>>(`/patients/${patientId}/test-reports`, form, { headers: { "Content-Type": "multipart/form-data" } }),
    { success: "Test report saved", invalidate: [["patients"], ["lab"], ["doctor"]] },
  );

// ------------------------------------------------------------------ Lab desk

/** Identity-only patient search; needs at least 2 characters. */
export const useLabPatients = (search: string) =>
  useQuery({
    queryKey: ["lab", "patients", search],
    queryFn: () => get<Wrapped<LabPatient[]>>("/lab/patients", { search }).then((r) => r.data),
    enabled: search.trim().length >= 2,
    placeholderData: keepPreviousData,
  });

export const useLabReports = (p: Page & { search?: string } = {}) => {
  const params = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== "" && v !== undefined));
  return useQuery({ queryKey: ["lab", "reports", params], queryFn: () => get<Paginated<TestReport>>("/lab/test-reports", params), placeholderData: keepPreviousData });
};

export const useLabOverview = () =>
  useQuery({ queryKey: ["lab", "overview"], queryFn: () => get<Wrapped<LabOverview>>("/lab/overview").then((r) => r.data), refetchInterval: 60_000 });

export const useLabTemplates = () =>
  useQuery({ queryKey: ["lab", "templates"], queryFn: () => get<Wrapped<LabTemplate[]>>("/lab/test-templates").then((r) => r.data), staleTime: Infinity });

export const useUploadAvatar = () =>
  useAction((file: File) => {
    const form = new FormData();
    form.append("avatar", file);
    return api.post("/profile/avatar", form, { headers: { "Content-Type": "multipart/form-data" } });
  }, { success: "Profile photo updated", invalidate: [keys.me, ["admin", "users"]] });

export const useRemoveAvatar = () =>
  useAction(() => api.delete("/profile/avatar"), { success: "Profile photo removed", invalidate: [keys.me, ["admin", "users"]] });

export const useUpdateDoctorProfile = () =>
  useAction((v: Partial<Omit<DoctorProfile, "department">> & { department_id: string | null }) => api.put("/profile/doctor", v), {
    success: "Professional profile saved",
    invalidate: [keys.me, keys.doctors, ["departments"]],
  });

// ------------------------------------------------------------------ Doctor schedules

/** A doctor's slots on one clinic date, each marked available or not. */
export const useDoctorAvailability = (doctorId: string | null, date: string | null) =>
  useQuery({
    queryKey: ["availability", doctorId, date],
    queryFn: () => get<Wrapped<DayAvailability>>(`/directory/doctors/${doctorId}/availability`, { date }).then((r) => r.data),
    enabled: !!doctorId && !!date,
  });

/** Working weekdays and upcoming leave, for disabling closed days in calendars. */
export const useDoctorScheduleSummary = (doctorId: string | null) =>
  useQuery({
    queryKey: ["schedule-summary", doctorId],
    queryFn: () => get<Wrapped<ScheduleSummary>>(`/directory/doctors/${doctorId}/schedule`).then((r) => r.data),
    enabled: !!doctorId,
  });

export const useDoctorSchedule = (doctorId: string) =>
  useQuery({ queryKey: ["doctor-schedule", doctorId], queryFn: () => get<Wrapped<WeeklySchedule>>(`/doctors/${doctorId}/schedule`).then((r) => r.data) });

export const useSaveDoctorSchedule = (doctorId: string) =>
  useAction((v: { slot_minutes: number; days: Omit<WeeklySchedule["days"][number], never>[] }) => api.put(`/doctors/${doctorId}/schedule`, v), {
    success: "Schedule saved",
    invalidate: [["doctor-schedule", doctorId], ["schedule-summary", doctorId], ["availability", doctorId], ["admin", "doctors"]],
  });

export const useDoctorTimeOff = (doctorId: string) =>
  useQuery({ queryKey: ["doctor-time-off", doctorId], queryFn: () => get<Wrapped<TimeOff[]>>(`/doctors/${doctorId}/time-off`).then((r) => r.data) });

export const useAddTimeOff = (doctorId: string) =>
  useAction((v: { starts_on: string; ends_on: string; reason: string | null }) => api.post(`/doctors/${doctorId}/time-off`, v), {
    success: "Time off added",
    invalidate: [["doctor-time-off", doctorId], ["schedule-summary", doctorId], ["availability", doctorId], ["admin", "doctors"]],
  });

export const useRemoveTimeOff = (doctorId: string) =>
  useAction((id: string) => api.delete(`/doctors/${doctorId}/time-off/${id}`), {
    success: "Time off removed",
    invalidate: [["doctor-time-off", doctorId], ["schedule-summary", doctorId], ["availability", doctorId], ["admin", "doctors"]],
  });

export const useAdminDoctors = (p: { search?: string; department?: string } = {}) => {
  const params = Object.fromEntries(Object.entries(p).filter(([, v]) => v));
  return useQuery({
    queryKey: ["admin", "doctors", params],
    queryFn: () => get<Wrapped<AdminDoctor[]>>("/admin/doctors", params).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
};

/** An administrator (or the doctor) edits a doctor's professional profile. */
export const useUpdateDoctorProfileFor = (doctorId: string) =>
  useAction((v: Partial<Omit<DoctorProfile, "department">> & { department_id: string | null }) => api.put(`/doctors/${doctorId}/profile`, v), {
    success: "Professional profile saved",
    invalidate: [["admin", "doctors"], keys.doctors, ["departments"], keys.me],
  });
