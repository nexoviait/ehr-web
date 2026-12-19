import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { AxiosError } from "axios";
import { AlertTriangle, CalendarClock, Camera, KeyRound, CheckCircle2, HeartPulse, Phone, ShieldCheck, Stethoscope, Trash2, User as UserIcon, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useSearchParams } from "react-router-dom";
import { useAuth, useUser } from "@/auth/AuthProvider";
import { DeleteAccountForm } from "@/components/delete-account";
import { Card, PageHeader, PrimaryButton, Spinner } from "@/components/app-ui";
import { ChangePasswordForm } from "@/components/change-password";
import { DatePicker } from "@/components/date-picker";
import { ScheduleEditor } from "@/components/schedule-editor";
import { UserAvatar } from "@/components/user-avatar";
import { useDepartments, useRemoveAvatar, useRequestStaffRole, useStaffRequests, useUpdateDoctorProfile, useUpdateProfile, useUploadAvatar } from "@/hooks/queries";
import { fmtDate, fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Profile, StaffRole } from "@/types/api";
import { CREDENTIAL_HINT, ROLE_LABEL, STAFF_ROLES } from "@/lib/rules";

type Tab = "personal" | "medical" | "emergency" | "professional" | "schedule" | "staff" | "security";
type Form = Record<keyof Profile | "full_name", string>;

/** `short` is the label on phones, where every tab must fit without scrolling. */
const TABS: { key: Tab; label: string; short: string; icon: LucideIcon }[] = [
  { key: "personal", label: "Personal", short: "Personal", icon: UserIcon },
  { key: "medical", label: "Medical", short: "Medical", icon: HeartPulse },
  { key: "emergency", label: "Emergency contact", short: "Emergency", icon: Phone },
  { key: "professional", label: "Professional", short: "Professional", icon: Stethoscope },
  { key: "schedule", label: "Schedule", short: "Schedule", icon: CalendarClock },
  { key: "staff", label: "Staff access", short: "Staff", icon: ShieldCheck },
  { key: "security", label: "Security", short: "Security", icon: KeyRound },
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** Fields counted for "profile completeness" (what a clinician relies on). */
const COMPLETENESS: (keyof Form)[] = ["phone", "date_of_birth", "gender", "blood_group", "address", "nid_number", "height_cm", "weight_kg", "emergency_contact_name", "emergency_contact_phone"];

const inputCls = "h-11 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30";

function toForm(name: string, p: Profile | null): Form {
  const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));
  return {
    full_name: name,
    phone: v(p?.phone), date_of_birth: v(p?.date_of_birth), gender: v(p?.gender), blood_group: v(p?.blood_group),
    allergies: v(p?.allergies), address: v(p?.address), nid_number: v(p?.nid_number),
    emergency_contact_name: v(p?.emergency_contact_name), emergency_contact_phone: v(p?.emergency_contact_phone),
    height_cm: v(p?.height_cm), weight_kg: v(p?.weight_kg), occupation: v(p?.occupation), marital_status: v(p?.marital_status),
    chronic_conditions: v(p?.chronic_conditions), current_medications: v(p?.current_medications),
  };
}

