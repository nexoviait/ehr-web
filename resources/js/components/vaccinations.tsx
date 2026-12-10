import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CalendarClock, Loader2, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { DatePicker } from "@/components/date-picker";
import { Dialog } from "@/components/dialog";
import { api, apiError } from "@/lib/api";
import { fmtDay, todayISO } from "@/lib/format";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";
import type { Vaccination, Wrapped } from "@/types/api";

/** Suggestions only: Bangladesh EPI schedule plus common adult and travel vaccines. Any name is accepted. */
export const COMMON_VACCINES = [
  "BCG", "Pentavalent (DPT-HepB-Hib)", "OPV (Polio, oral)", "IPV (Polio, injectable)", "PCV (Pneumococcal)", "MR (Measles-Rubella)",
  "Td (Tetanus-diphtheria)", "TT (Tetanus toxoid)", "HPV", "Hepatitis B", "Hepatitis A", "Typhoid", "Influenza", "COVID-19",
  "Rabies", "Chickenpox (Varicella)", "Cholera (oral)", "Japanese encephalitis", "Meningococcal", "Pneumococcal (adult)",
];
const DOSES = ["Dose 1", "Dose 2", "Dose 3", "Booster", "Single dose"];

const fieldCls = "h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive";

/** Days from today to a calendar date (negative when past). */
function daysUntil(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  const t = new Date();
  return Math.round((target - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86_400_000);
}

/** Next doses due within `days` (or already overdue), soonest first, one per vaccine. */
export function dueVaccinations(list: Vaccination[] = [], days = 30) {
  const latest = new Map<string, Vaccination>();
  for (const v of list) {
    const key = v.vaccine.toLowerCase();
    const prev = latest.get(key);
    if (!prev || v.administered_on > prev.administered_on) latest.set(key, v);
  }
  return [...latest.values()]
    .filter((v) => v.next_due_on && daysUntil(v.next_due_on) <= days)
    .sort((a, b) => a.next_due_on!.localeCompare(b.next_due_on!));
}

export function NextDose({ v }: { v: Vaccination }) {
  if (!v.next_due_on) return <span className="text-muted-foreground">—</span>;
  const n = daysUntil(v.next_due_on);
  const tone = n < 0 ? "text-rose-700" : n <= 30 ? "text-amber-700" : "text-muted-foreground";
  return (
    <span className={cn("inline-flex items-center gap-1", tone)}>
      <CalendarClock className="h-3.5 w-3.5" aria-hidden />
      {fmtDay(v.next_due_on)}
      {n < 0 ? <span className="font-semibold">· overdue</span> : n <= 30 ? <span className="font-semibold">· in {n} day{n === 1 ? "" : "s"}</span> : null}
    </span>
  );
}

/** Who stands behind the entry: a clinician (verified) or the patient's own record. */
export function VaccinationSource({ v }: { v: Vaccination }) {
  return v.source === "self" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20" title="Added by the patient, not yet verified by a clinician">
      <UserRound className="h-3 w-3" aria-hidden /> Self-reported
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
      <BadgeCheck className="h-3 w-3" aria-hidden /> {v.recorded_by?.name ? `Recorded by ${v.recorded_by.name}` : "Clinic record"}
    </span>
  );
}

// ------------------------------------------------------------------ add and delete

function useRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([["patients"], ["doctor"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

type NewVaccination = { vaccine: string; dose: string; administered_on: string; next_due_on: string; provider: string };

export function AddVaccinationDialog({ patientId, open, onClose, self }: { patientId: string; open: boolean; onClose: () => void; self?: boolean }) {
  const refresh = useRefresh();
  const today = todayISO();
  const empty: NewVaccination = { vaccine: "", dose: "", administered_on: today, next_due_on: "", provider: "" };
  const [v, setV] = useState<NewVaccination>(empty);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useMutation({
    mutationFn: (body: NewVaccination) =>
      api.post<Wrapped<Vaccination>>(`/patients/${patientId}/vaccinations`, { ...body, dose: body.dose || null, next_due_on: body.next_due_on || null, provider: body.provider || null }),
    onSuccess: async () => { toast.success("Vaccination added"); await refresh(); close(); },
    onError: (e) => { const f = parseFormError(e); setErrors(Object.keys(f.fields).length ? f.fields : { form: f.message ?? "Could not save." }); },
  });
  const set = (k: keyof NewVaccination) => (value: string) => { setV((x) => ({ ...x, [k]: value })); setErrors(({ [k]: _, ...rest }) => rest); };

  function close() { setV(empty); setErrors({}); onClose(); }

  function submit(e: FormEvent) {
    e.preventDefault();
    const local: FieldErrors = {};
    if (!v.vaccine.trim()) local.vaccine = "Enter the vaccine name.";
    if (!v.administered_on) local.administered_on = "Choose the date it was given.";
    if (v.next_due_on && v.next_due_on <= v.administered_on) local.next_due_on = "The next dose must be after the date given.";
    if (Object.keys(local).length) { setErrors(local); return; }
    save.mutate({ ...v, vaccine: v.vaccine.trim(), dose: v.dose.trim(), provider: v.provider.trim() });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Add a vaccination"
      description={self ? "From your vaccination card. It is marked self-reported until a clinician confirms it." : "Recorded by you as a clinic record."}
      footer={<>
        <button type="button" onClick={close} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">Cancel</button>
        <button type="submit" form="add-vaccination" disabled={save.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save
        </button>
      </>}
    >
      <form id="add-vaccination" onSubmit={submit} noValidate className="space-y-4">
        {errors.form && <p className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{errors.form}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_160px]">
          <Field label="Vaccine" error={errors.vaccine}>
            <input list="vaccine-names" value={v.vaccine} onChange={(e) => set("vaccine")(e.target.value)} maxLength={500} placeholder="Start typing, e.g. Hepatitis B" aria-invalid={!!errors.vaccine || undefined} className={fieldCls} />
            <datalist id="vaccine-names">{COMMON_VACCINES.map((n) => <option key={n} value={n} />)}</datalist>
          </Field>
          <Field label="Dose" error={errors.dose} hint="Optional.">
            <input list="vaccine-doses" value={v.dose} onChange={(e) => set("dose")(e.target.value)} maxLength={50} placeholder="Dose 1" className={fieldCls} />
            <datalist id="vaccine-doses">{DOSES.map((n) => <option key={n} value={n} />)}</datalist>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Date given" error={errors.administered_on}>
            <DatePicker value={v.administered_on} onChange={set("administered_on")} max={today} aria-label="Date given" />
          </Field>
          <Field label="Next dose due" error={errors.next_due_on} hint="Optional. You'll be reminded on your dashboard.">
            <DatePicker value={v.next_due_on} onChange={set("next_due_on")} min={v.administered_on || undefined} placeholder="No further dose" aria-label="Next dose due" />
          </Field>
        </div>
        <Field label="Given at / by" error={errors.provider} hint="Optional. e.g. Upazila Health Complex, EPI centre, a hospital.">
          <input value={v.provider} onChange={(e) => set("provider")(e.target.value)} maxLength={500} className={fieldCls} />
        </Field>
      </form>
    </Dialog>
  );
}

export function DeleteVaccinationButton({ patientId, v }: { patientId: string; v: Vaccination }) {
  const refresh = useRefresh();
  const [confirming, setConfirming] = useState(false);
  const del = useMutation({
    mutationFn: () => api.delete(`/patients/${patientId}/vaccinations/${v.id}`),
    onSuccess: async () => { toast.success("Vaccination removed"); setConfirming(false); await refresh(); },
    onError: (e) => toast.error(apiError(e)),
  });
  if (!v.can_delete) return null;
  return (
    <>
      <button type="button" onClick={() => setConfirming(true)} aria-label={`Remove ${v.vaccine}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/5 hover:text-destructive">
        <Trash2 className="h-4 w-4" />
      </button>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title={`Remove ${v.vaccine}?`} description={`Given ${fmtDay(v.administered_on)}. This can't be undone.`}
        footer={<>
          <button type="button" onClick={() => setConfirming(false)} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">Cancel</button>
          <button type="button" onClick={() => del.mutate()} disabled={del.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-destructive px-5 text-sm font-semibold text-white disabled:opacity-60">
            {del.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Remove
          </button>
        </>} />
    </>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      {children}
      {(error || hint) && <p className={cn("mt-1 text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error ?? hint}</p>}
    </div>
  );
}
