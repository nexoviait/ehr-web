import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Activity, AlertTriangle, CalendarDays, Droplet, Eye, FileText, FlaskConical, HeartPulse, Inbox, Paperclip, Pencil, Pill, Plus, QrCode, RotateCcw, Ruler, Search, Syringe, type LucideIcon } from "lucide-react";
import { clinicDate, clinicTime } from "@/components/dashboard";
import { AddVaccinationDialog, DeleteVaccinationButton, dueVaccinations, NextDose, VaccinationSource } from "@/components/vaccinations";
import { bmiOf } from "@/lib/patient";
import { toast } from "sonner";
import { useActingPatient } from "@/lib/acting-patient";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { bodyPartLabel, useBodyPartMap } from "@/components/body-part-select";
import { Pagination } from "@/components/pagination";
import { PrescriptionPass } from "@/components/prescription-pass";
import { DownloadPdfButton } from "@/components/lab-results";
import { PatientPrescription } from "@/components/prescription-sheet";
import { RecordDetailDialog, type RecordDetail } from "@/components/record-detail";
import { isRenewable, RenewalAction, RenewalState, RequestRenewalDialog } from "@/components/renewal-request";
import { fmtClinicDay } from "@/components/validity-badge";
import { usePatient } from "@/hooks/queries";
import { apiError } from "@/lib/api";
import { openReportFile } from "@/lib/download";
import { fmtDate, fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment, MedicalRecord, Patient, Prescription, TestReport, Vaccination } from "@/types/api";

type Tab = "prescriptions" | "reports" | "notes" | "vaccinations" | "visits";
type Status = "active" | "dispensed" | "expired";

const PER_PAGE = 10;

