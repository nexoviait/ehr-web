import { useDeferredValue, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity, AlertTriangle, ArrowLeft, CalendarDays, ChevronDown, ClipboardList, FilePlus2, FileText, FlaskConical, HeartPulse, Phone, Pill, Plus, Ruler,
  Search, Syringe, Users, Weight,
} from "lucide-react";
import { Card, PageHeader, Pager, QueryState, Spinner } from "@/components/app-ui";
import { BodyMap } from "@/components/body-map/BodyMap";
import { BodyPartSelect, bodyPartLabel, useBodyPartMap } from "@/components/body-part-select";
import {
  CardHead, Chip, clinicDate, clinicTime, DateBadge, headerBtn, IconBadge, ListCard, ListRow, rowBtn, type Tone,
} from "@/components/dashboard";
import { DatePicker } from "@/components/date-picker";
import { Dialog } from "@/components/dialog";
import { medicineCount, medicineSummary, PrescriptionSheet } from "@/components/prescription-sheet";
import { RecordDetailDialog, type RecordDetail } from "@/components/record-detail";
import { ReportCard } from "@/components/report-card";
import { UserAvatar } from "@/components/user-avatar";
import { ValidityBadge } from "@/components/validity-badge";
import { AddVaccinationDialog, DeleteVaccinationButton, NextDose, VaccinationSource } from "@/components/vaccinations";
import { useAddRecord, usePatient, usePatients, useUploadTestReport } from "@/hooks/queries";
import { fmtDate, fmtDay, todayISO } from "@/lib/format";
import { bmiOf, demographics } from "@/lib/patient";
import { cn } from "@/lib/utils";
import type { Appointment, NewRecordKind, Patient, Prescription, TestReport } from "@/types/api";

/** Lab results are entered as test reports, not as notes. */
const NOTE_KINDS: NewRecordKind[] = ["Clinical note", "Diagnosis"];
const fieldCls = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";
const areaCls = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

// ------------------------------------------------------------------ facts worked out from the profile

const abnormalCount = (t: TestReport) => t.results?.filter((r) => r.flag === "low" || r.flag === "high").length ?? 0;
const isActiveRx = (r: Prescription) => r.status === "issued" && !r.is_expired;

// ------------------------------------------------------------------ page