export default function ProfilePage() {
  const user = useUser();
  const { refresh } = useAuth();
  const save = useUpdateProfile();
  // ?tab=security opens a tab directly (the public delete-account page links there).
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (TABS.some((t) => t.key === params.get("tab")) ? (params.get("tab") as Tab) : "personal"));
  const tabs = TABS.filter((t) => !(t.key === "professional" || t.key === "schedule") || user.roles.includes("doctor"));
  const initial = useMemo(() => toForm(user.name, user.profile), [user]);
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});

  useEffect(() => setForm(initial), [initial]);

  const dirty = (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== initial[k]);
  const filled = COMPLETENESS.filter((k) => form[k].trim() !== "").length;
  const completeness = Math.round((filled / COMPLETENESS.length) * 100);
  const bmi = useMemo(() => {
    const h = Number(form.height_cm) / 100;
    const w = Number(form.weight_kg);
    if (!h || !w) return null;
    const value = w / (h * h);
    const band = value < 18.5 ? "Underweight" : value < 25 ? "Healthy range" : value < 30 ? "Overweight" : "Obese range";
    return { value: value.toFixed(1), band };
  }, [form.height_cm, form.weight_kg]);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function set(key: keyof Form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const num = (s: string) => (s.trim() === "" ? null : Number(s));
    try {
      await save.mutateAsync({
        ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])),
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth || null,
        height_cm: num(form.height_cm),
        weight_kg: num(form.weight_kg),
      } as Parameters<typeof save.mutateAsync>[0]);
      setErrors({});
      await refresh();
    } catch (err) {
      const fieldErrors = (err as AxiosError<{ errors?: Record<string, string[]> }>).response?.data?.errors ?? {};
      setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, v[0]])));
      const firstTab = Object.keys(fieldErrors).some((k) => ["blood_group", "allergies", "height_cm", "weight_kg", "chronic_conditions", "current_medications"].includes(k))
        ? "medical" : Object.keys(fieldErrors).some((k) => k.startsWith("emergency")) ? "emergency" : "personal";
      if (Object.keys(fieldErrors).length) setTab(firstTab);
    }
  }

  return (
    <>
      <PageHeader title="My profile" subtitle="Keep your details current. Doctors rely on them, especially in an emergency." />

      {/* Identity header */}
      <Card className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-center">
        <AvatarEditor name={user.name} url={user.avatar_url} seed={user.id} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-semibold">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {user.roles.map((r) => <span key={r} className="rounded-full bg-muted px-2.5 py-0.5 font-semibold">{ROLE_LABEL[r]}</span>)}
            <span className="text-muted-foreground">Member since {fmtDay(user.created_at)}</span>
          </div>
        </div>
        <div className="w-full sm:w-64">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Profile completeness</span>
            <span className="font-semibold tabular-nums">{completeness}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full transition-all", completeness === 100 ? "bg-emerald-500" : "bg-primary")} style={{ width: `${completeness}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">{completeness === 100 ? "All key details are filled in." : `${COMPLETENESS.length - filled} key detail${COMPLETENESS.length - filled === 1 ? "" : "s"} missing`}</p>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        {/* Phones: every section visible at once as a grid (no hidden tabs off the edge). */}
        <div className={cn("grid gap-1.5 border-b border-border p-2 sm:hidden", tabs.length > 4 ? "grid-cols-3" : tabs.length === 4 ? "grid-cols-4" : "grid-cols-3")} role="tablist" aria-label="Profile sections">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-xs font-medium transition",
                tab === t.key ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <t.icon className="h-4 w-4" aria-hidden />
              <span className="w-full truncate text-center">{t.short}</span>
            </button>
          ))}
        </div>
        <div className="hidden gap-1 overflow-x-auto overflow-y-hidden border-b border-border px-4 sm:flex" role="tablist" aria-label="Profile sections">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition",
                tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        {tab === "security" ? (
          <>
            <ChangePasswordForm />
            {/* Staff accounts are closed by an administrator, so only patients see this. */}
            {user.roles.every((r) => r === "patient") && <DeleteAccountForm />}
          </>
        ) : tab === "professional" ? (
          <ProfessionalForm />
        ) : tab === "schedule" ? (
          <div className="p-4 sm:p-6"><ScheduleEditor doctorId={user.id} /></div>
        ) : tab !== "staff" ? (
          <form onSubmit={submit} className="p-4 sm:p-6" noValidate>
            {tab === "personal" && (
              <Grid>
                <Field label="Full name" required error={errors.full_name} wide>
                  <input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={200} className={inputCls} autoComplete="name" />
                </Field>
                <Field label="Phone" error={errors.phone} hint="Include the country code, e.g. +8801…">
                  <input type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={100} className={inputCls} autoComplete="tel" placeholder="+8801XXXXXXXXX" />
                </Field>
                <Field label="Date of birth" error={errors.date_of_birth}>
                  <DatePicker value={form.date_of_birth} onChange={(v) => set("date_of_birth", v)} max={yesterdayISO()} showToday={false} fromYear={1900} placeholder="Select date of birth" aria-label="Date of birth" />
                </Field>
                <Field label="Gender" error={errors.gender}>
                  <select value={form.gender} onChange={(e) => set("gender", e.target.value)} className={inputCls}>
                    <option value="">Select…</option>
                    {["Male", "Female", "Other"].map((g) => <option key={g}>{g}</option>)}
                  </select>
                </Field>
                <Field label="Marital status" error={errors.marital_status}>
                  <select value={form.marital_status} onChange={(e) => set("marital_status", e.target.value)} className={inputCls}>
                    <option value="">Select…</option>
                    {["Single", "Married", "Divorced", "Widowed"].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Field>
                <Field label="National ID (NID)" error={errors.nid_number}>
                  <input value={form.nid_number} onChange={(e) => set("nid_number", e.target.value)} maxLength={50} inputMode="numeric" className={inputCls} />
                </Field>
                <Field label="Occupation" error={errors.occupation}>
                  <input value={form.occupation} onChange={(e) => set("occupation", e.target.value)} maxLength={200} className={inputCls} />
                </Field>
                <Field label="Address" error={errors.address} wide>
                  <textarea value={form.address} onChange={(e) => set("address", e.target.value)} maxLength={2000} rows={2} className={cn(inputCls, "h-auto py-2.5")} autoComplete="street-address" />
                </Field>
              </Grid>
            )}

            {tab === "medical" && (
              <>
                <div className="mb-5 flex gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Allergies and conditions are shown to your doctors as alerts. Keep them accurate.
                </div>
                <Grid>
                  <Field label="Blood group" error={errors.blood_group}>
                    <select value={form.blood_group} onChange={(e) => set("blood_group", e.target.value)} className={inputCls}>
                      <option value="">Unknown</option>
                      {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
                    </select>
                  </Field>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Height" error={errors.height_cm}>
                      <Unit unit="cm"><input type="number" min={0} max={300} step="0.1" value={form.height_cm} onChange={(e) => set("height_cm", e.target.value)} className={cn(inputCls, "pr-10")} /></Unit>
                    </Field>
                    <Field label="Weight" error={errors.weight_kg}>
                      <Unit unit="kg"><input type="number" min={0} max={500} step="0.1" value={form.weight_kg} onChange={(e) => set("weight_kg", e.target.value)} className={cn(inputCls, "pr-10")} /></Unit>
                    </Field>
                  </div>
                  {bmi && (
                    <p className="text-sm text-muted-foreground md:col-span-2">
                      BMI <span className="font-semibold text-foreground">{bmi.value}</span> · {bmi.band}
                    </p>
                  )}
                  <Field label="Allergies" error={errors.allergies} hint="Medicines, foods or anything else, e.g. Penicillin" wide>
                    <input value={form.allergies} onChange={(e) => set("allergies", e.target.value)} maxLength={2000} className={inputCls} />
                  </Field>
                  <Field label="Chronic conditions" error={errors.chronic_conditions} wide>
                    <textarea value={form.chronic_conditions} onChange={(e) => set("chronic_conditions", e.target.value)} maxLength={5000} rows={2} className={cn(inputCls, "h-auto py-2.5")} placeholder="e.g. Diabetes, Hypertension" />
                  </Field>
                  <Field label="Current medicines" error={errors.current_medications} wide>
                    <textarea value={form.current_medications} onChange={(e) => set("current_medications", e.target.value)} maxLength={5000} rows={2} className={cn(inputCls, "h-auto py-2.5")} placeholder="Medicines you take regularly" />
                  </Field>
                </Grid>
              </>
            )}

            {tab === "emergency" && (
              <>
                <p className="mb-5 text-sm text-muted-foreground">Who should the hospital contact if you can't speak for yourself?</p>
                <Grid>
                  <Field label="Contact name" error={errors.emergency_contact_name}>
                    <input value={form.emergency_contact_name} onChange={(e) => set("emergency_contact_name", e.target.value)} maxLength={200} className={inputCls} />
                  </Field>
                  <Field label="Contact phone" error={errors.emergency_contact_phone}>
                    <input type="tel" value={form.emergency_contact_phone} onChange={(e) => set("emergency_contact_phone", e.target.value)} maxLength={100} className={inputCls} placeholder="+8801XXXXXXXXX" />
                  </Field>
                </Grid>
              </>
            )}
            <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
          </form>
        ) : (
          <StaffAccess />
        )}
      </Card>

      {/* Sticky save bar */}
      {dirty && (
        <div className="sticky bottom-20 z-20 mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-3 shadow-soft sm:flex-row lg:bottom-6">
          <p className="text-sm font-medium">You have unsaved changes</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setForm(initial); setErrors({}); }} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Discard</button>
            <PrimaryButton type="button" onClick={() => void submit()} disabled={save.isPending} className="h-10 px-5 text-sm">
              {save.isPending ? "Saving…" : "Save changes"}
            </PrimaryButton>
          </div>
        </div>
      )}
    </>
  );
}