/** One status per item, so a label can never contradict the validity date. */
const STATUS: Record<Status, { label: string; badge: string; dot: string }> = {
  active: { label: "Active", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500" },
  dispensed: { label: "Dispensed", badge: "bg-sky-50 text-sky-700 ring-sky-600/20", dot: "bg-sky-500" },
  expired: { label: "Expired", badge: "bg-rose-50 text-rose-700 ring-rose-600/20", dot: "bg-rose-500" },
};

function rxStatus(p: Prescription): Status {
  if (p.status === "dispensed") return "dispensed";
  return p.is_expired ? "expired" : "active";
}

/** Medicines listed in a table row; the rest are one click away in the full prescription. */
const ITEMS_IN_ROW = 3;

const abnormalCount = (t: TestReport) => t.results.filter((r) => r.flag === "low" || r.flag === "high").length;

const reportStatus = (t: TestReport): Status => (t.is_expired ? "expired" : "active");

const TABS: { key: Tab; label: string; icon: LucideIcon }[] = [
  { key: "prescriptions", label: "Prescriptions", icon: Pill },
  { key: "reports", label: "Test reports", icon: FlaskConical },
  { key: "notes", label: "Clinical notes", icon: FileText },
  { key: "vaccinations", label: "Vaccinations", icon: Syringe },
  { key: "visits", label: "Visits", icon: CalendarDays },
];

const VISIT: Record<Appointment["status"], { label: string; badge: string }> = {
  requested: { label: "Awaiting confirmation", badge: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  confirmed: { label: "Confirmed", badge: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  completed: { label: "Seen", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  cancelled: { label: "Cancelled", badge: "bg-muted text-muted-foreground ring-border" },
};

const controlCls = "h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40";

export default function PatientRecords() {
  const acting = useActingPatient();
  const patientId = acting.id ?? "";
  const query = usePatient(acting.id);
  const patientName = query.data?.name ?? "";
  const parts = useBodyPartMap();
  const [tab, setTab] = useState<Tab>("prescriptions");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [page, setPage] = useState(1);
  const [pass, setPass] = useState<Prescription | null>(null);
  const [renewing, setRenewing] = useState<Prescription | null>(null);
  const [openRx, setOpenRx] = useState<Prescription | null>(null);
  const [detail, setDetail] = useState<RecordDetail | null>(null);
  const [addingVaccine, setAddingVaccine] = useState(false);

  const data = query.data;
  const term = search.trim().toLowerCase();
  const matches = (...fields: (string | null | undefined)[]) => !term || fields.some((f) => f?.toLowerCase().includes(term));

  const lists = useMemo(() => ({
    prescriptions: (data?.prescriptions ?? []).filter((p) => matches(p.doctor?.name, p.diagnosis, ...p.items.map((i) => i.medication)) && (!status || rxStatus(p) === status)),
    reports: (data?.test_reports ?? []).filter((t) => matches(t.test_name, t.uploaded_by?.name, t.result_text) && (!status || reportStatus(t) === status)),
    notes: (data?.records ?? []).filter((r) => matches(r.title, r.content, r.kind, r.author?.name)),
    vaccinations: (data?.vaccinations ?? []).filter((v) => matches(v.vaccine, v.provider, v.dose)),
    visits: (data?.appointments ?? []).filter((a) => matches(a.doctor?.name, a.reason)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data, term, status]);

  const counts: Record<Tab, number> = {
    prescriptions: data?.prescriptions?.length ?? 0,
    reports: data?.test_reports?.length ?? 0,
    notes: data?.records?.length ?? 0,
    vaccinations: data?.vaccinations?.length ?? 0,
    visits: data?.appointments?.length ?? 0,
  };
  const rows = lists[tab];
  const total = rows.length;
  const lastPage = Math.max(1, Math.ceil(total / PER_PAGE));
  const current = Math.min(page, lastPage);
  const visible = rows.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const filtered = !!(search || status);
  const hasStatusFilter = tab === "prescriptions" || tab === "reports";

  function changeTab(next: Tab) {
    setTab(next);
    setStatus("");
    setPage(1);
  }

  async function openFile(t: TestReport) {
    try {
      await openReportFile(t.id, t.file_name);
    } catch (err) {
      toast.error(apiError(err, "Could not open the report file."));
    }
  }

  return (
    <>
      <PageHeader title="Medical Records" subtitle="Everything about your health in one place. Prescriptions and test reports are valid for 3 months; expired items stay for your history." />

      {data && <HealthSummary patient={data} self={acting.self} onVaccines={() => changeTab("vaccinations")} />}

      <Card className="overflow-hidden p-0">
        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border px-4" role="tablist" aria-label="Record type">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => changeTab(t.key)}
              className={cn(
                "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition",
                tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", tab === t.key ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>{counts[t.key]}</span>
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder={tab === "prescriptions" ? "Search medicine or doctor…" : tab === "reports" ? "Search test or result…" : tab === "notes" ? "Search notes…" : tab === "visits" ? "Search doctor or reason…" : "Search vaccine…"}
              aria-label="Search records"
              className={cn(controlCls, "w-full pl-9")}
            />
          </div>
          {hasStatusFilter && (
            <select value={status} onChange={(e) => { setStatus(e.target.value as Status | ""); setPage(1); }} className={controlCls} aria-label="Status">
              <option value="">All statuses</option>
              <option value="active">{tab === "reports" ? "Valid" : "Active"}</option>
              <option value="expired">Expired</option>
              {tab === "prescriptions" && <option value="dispensed">Dispensed</option>}
            </select>
          )}
          {tab === "vaccinations" && (
            <button onClick={() => setAddingVaccine(true)} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
              <Plus className="h-4 w-4" /> Add vaccination
            </button>
          )}
          {filtered && (
            <button onClick={() => { setSearch(""); setStatus(""); setPage(1); }} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {query.isLoading ? <Spinner /> : query.isError ? (
            <p className="px-4 py-12 text-center text-muted-foreground">Could not load your records. <button className="font-semibold text-primary" onClick={() => void query.refetch()}>Try again</button></p>
          ) : (
            <table className="w-full text-left text-sm md:min-w-[820px]">
              {/* On phones each row stacks into a card, so the column headings are only shown from md up. */}
              <thead className="hidden border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:table-header-group">
                {tab === "prescriptions" && <HeadRow cols={["Medicines", "Doctor", "Issued", "Valid until", "Status", ""]} />}
                {tab === "reports" && <HeadRow cols={["Test", "Reported by", "Test date", "Valid until", "Status", ""]} />}
                {tab === "notes" && <HeadRow cols={["Note", "Type", "Doctor", "Date", ""]} />}
                {tab === "vaccinations" && <HeadRow cols={["Vaccine", "Date given", "Next dose", "Given at / by", ""]} />}
                {tab === "visits" && <HeadRow cols={["Date", "Doctor", "Reason", "Status"]} />}
              </thead>
              <tbody className="divide-y divide-border">
                {tab === "prescriptions" && (visible as Prescription[]).map((p) => {
                  const s = rxStatus(p);
                  const action = s === "active" && p.code ? (
                    <button onClick={() => setPass(p)} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-deep">
                      <QrCode className="h-3.5 w-3.5" /> Show at pharmacy
                    </button>
                  ) : isRenewable(p) ? (
                    <RenewalAction prescription={p} onRequest={() => setRenewing(p)} />
                  ) : null;
                  return (
                    <tr key={p.id} className="align-top hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => setOpenRx(p)} className="group block text-left" aria-label="Open full prescription">
                          {p.diagnosis && <p className="text-xs font-medium text-muted-foreground">{p.diagnosis}</p>}
                          <ul className="space-y-0.5">
                            {p.items.slice(0, ITEMS_IN_ROW).map((item) => (
                              <li key={item.id} className="text-sm">
                                <span className="font-medium group-hover:text-primary">{item.medication}</span>
                                <span className="text-xs text-muted-foreground"> · {item.dosage} · {item.duration}</span>
                              </li>
                            ))}
                          </ul>
                          <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:underline">
                            <Eye className="h-3.5 w-3.5" />
                            {p.items.length > ITEMS_IN_ROW ? `+${p.items.length - ITEMS_IN_ROW} more · View full prescription` : "View full prescription"}
                          </span>
                        </button>
                        <MobileMeta
                          lines={[p.doctor?.name, `Issued ${fmtDay(p.created_at)}`, `${s === "expired" ? "Expired" : "Valid until"} ${fmtClinicDay(p.expires_at)}`]}
                          status={<><StatusBadge status={s} /><RenewalState prescription={p} /></>}
                          action={action}
                        />
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">{p.doctor?.name}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground md:table-cell">{fmtDay(p.created_at)}</td>
                      <td className={cn("hidden whitespace-nowrap px-4 py-3 md:table-cell", s === "expired" ? "text-rose-700" : "text-muted-foreground")}>{fmtClinicDay(p.expires_at)}</td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        <StatusBadge status={s} />
                        {s === "dispensed" && p.dispensed_at && <p className="mt-1 text-xs text-muted-foreground">on {fmtDate(p.dispensed_at)}</p>}
                        <div><RenewalState prescription={p} /></div>
                      </td>
                      <td className="hidden px-4 py-3 text-right md:table-cell">
                        {action ?? <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  );
                })}

                {tab === "reports" && (visible as TestReport[]).map((t) => {
                  const s = reportStatus(t);
                  const actions = (
                    <div className="inline-flex gap-2">
                      {t.has_file && (
                        <button onClick={() => void openFile(t)} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted">
                          <Paperclip className="h-3.5 w-3.5" /> File
                        </button>
                      )}
                      <button onClick={() => setDetail({ kind: "report", item: t })} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted">
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      <DownloadPdfButton report={t} variant="icon" />
                    </div>
                  );
                  return (
                    <tr key={t.id} className="align-top hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <p className="font-medium">{t.test_name}</p>
                        <p className="text-xs text-muted-foreground">{[t.report_no, t.specimen, t.results.length ? `${t.results.length} results` : null].filter(Boolean).join(" · ")}</p>
                        {abnormalCount(t) > 0 && <p className="mt-0.5 text-xs font-semibold text-rose-700">{abnormalCount(t)} outside normal range</p>}
                        {t.body_part && <p className="text-xs font-medium text-primary">{bodyPartLabel(parts.get(t.body_part))}</p>}
                        <MobileMeta
                          lines={[t.uploaded_by?.name, `Tested ${fmtDay(t.reported_on)}`, `${s === "expired" ? "Expired" : "Valid until"} ${fmtClinicDay(t.expires_at)}`]}
                          status={<StatusBadge status={s} label={s === "active" ? "Valid" : undefined} />}
                          action={actions}
                        />
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">{t.uploaded_by?.name}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground md:table-cell">{fmtDay(t.reported_on)}</td>
                      <td className={cn("hidden whitespace-nowrap px-4 py-3 md:table-cell", s === "expired" ? "text-rose-700" : "text-muted-foreground")}>{fmtClinicDay(t.expires_at)}</td>
                      <td className="hidden px-4 py-3 md:table-cell"><StatusBadge status={s} label={s === "active" ? "Valid" : undefined} /></td>
                      <td className="hidden px-4 py-3 text-right md:table-cell">{actions}</td>
                    </tr>
                  );
                })}

                {tab === "notes" && (visible as MedicalRecord[]).map((r) => {
                  const view = (
                    <button onClick={() => setDetail({ kind: "note", item: r })} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted">
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                  );
                  return (
                    <tr key={r.id} className="align-top hover:bg-muted/40">
                      <td className="max-w-md px-4 py-3">
                        <p className="font-medium">{r.title}</p>
                        <p className="line-clamp-2 text-xs text-muted-foreground md:line-clamp-1">{r.content}</p>
                        {r.body_part && <p className="text-xs font-medium text-primary">{bodyPartLabel(parts.get(r.body_part))}</p>}
                        <MobileMeta lines={[r.kind, r.author?.name, fmtDate(r.created_at)]} action={view} />
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell"><span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{r.kind}</span></td>
                      <td className="hidden px-4 py-3 md:table-cell">{r.author?.name}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground md:table-cell">{fmtDate(r.created_at)}</td>
                      <td className="hidden px-4 py-3 text-right md:table-cell">{view}</td>
                    </tr>
                  );
                })}

                {tab === "vaccinations" && (visible as Vaccination[]).map((v) => (
                  <tr key={v.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium">{v.vaccine}{v.dose && <span className="ml-1.5 text-xs font-normal text-muted-foreground">· {v.dose}</span>}</p>
                          <div className="mt-1"><VaccinationSource v={v} /></div>
                          <MobileMeta lines={[`Given ${fmtDay(v.administered_on)}`, v.provider || null]} />
                          {v.next_due_on && <p className="mt-1 text-xs md:hidden"><NextDose v={v} /></p>}
                        </div>
                        <span className="md:hidden"><DeleteVaccinationButton patientId={patientId} v={v} /></span>
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground md:table-cell">{fmtDay(v.administered_on)}</td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-sm md:table-cell"><NextDose v={v} /></td>
                    <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{v.provider || "—"}</td>
                    <td className="hidden px-4 py-3 text-right md:table-cell"><DeleteVaccinationButton patientId={patientId} v={v} /></td>
                  </tr>
                ))}

                {tab === "visits" && (visible as Appointment[]).map((a) => (
                  <tr key={a.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <p className="font-medium md:font-normal">{clinicDate(a.scheduled_at)}, {clinicTime(a.scheduled_at)}</p>
                      <MobileMeta lines={[a.doctor?.name ?? null, a.reason]} />
                      <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset md:hidden", VISIT[a.status].badge)}>{VISIT[a.status].label}</span>
                    </td>
                    <td className="hidden px-4 py-3 font-medium md:table-cell">{a.doctor?.name}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{a.reason}</td>
                    <td className="hidden px-4 py-3 md:table-cell"><span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", VISIT[a.status].badge)}>{VISIT[a.status].label}</span></td>
                  </tr>
                ))}

                {visible.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-14 text-center">
                    <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
                    <p className="mt-2 font-medium">{filtered ? "Nothing matches these filters" : `No ${TABS.find((t) => t.key === tab)!.label.toLowerCase()} yet`}</p>
                    {!filtered && (
                      tab === "vaccinations" ? (
                        <button onClick={() => setAddingVaccine(true)} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><Plus className="h-4 w-4" /> Add one from your vaccination card</button>
                      ) : tab === "visits" ? (
                        <Link to="/patient/appointments" className="mt-1 inline-block text-sm font-medium text-primary hover:underline">Book an appointment</Link>
                      ) : <p className="mt-1 text-sm text-muted-foreground">They appear here when your doctor adds them.</p>
                    )}
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
          <p className="text-muted-foreground">
            {total > 0 ? <>Showing <span className="font-medium text-foreground">{(current - 1) * PER_PAGE + 1}–{Math.min(current * PER_PAGE, total)}</span> of <span className="font-medium text-foreground">{total}</span></> : "No results"}
          </p>
          <Pagination meta={{ current_page: current, last_page: lastPage, total, per_page: PER_PAGE }} onPage={setPage} />
        </div>
      </Card>

      {pass && <PrescriptionPass prescription={pass} patientName={patientName} onClose={() => setPass(null)} />}
      <RequestRenewalDialog prescription={renewing} onClose={() => setRenewing(null)} />
      <PatientPrescription prescription={openRx} patientName={patientName} onClose={() => setOpenRx(null)} />

      <RecordDetailDialog detail={detail} onClose={() => setDetail(null)} />
      <AddVaccinationDialog patientId={patientId} open={addingVaccine} onClose={() => setAddingVaccine(false)} self={acting.self && !acting.onBehalf} />
    </>
  );
}

/** Phone-only summary under a record: the details that sit in their own columns on wider screens. */
function MobileMeta({ lines, status, action }: { lines: (string | null | undefined)[]; status?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-2 space-y-2 md:hidden">
      <p className="text-xs text-muted-foreground">{lines.filter(Boolean).join(" · ")}</p>
      {(status || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {status && <div className="flex flex-wrap items-center gap-2">{status}</div>}
          {action}
        </div>
      )}
    </div>
  );
}

function HeadRow({ cols }: { cols: string[] }) {
  return (
    <tr>
      {cols.map((c, i) => (
        <th key={i} scope="col" className={cn("px-4 py-3", i === cols.length - 1 && c === "" && "text-right")}>
          {c || <span className="sr-only">Actions</span>}
        </th>
      ))}
    </tr>
  );
}

function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", s.badge)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} /> {label ?? s.label}
    </span>
  );
}

/** The facts any clinician would want first, plus what is coming up. */
function HealthSummary({ patient, self, onVaccines }: { patient: Patient; /** The patient's own view (they can edit it). */ self: boolean; onVaccines: () => void }) {
  const p = patient.profile;
  const bmi = bmiOf(p);
  const due = dueVaccinations(patient.vaccinations, 60)[0];
  const item = (icon: LucideIcon, label: string, value: ReactNode, tone?: "bad" | "warn") => {
    const Icon = icon;
    return (
      <div className={cn("min-w-0 bg-card px-4 py-3", tone === "bad" && value && "bg-rose-50/60")}>
        <p className={cn("flex items-center gap-1.5 text-xs", tone === "bad" && value ? "font-semibold text-rose-700" : tone === "warn" && value ? "font-semibold text-amber-700" : "text-muted-foreground")}><Icon className="h-3.5 w-3.5" aria-hidden />{label}</p>
        <div className={cn("mt-0.5 text-sm", value ? "font-medium" : "text-muted-foreground")}>{value || "Not recorded"}</div>
      </div>
    );
  };
  return (
    <Card className="mb-6 overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="font-semibold">{self ? "My health at a glance" : "Health at a glance"}</h2>
          <p className="text-xs text-muted-foreground">Shown to your doctors. Keep it up to date.</p>
        </div>
        {self && <Link to="/patient/profile" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"><Pencil className="h-4 w-4" /> Edit</Link>}
      </div>
      <div className="grid grid-cols-2 gap-px border-t border-border bg-border lg:grid-cols-3">
        {item(Droplet, "Blood group", p?.blood_group)}
        {item(AlertTriangle, "Allergies", p?.allergies, "bad")}
        {item(HeartPulse, "Conditions", p?.chronic_conditions, "warn")}
        {item(Pill, "Current medicines", p?.current_medications)}
        {item(Ruler, "Height · weight", p?.height_cm != null || p?.weight_kg != null ? [p?.height_cm != null ? `${p.height_cm} cm` : null, p?.weight_kg != null ? `${p.weight_kg} kg` : null].filter(Boolean).join(" · ") : null)}
        {item(Activity, "BMI", bmi ? <>{bmi.value} <span className={cn("text-xs", bmi.tone === "good" ? "text-emerald-700" : bmi.tone === "bad" ? "text-rose-700" : "text-amber-700")}>{bmi.hint}</span></> : null)}
      </div>
      <button onClick={onVaccines} className="flex w-full items-center gap-2 border-t border-border px-5 py-3 text-left text-sm hover:bg-muted/40">
        <Syringe className="h-4 w-4 text-muted-foreground" aria-hidden />
        {due ? <span><span className="font-medium">{due.vaccine}{due.dose ? ` (${due.dose})` : ""}</span> next dose: <NextDose v={due} /></span>
          : <span className="text-muted-foreground">{patient.vaccinations?.length ? `${patient.vaccinations.length} vaccination${patient.vaccinations.length === 1 ? "" : "s"} on record. No dose due soon.` : "No vaccinations recorded yet. Add them from your vaccination card."}</span>}
      </button>
    </Card>
  );
}
