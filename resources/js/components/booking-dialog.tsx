import { useDeferredValue, useState } from "react";
import { DayPicker } from "react-day-picker";
import { addDays, format, parseISO } from "date-fns";
import { ArrowLeft, Check, Clock, Search } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { Spinner, textareaCls } from "@/components/app-ui";
import { UserAvatar } from "@/components/user-avatar";
import { useBookAppointment, useDepartments, useDoctorAvailability, useDoctors, useDoctorScheduleSummary } from "@/hooks/queries";
import { clinicToday, clinicToUtcIso, fmtSlot } from "@/lib/clinic-time";
import { cn } from "@/lib/utils";

type Step = 1 | 2 | 3;
const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "Doctor" },
  { n: 2, label: "Date & time" },
  { n: 3, label: "Reason" },
];
const BOOK_AHEAD_DAYS = 60;

/**
 * Three-step booking: choose a doctor, a day and a free half-hour slot (the doctor's
 * booked slots are disabled), then the reason. Times are in the clinic's time zone.
 */
export function BookingDialog({ open, onClose, patientId }: { open: boolean; onClose: () => void; /** Booking on a patient's behalf. */ patientId?: string }) {
  const doctors = useDoctors();
  // (the picker runs its own filtered query; this unfiltered list resolves the chosen doctor by id)
  const book = useBookAppointment();
  const [step, setStep] = useState<Step>(1);
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const availability = useDoctorAvailability(doctorId, date);

  const doctor = doctors.data?.find((d) => d.id === doctorId);
  const today = clinicToday();
  const summary = useDoctorScheduleSummary(doctorId);

  function close() {
    setStep(1);
    setDoctorId(null);
    setDate(null);
    setTime(null);
    setReason("");
    onClose();
  }

  function submit() {
    if (!doctorId || !date || !time) return;
    book.mutate(
      { doctor_id: doctorId, scheduled_at: clinicToUtcIso(date, time), reason: reason.trim(), ...(patientId ? { patient_id: patientId } : {}) },
      {
        onSuccess: close,
        // Someone else may have taken the slot meanwhile: refresh and send the user back to pick another.
        onError: () => { void availability.refetch(); setTime(null); setStep(2); },
      },
    );
  }

  const canNext = step === 1 ? !!doctorId : step === 2 ? !!date && !!time : reason.trim().length > 0;

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Book an appointment"
      description="Requests are confirmed by the doctor. Times shown are clinic time."
      className="max-w-2xl"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          {step > 1 ? (
            <button type="button" onClick={() => setStep((s) => (s - 1) as Step)} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
          ) : <span />}
          {step < 3 ? (
            <button type="button" disabled={!canNext} onClick={() => setStep((s) => (s + 1) as Step)} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">
              Continue
            </button>
          ) : (
            <button type="button" disabled={!canNext || book.isPending} onClick={submit} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">
              {book.isPending ? "Booking…" : "Request appointment"}
            </button>
          )}
        </div>
      }
    >
      {/* Stepper */}
      <ol className="mb-5 flex items-center gap-2 text-sm" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s.n} className="flex flex-1 items-center gap-2">
            <span className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
              step > s.n ? "bg-primary text-primary-foreground" : step === s.n ? "bg-primary-soft text-primary ring-2 ring-primary" : "bg-muted text-muted-foreground",
            )}>
              {step > s.n ? <Check className="h-3.5 w-3.5" /> : s.n}
            </span>
            <span className={cn("whitespace-nowrap font-medium", step >= s.n ? "text-foreground" : "text-muted-foreground")} aria-current={step === s.n ? "step" : undefined}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
          </li>
        ))}
      </ol>

      {step === 1 && <DoctorPicker selectedId={doctorId} onSelect={(id) => { setDoctorId(id); setTime(null); }} />}

      {step === 2 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr]">
          <DayPicker
            mode="single"
            selected={date ? parseISO(date) : undefined}
            onSelect={(d) => { setDate(d ? format(d, "yyyy-MM-dd") : null); setTime(null); }}
            disabled={[
              { before: parseISO(today) },
              { after: addDays(parseISO(today), BOOK_AHEAD_DAYS) },
              // The doctor's days off and leave can't be picked at all.
              ...(summary.data ? [{ dayOfWeek: [0, 1, 2, 3, 4, 5, 6].filter((w) => !summary.data.working_weekdays.includes(w)) }] : []),
              ...(summary.data?.time_off ?? []).map((t) => ({ from: parseISO(t.starts_on), to: parseISO(t.ends_on) })),
            ]}
            weekStartsOn={0}
            className="ehr-calendar"
          />
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium"><Clock className="h-4 w-4 text-muted-foreground" />{date ? format(parseISO(date), "EEEE, d MMMM") : "Pick a day first"}</p>
            {date && (availability.isLoading ? <Spinner /> : !availability.data?.open ? (
              <p className="rounded-lg bg-muted px-3 py-4 text-center text-sm text-muted-foreground">The doctor isn't available on this day{availability.data?.reason ? ` (${availability.data.reason})` : ""}. Please pick another day.</p>
            ) : availability.data.slots.length === 0 ? (
              <p className="rounded-lg bg-muted px-3 py-4 text-center text-sm text-muted-foreground">No appointment times on this day.</p>
            ) : (
              <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Time">
                {availability.data.slots.map(({ time: slot, available }) => (
                  <button
                    key={slot}
                    type="button"
                    role="radio"
                    aria-checked={time === slot}
                    disabled={!available}
                    onClick={() => setTime(slot)}
                    title={available ? undefined : "Already booked or passed"}
                    className={cn(
                      "h-9 rounded-lg border text-sm font-medium tabular-nums transition",
                      time === slot ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/50",
                      !available && "cursor-not-allowed border-dashed text-muted-foreground line-through opacity-50 hover:border-border",
                    )}
                  >
                    {fmtSlot(slot)}
                  </button>
                ))}
              </div>
            ))}
            {date && availability.data?.open && (
              <p className="mt-3 text-xs text-muted-foreground">{summary.data?.slot_minutes ?? ""}-minute appointments. Crossed-out times are already booked or have passed.</p>
            )}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-1 rounded-xl bg-muted p-4 text-sm sm:grid-cols-2">
            <p><span className="text-muted-foreground">Doctor:</span> <span className="font-medium">{doctor?.name}</span>{doctor?.department && <span className="text-muted-foreground"> · {doctor.department.name}</span>}</p>
            <p><span className="text-muted-foreground">When:</span> <span className="font-medium">{date && time && `${format(parseISO(date), "EEE, d MMM yyyy")} · ${fmtSlot(time)}`}</span></p>
          </div>
          <label className="block">
            <span className="mb-2 block text-sm font-medium">Reason for the visit</span>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} rows={4} placeholder="Briefly describe your symptoms or why you want to see the doctor…" className={textareaCls} autoFocus />
            <span className="mt-1 block text-right text-xs text-muted-foreground">{reason.length}/2000</span>
          </label>
        </div>
      )}
    </Dialog>
  );
}