/** The doctor's patients: pick one on the left, their whole chart on the right. */
export default function DoctorPatients() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("id");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const search = useDeferredValue(q.trim());
  const patients = usePatients({ search, page, per_page: 20 });
  const patient = usePatient(selected);
  const list = patients.data?.data ?? [];
  const total = patients.data?.meta.total;

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle="One shared record per patient: history, results, prescriptions and vaccinations."
        // With a patient open, the chart header carries its own New Rx for that patient.
        action={selected ? undefined : <Link to="/doctor/prescribe" className={headerBtn.primary}><FilePlus2 className="h-4 w-4" /> New Rx</Link>}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* Patient list. On phones it gives way to the chart once a patient is open. */}
        <Card className={cn("h-fit overflow-hidden p-0 lg:sticky lg:top-24", selected && "hidden lg:block")}>
          <CardHead title="My patients" sub={total != null ? `${total} in your care` : undefined} />
          <div className="border-y border-border p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name…" aria-label="Search patients" className={cn(fieldCls, "pl-9")} />
            </div>
          </div>
          {patients.isLoading ? <Spinner /> : list.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">{search ? "No patients match your search." : "Patients appear here once you confirm a visit or admin assigns them."}</p>
          ) : (
            <ul className="max-h-[calc(100vh-18rem)] divide-y divide-border overflow-y-auto">
              {list.map((p) => {
                const active = selected === p.id;
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => setParams({ id: p.id })}
                      aria-current={active ? "true" : undefined}
                      className={cn("flex w-full items-center gap-3 border-l-[3px] px-4 py-3 text-left transition-colors", active ? "border-primary bg-primary-soft/60" : "border-transparent hover:bg-muted/60")}
                    >
                      <UserAvatar name={p.name || "?"} seed={p.id} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-sm", active ? "font-semibold text-primary" : "font-medium")}>{p.name || "Unnamed patient"}</span>
                        <span className="block truncate text-xs text-muted-foreground">{demographics(p.profile) || p.profile?.phone || "No details yet"}</span>
                      </span>
                      {p.profile?.allergies && <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-label="Has allergies" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {(patients.data?.meta.last_page ?? 1) > 1 && <div className="border-t border-border px-3 py-2"><Pager meta={patients.data?.meta} onPage={setPage} /></div>}
        </Card>

        <div className="min-w-0">
          {!selected ? (
            <Card className="grid place-items-center py-20 text-center">
              <Users className="h-10 w-10 text-muted-foreground/50" aria-hidden />
              <p className="mt-3 font-medium">Choose a patient</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">Their full chart opens here: alerts, vitals, notes, test reports, prescriptions, vaccinations and visits.</p>
            </Card>
          ) : (
            <>
              <button onClick={() => setParams({})} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary lg:hidden"><ArrowLeft className="h-4 w-4" /> All patients</button>
              <QueryState query={patient}>{(p) => <PatientChart key={p.id} patient={p} />}</QueryState>
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ chart

type Tab = "overview" | "notes" | "reports" | "rx" | "vaccines" | "visits";

function PatientChart({ patient }: { patient: Patient }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [adding, setAdding] = useState<"note" | "report" | "vaccine" | null>(null);
  const notes = patient.records ?? [];
  const reports = patient.test_reports ?? [];
  const rx = patient.prescriptions ?? [];
  const vaccines = patient.vaccinations ?? [];
  const visits = patient.appointments ?? [];

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "notes", label: "Notes", count: notes.length },
    { id: "reports", label: "Test reports", count: reports.length },
    { id: "rx", label: "Prescriptions", count: rx.length },
    { id: "vaccines", label: "Vaccinations", count: vaccines.length },
    { id: "visits", label: "Visits", count: visits.length },
  ];

  return (
    <div className="space-y-6">
      <ChartHeader patient={patient} onAddNote={() => setAdding("note")} />

      <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div role="tablist" aria-label="Patient chart sections" className="flex w-max gap-1 rounded-xl bg-muted p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn("inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors", tab === t.id ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground")}
            >
              {t.label}
              {t.count != null && <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", tab === t.id ? "bg-primary-soft text-primary" : "bg-card/70")}>{t.count}</span>}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel">
        {tab === "overview" && <Overview patient={patient} onTab={setTab} />}
        {tab === "notes" && <NotesTab patient={patient} onAdd={() => setAdding("note")} />}
        {tab === "reports" && <ReportsTab reports={reports} onAdd={() => setAdding("report")} />}
        {tab === "rx" && <PrescriptionsTab patient={patient} />}
        {tab === "vaccines" && <VaccinesTab patient={patient} onAdd={() => setAdding("vaccine")} />}
        {tab === "visits" && <VisitsTab visits={visits} />}
      </div>

      <AddNoteDialog open={adding === "note"} patient={patient} onClose={() => setAdding(null)} />
      <AddReportDialog open={adding === "report"} patient={patient} onClose={() => setAdding(null)} />
      <AddVaccinationDialog patientId={patient.id} open={adding === "vaccine"} onClose={() => setAdding(null)} />
    </div>
  );
}

function ChartHeader({ patient, onAddNote }: { patient: Patient; onAddNote: () => void }) {
  const p = patient.profile;
  const [more, setMore] = useState(false);
  const bmi = bmiOf(p);
  const visits = patient.appointments ?? [];
  const last = visits.find((a) => a.status === "completed");
  const next = [...visits].reverse().find((a) => (a.status === "confirmed" || a.status === "requested") && new Date(a.scheduled_at).getTime() > Date.now());

  const details: [string, string | null | undefined][] = [
    ["Date of birth", p?.date_of_birth ? fmtDay(p.date_of_birth) : null],
    ["NID", p?.nid_number],
    ["Occupation", p?.occupation],
    ["Marital status", p?.marital_status],
    ["Address", p?.address],
    ["Emergency contact", [p?.emergency_contact_name, p?.emergency_contact_phone].filter(Boolean).join(" · ")],
    ["Email", patient.email],
  ];
  const shown = details.filter(([, v]) => v);

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
        <UserAvatar name={patient.name || "?"} seed={patient.id} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold">{patient.name || "Unnamed patient"}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{demographics(p) || "Age, sex and blood group not recorded"}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><Phone className="h-3.5 w-3.5" aria-hidden />{p?.phone || "No phone on file"}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Link to={`/doctor/prescribe?patient=${patient.id}`} className={rowBtn.primary}><FilePlus2 className="h-4 w-4" /> New Rx</Link>
          <button onClick={onAddNote} className={rowBtn.ghost}><Plus className="h-4 w-4" /> Add note</button>
        </div>
      </div>

      {/* Clinical alerts: always shown, so "none recorded" is a statement, not a gap. */}
      <div className="grid gap-px border-t border-border bg-border sm:grid-cols-3">
        <Alert icon={AlertTriangle} label="Allergies" value={p?.allergies} tone="bad" none="No known allergies recorded" />
        <Alert icon={HeartPulse} label="Conditions" value={p?.chronic_conditions} tone="warn" none="None recorded" />
        <Alert icon={Pill} label="Current medicines" value={p?.current_medications} tone="neutral" none="None recorded" />
      </div>

      <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-4">
        <Vital icon={Ruler} label="Height" value={p?.height_cm != null ? `${p.height_cm} cm` : "—"} />
        <Vital icon={Weight} label="Weight" value={p?.weight_kg != null ? `${p.weight_kg} kg` : "—"} />
        <Vital icon={Activity} label="BMI" value={bmi?.value ?? "—"} hint={bmi?.hint} tone={bmi?.tone} />
        <Vital icon={CalendarDays} label={next ? "Next visit" : "Last visit"} value={next ? clinicDate(next.scheduled_at) : last ? clinicDate(last.scheduled_at) : "—"} hint={next ? clinicTime(next.scheduled_at) : last ? last.doctor.name : undefined} />
      </div>

      {shown.length > 0 && (
        <div className="border-t border-border">
          <button onClick={() => setMore((m) => !m)} aria-expanded={more} className="flex w-full items-center justify-between px-5 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
            Personal details <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} aria-hidden />
          </button>
          {more && (
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 px-5 pb-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {shown.map(([label, value]) => (
                <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>
              ))}
            </dl>
          )}
        </div>
      )}
    </Card>
  );
}

const ALERT_TONES: Record<Tone, string> = { bad: "text-rose-700", warn: "text-amber-700", neutral: "text-muted-foreground", good: "text-emerald-700" };

function Alert({ icon: Icon, label, value, tone, none }: { icon: typeof Pill; label: string; value?: string | null; tone: Tone; none: string }) {
  return (
    <div className={cn("bg-card px-5 py-3", value && tone === "bad" && "bg-rose-50/60")}>
      <p className={cn("flex items-center gap-1.5 text-xs font-semibold", value ? ALERT_TONES[tone] : "text-muted-foreground")}><Icon className="h-3.5 w-3.5" aria-hidden />{label}</p>
      <p className={cn("mt-0.5 text-sm", value ? "font-medium" : "text-muted-foreground")}>{value || none}</p>
    </div>
  );
}

function Vital({ icon: Icon, label, value, hint, tone }: { icon: typeof Pill; label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <div className="bg-card px-5 py-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
      {hint && <p className={cn("truncate text-xs", tone ? ALERT_TONES[tone] : "text-muted-foreground")}>{hint}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ tabs

function Overview({ patient, onTab }: { patient: Patient; onTab: (t: Tab) => void }) {
  const [openRx, setOpenRx] = useState<Prescription | null>(null);
  const [detail, setDetail] = useState<RecordDetail | null>(null);
  const active = (patient.prescriptions ?? []).filter(isActiveRx);
  const reports = (patient.test_reports ?? []).slice(0, 4);
  const notes = (patient.records ?? []).slice(0, 3);
  const more = (n: number, t: Tab) => <button onClick={() => onTab(t)} className="text-sm font-medium text-primary hover:underline">All {n}</button>;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <ListCard title="Active prescriptions" sub="Valid and not yet dispensed" action={more(patient.prescriptions?.length ?? 0, "rx")} empty="No active prescriptions.">
          {active.map((r) => (
            <ListRow key={r.id} lead={<IconBadge icon={Pill} tone="good" />}
              title={<button onClick={() => setOpenRx(r)} className="truncate text-left hover:text-primary">{medicineSummary(r, 3)}</button>}
              meta={[medicineCount(r), r.doctor?.name, fmtDate(r.created_at)].filter(Boolean).join(" · ")}
              trailing={<ValidityBadge expiresAt={r.expires_at} isExpired={r.is_expired} />}
            />
          ))}
        </ListCard>

        <ListCard title="Latest test results" action={more(patient.test_reports?.length ?? 0, "reports")} empty="No test reports yet.">
          {reports.map((t) => {
            const n = abnormalCount(t);
            return (
              <ListRow key={t.id} lead={<IconBadge icon={FlaskConical} tone={n ? "bad" : "neutral"} />}
                title={<button onClick={() => setDetail({ kind: "report", item: t })} className="truncate text-left hover:text-primary">{t.test_name}</button>}
                meta={`${fmtDay(t.reported_on)}${t.report_no ? ` · ${t.report_no}` : ""}`}
                trailing={t.results?.length ? <Chip tone={n ? "bad" : "good"}>{n ? `${n} abnormal` : "Normal"}</Chip> : t.has_file ? <Chip tone="neutral">File</Chip> : undefined}
              />
            );
          })}
        </ListCard>

        <ListCard title="Recent notes" action={more(patient.records?.length ?? 0, "notes")} empty="No notes yet.">
          {notes.map((r) => (
            <ListRow key={r.id} lead={<IconBadge icon={FileText} />}
              title={<button onClick={() => setDetail({ kind: "note", item: r })} className="truncate text-left hover:text-primary">{r.title}</button>}
              meta={`${r.kind} · ${r.author?.name ?? "—"} · ${fmtDate(r.created_at)}`}
            />
          ))}
        </ListCard>
      </div>

      {/* On a single column (phones, tablets) the body map leads; side by side it sits on the right. */}
      <div className="order-first min-w-0 xl:order-none">
        <BodyMap compact records={patient.records} reports={patient.test_reports} title="শরীর · Body map" />
      </div>

      <PrescriptionSheet prescription={openRx} onClose={() => setOpenRx(null)} />
      <RecordDetailDialog detail={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

function NotesTab({ patient, onAdd }: { patient: Patient; onAdd: () => void }) {
  const parts = useBodyPartMap();
  const notes = patient.records ?? [];
  return (
    <ListCard title="Clinical notes" sub="Newest first" action={<button onClick={onAdd} className={rowBtn.ghost}><Plus className="h-4 w-4" /> Add note</button>} empty="No notes for this patient yet.">
      {notes.map((r) => (
        <li key={r.id} className="flex gap-3 px-5 py-4">
          <IconBadge icon={r.kind === "Diagnosis" ? ClipboardList : FileText} tone={r.kind === "Diagnosis" ? "warn" : "neutral"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{r.title}</p>
              <Chip tone={r.kind === "Diagnosis" ? "warn" : "neutral"}>{r.kind}</Chip>
              {r.body_part && <Chip tone="info">{bodyPartLabel(parts.get(r.body_part))}</Chip>}
            </div>
            <p className="text-xs text-muted-foreground">{r.author?.name ?? "—"} · {fmtDate(r.created_at)}</p>
            <p className="mt-2 whitespace-pre-line text-sm">{r.content}</p>
          </div>
        </li>
      ))}
    </ListCard>
  );
}

function ReportsTab({ reports, onAdd }: { reports: TestReport[]; onAdd: () => void }) {
  const parts = useBodyPartMap();
  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-semibold">Test reports</h2>
          <p className="text-xs text-muted-foreground">From the lab or uploaded here. Valid for 3 months from the test date.</p>
        </div>
        <button onClick={onAdd} className={rowBtn.ghost}><Plus className="h-4 w-4" /> Add report</button>
      </Card>
      {reports.map((t) => <ReportCard key={t.id} report={t} partLabel={bodyPartLabel(parts.get(t.body_part ?? ""))} />)}
      {reports.length === 0 && <Card className="py-10 text-center text-sm text-muted-foreground">No test reports yet.</Card>}
    </div>
  );
}

function PrescriptionsTab({ patient }: { patient: Patient }) {
  const [openRx, setOpenRx] = useState<Prescription | null>(null);
  const rx = patient.prescriptions ?? [];
  return (
    <>
      <ListCard title="Prescriptions" sub="Click one to see every medicine" action={<Link to={`/doctor/prescribe?patient=${patient.id}`} className={rowBtn.ghost}><FilePlus2 className="h-4 w-4" /> New Rx</Link>} empty="No prescriptions yet.">
        {rx.map((r) => (
          <li key={r.id}>
            <button onClick={() => setOpenRx(r)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-muted/40">
              <IconBadge icon={Pill} tone={isActiveRx(r) ? "good" : "neutral"} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{medicineSummary(r, 3)}</span>
                <span className="block truncate text-xs text-muted-foreground">{[medicineCount(r), r.diagnosis, r.doctor?.name, fmtDate(r.created_at)].filter(Boolean).join(" · ")}</span>
                {r.code && <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">Code {r.code}</span>}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {r.status === "dispensed" ? <Chip tone="neutral">Dispensed</Chip> : <ValidityBadge expiresAt={r.expires_at} isExpired={r.is_expired} />}
              </span>
            </button>
          </li>
        ))}
      </ListCard>
      <PrescriptionSheet prescription={openRx} onClose={() => setOpenRx(null)} />
    </>
  );
}

function VaccinesTab({ patient, onAdd }: { patient: Patient; onAdd: () => void }) {
  const vaccines = patient.vaccinations ?? [];
  return (
    <ListCard title="Vaccinations" sub="Most recent first" action={<button onClick={onAdd} className={rowBtn.ghost}><Plus className="h-4 w-4" /> Add vaccination</button>} empty="No vaccinations recorded yet.">
      {vaccines.map((v) => (
        <ListRow
          key={v.id}
          lead={<IconBadge icon={Syringe} tone={v.source === "self" ? "warn" : "good"} />}
          title={<span className="flex flex-wrap items-center gap-2">{v.vaccine}{v.dose && <span className="text-xs font-normal text-muted-foreground">{v.dose}</span>}<VaccinationSource v={v} /></span>}
          meta={<>Given {fmtDay(v.administered_on)}{v.provider ? ` · ${v.provider}` : ""}{v.next_due_on && <> · next <NextDose v={v} /></>}</>}
          trailing={<DeleteVaccinationButton patientId={patient.id} v={v} />}
        />
      ))}
    </ListCard>
  );
}

const VISIT_CHIP: Record<Appointment["status"], [string, Tone | "info"]> = {
  requested: ["Requested", "warn"], confirmed: ["Confirmed", "info"], completed: ["Seen", "good"], cancelled: ["Cancelled", "neutral"],
};

function VisitsTab({ visits }: { visits: Appointment[] }) {
  return (
    <ListCard title="Visits" sub="Every appointment with any doctor, newest first" empty="No visits yet.">
      {visits.map((a) => (
        <ListRow key={a.id}
          lead={<DateBadge top={new Date(a.scheduled_at).toLocaleDateString(undefined, { month: "short" })} day={new Date(a.scheduled_at).getDate()} />}
          title={a.reason}
          meta={`${clinicDate(a.scheduled_at)}, ${clinicTime(a.scheduled_at)} · ${a.doctor.name}`}
          trailing={<Chip tone={VISIT_CHIP[a.status][1]}>{VISIT_CHIP[a.status][0]}</Chip>}
        />
      ))}
    </ListCard>
  );
}

// ------------------------------------------------------------------ add dialogs

function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function DialogButtons({ form, onClose, busy, label }: { form: string; onClose: () => void; busy: boolean; label: string }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className={rowBtn.ghost}>Cancel</button>
      <button type="submit" form={form} disabled={busy} className={rowBtn.primary}>{busy ? "Saving…" : label}</button>
    </div>
  );
}

function AddNoteDialog({ open, patient, onClose }: { open: boolean; patient: Patient; onClose: () => void }) {
  const add = useAddRecord(patient.id);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    add.mutate(
      { title: String(f.get("title") ?? "").trim(), kind: String(f.get("kind")) as NewRecordKind, content: String(f.get("content") ?? "").trim(), body_part: String(f.get("body_part") ?? "") || null },
      { onSuccess: onClose },
    );
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add clinical note" description={patient.name} footer={<DialogButtons form="add-note" onClose={onClose} busy={add.isPending} label="Save note" />}>
      <form id="add-note" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Title"><input name="title" required maxLength={500} placeholder="e.g. Follow-up: blood pressure" className={fieldCls} /></Field>
          <Field label="Type"><select name="kind" className={fieldCls}>{NOTE_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        </div>
        <Field label="Body part" hint="Optional. Marks the note on the body map."><BodyPartSelect className={fieldCls} /></Field>
        <Field label="Findings"><textarea name="content" required maxLength={20000} rows={5} placeholder="History, examination, assessment and plan…" className={areaCls} /></Field>
      </form>
    </Dialog>
  );
}

function AddReportDialog({ open, patient, onClose }: { open: boolean; patient: Patient; onClose: () => void }) {
  const upload = useUploadTestReport(patient.id);
  const today = todayISO();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    // Drop empty optional fields so the API sees them as absent.
    for (const key of ["body_part", "result_text", "notes"]) if (!String(data.get(key) ?? "").trim()) data.delete(key);
    if (!(data.get("file") instanceof File) || !(data.get("file") as File).size) data.delete("file");
    upload.mutate(data, { onSuccess: onClose });
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add test report" description={`${patient.name} · attach the file, type the result, or both`} footer={<DialogButtons form="add-report" onClose={onClose} busy={upload.isPending} label="Save report" />}>
      <form id="add-report" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Test name"><input name="test_name" required maxLength={200} placeholder="e.g. Complete Blood Count" className={fieldCls} /></Field>
          <Field label="Test date"><DatePicker name="reported_on" required max={today} defaultValue={today} aria-label="Test date" /></Field>
        </div>
        <Field label="Body part" hint="Optional."><BodyPartSelect className={fieldCls} /></Field>
        <Field label="Result"><textarea name="result_text" maxLength={20000} rows={4} placeholder="Values and findings (optional if you attach the file)…" className={areaCls} /></Field>
        <Field label="Report file" hint="PDF, JPG or PNG up to 10 MB.">
          <input name="file" type="file" accept="application/pdf,image/jpeg,image/png" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium" />
        </Field>
        <Field label="Notes" hint="Optional."><input name="notes" maxLength={2000} className={fieldCls} /></Field>
      </form>
    </Dialog>
  );
}