function StaffAccess() {
  const requests = useStaffRequests();
  const send = useRequestStaffRole();
  const [role, setRole] = useState<StaffRole>("doctor");
  const [credentials, setCredentials] = useState("");
  const mine = requests.data?.data ?? [];
  const status = {
    pending: "bg-amber-50 text-amber-800 ring-amber-600/20",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    rejected: "bg-rose-50 text-rose-700 ring-rose-600/20",
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    send.mutate({ role, credentials: credentials.trim() }, { onSuccess: () => setCredentials("") });
  }

  return (
    <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-2">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <h3 className="font-semibold">Apply for staff access</h3>
          <p className="mt-1 text-sm text-muted-foreground">Doctor, pharmacy and lab portals are activated after the administration team verifies your credentials.</p>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Role</legend>
          <div className="grid grid-cols-3 gap-2">
            {STAFF_ROLES.map((r) => (
              <label key={r} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm", role === r ? "border-primary bg-primary-soft" : "border-border")}>
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="accent-[var(--primary)]" />
                {ROLE_LABEL[r]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Credentials</span>
          <textarea value={credentials} onChange={(e) => setCredentials(e.target.value)} required maxLength={2000} rows={3} className={cn(inputCls, "h-auto py-2.5")} placeholder={CREDENTIAL_HINT[role]} />
        </label>
        <PrimaryButton type="submit" disabled={send.isPending || !credentials.trim()} className="h-10 px-5 text-sm">{send.isPending ? "Sending…" : "Submit application"}</PrimaryButton>
      </form>

      <div>
        <h3 className="font-semibold">Your applications</h3>
        {requests.isLoading ? <Spinner /> : mine.length === 0 ? (
          <p className="mt-3 rounded-xl bg-muted p-4 text-sm text-muted-foreground">You haven't applied yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
            {mine.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium">{ROLE_LABEL[r.role]}</p>
                  <p className="text-xs text-muted-foreground">Applied {fmtDate(r.created_at)}{r.reviewed_at ? ` · reviewed ${fmtDate(r.reviewed_at)}` : ""}</p>
                </div>
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset", status[r.status])}>
                  {r.status === "approved" && <CheckCircle2 className="h-3.5 w-3.5" />} {r.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">{children}</div>;
}

function Field({ label, hint, error, required, wide, children }: { label: string; hint?: string; error?: string; required?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cn("block", wide && "md:col-span-2")}>
      <span className="mb-1.5 block text-sm font-medium">{label}{required && <span className="text-primary"> *</span>}</span>
      {children}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span> : hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Unit({ unit, children }: { unit: string; children: ReactNode }) {
  return (
    <span className="relative block">
      {children}
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{unit}</span>
    </span>
  );
}

/** Date of birth must be before today (the server enforces the same rule). */
function yesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const MAX_PHOTO_MB = 5;

/** Profile photo with upload (camera button) and remove. The server crops it to a 256px square. */
function AvatarEditor({ name, url, seed }: { name: string; url: string | null; seed: string }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const busy = upload.isPending || remove.isPending;

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again later
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
      toast.error(`The photo must be ${MAX_PHOTO_MB} MB or smaller.`);
      return;
    }
    upload.mutate(file);
  }

  return (
    <div className="flex shrink-0 items-center gap-4">
      <div className="relative">
        <UserAvatar name={name} url={url} seed={seed} size="xl" className={cn(busy && "opacity-50")} />
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-soft hover:bg-primary-deep disabled:opacity-60"
          aria-label={url ? "Change profile photo" : "Upload profile photo"}
        >
          <Camera className="h-4 w-4" />
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="hidden" />
      </div>
      <div className="flex flex-col gap-1.5 sm:hidden lg:flex">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted disabled:opacity-60">
          <Camera className="h-3.5 w-3.5" /> {upload.isPending ? "Uploading…" : url ? "Change photo" : "Upload photo"}
        </button>
        {url && (
          <button type="button" onClick={() => remove.mutate(undefined)} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-rose-600 disabled:opacity-60">
            <Trash2 className="h-3.5 w-3.5" /> Remove
          </button>
        )}
        <span className="text-[11px] text-muted-foreground">JPG, PNG or WebP · max {MAX_PHOTO_MB} MB</span>
      </div>
    </div>
  );
}
/** Doctors: department and credentials shown to patients when they search and book. */
function ProfessionalForm() {
  const user = useUser();
  const departments = useDepartments();
  const save = useUpdateDoctorProfile();
  const p = user.doctor_profile;
  const initial = useMemo(() => ({
    department_id: p?.department?.id ?? "",
    specialization: p?.specialization ?? "",
    qualifications: p?.qualifications ?? "",
    designation: p?.designation ?? "",
    workplace: p?.workplace ?? "",
    experience_years: p?.experience_years != null ? String(p.experience_years) : "",
    bmdc_number: p?.bmdc_number ?? "",
    bio: p?.bio ?? "",
  }), [p]);
  const [form, setForm] = useState(initial);
  useEffect(() => setForm(initial), [initial]);
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== initial[k]);
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = (v: string) => (v.trim() === "" ? null : v.trim());
    save.mutate({
      department_id: form.department_id || null,
      specialization: text(form.specialization),
      qualifications: text(form.qualifications),
      designation: text(form.designation),
      workplace: text(form.workplace),
      experience_years: form.experience_years === "" ? null : Number(form.experience_years),
      bmdc_number: text(form.bmdc_number),
      bio: text(form.bio),
    });
  }

  return (
    <form onSubmit={submit} className="p-4 sm:p-6">
      <p className="mb-5 text-sm text-muted-foreground">Patients search by these details when booking. Your BMDC number is only visible to you and administrators.</p>
      <Grid>
        <Field label="Department">
          <select value={form.department_id} onChange={(e) => set("department_id", e.target.value)} className={inputCls}>
            <option value="">Select department…</option>
            {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name} · {d.name_bn}</option>)}
          </select>
        </Field>
        <Field label="Specialty" hint="e.g. Interventional cardiology">
          <input value={form.specialization} onChange={(e) => set("specialization", e.target.value)} maxLength={200} className={inputCls} />
        </Field>
        <Field label="Qualifications" hint="e.g. MBBS, FCPS (Medicine)">
          <input value={form.qualifications} onChange={(e) => set("qualifications", e.target.value)} maxLength={300} className={inputCls} />
        </Field>
        <Field label="Designation" hint="e.g. Associate Professor, Consultant">
          <input value={form.designation} onChange={(e) => set("designation", e.target.value)} maxLength={150} className={inputCls} />
        </Field>
        <Field label="Hospital / chamber">
          <input value={form.workplace} onChange={(e) => set("workplace", e.target.value)} maxLength={200} className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Experience">
            <Unit unit="years"><input type="number" min={0} max={70} value={form.experience_years} onChange={(e) => set("experience_years", e.target.value)} className={cn(inputCls, "pr-14")} /></Unit>
          </Field>
          <Field label="BMDC reg. no.">
            <input value={form.bmdc_number} onChange={(e) => set("bmdc_number", e.target.value)} maxLength={50} className={inputCls} />
          </Field>
        </div>
        <Field label="About" hint="A short introduction shown to patients" wide>
          <textarea value={form.bio} onChange={(e) => set("bio", e.target.value)} maxLength={2000} rows={3} className={cn(inputCls, "h-auto py-2.5")} />
        </Field>
      </Grid>
      <div className="mt-6 flex justify-end gap-2">
        {dirty && <button type="button" onClick={() => setForm(initial)} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Discard</button>}
        <PrimaryButton type="submit" disabled={!dirty || save.isPending} className="h-10 px-5 text-sm">{save.isPending ? "Saving…" : "Save professional profile"}</PrimaryButton>
      </div>
    </form>
  );
}