/** Step 1: find a doctor by name, specialty, qualification or hospital, or browse by department. */
function DoctorPicker({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const term = useDeferredValue(search.trim());
  const departments = useDepartments();
  const doctors = useDoctors({ department, search: term });
  const withDoctors = (departments.data ?? []).filter((d) => (d.doctor_count ?? 0) > 0);
  const list = doctors.data ?? [];

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search doctor, specialty, degree or hospital…"
          aria-label="Search doctors"
          autoFocus
          className="h-11 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
        />
      </div>

      {withDoctors.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Department">
          {[{ id: "", name: "All departments", doctor_count: undefined }, ...withDoctors].map((d) => (
            <button
              key={d.id || "all"}
              type="button"
              onClick={() => setDepartment(d.id)}
              aria-pressed={department === d.id}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition",
                department === d.id ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/40",
              )}
            >
              {d.name}{d.doctor_count !== undefined && <span className="ml-1 opacity-70">{d.doctor_count}</span>}
            </button>
          ))}
        </div>
      )}

      <div className="max-h-72 overflow-y-auto rounded-xl border border-border" role="radiogroup" aria-label="Doctor">
        {doctors.isLoading ? <Spinner /> : list.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">No doctors match. Try another name or department.</p>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((d) => {
              const active = selectedId === d.id;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelect(d.id)}
                    className={cn("flex w-full items-center gap-3 px-4 py-3 text-left transition", active ? "bg-primary-soft" : "hover:bg-muted/60")}
                  >
                    <UserAvatar name={d.name} url={d.avatar_url} seed={d.id} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{d.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[d.designation, d.department?.name ?? "General", d.experience_years ? `${d.experience_years} yrs experience` : null].filter(Boolean).join(" · ")}
                      </span>
                      {(d.qualifications || d.workplace) && (
                        <span className="block truncate text-xs text-muted-foreground">{[d.qualifications, d.workplace].filter(Boolean).join(" · ")}</span>
                      )}
                    </span>
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", active ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}