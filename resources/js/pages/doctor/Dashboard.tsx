import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, CalendarCheck2, CalendarClock, Check, CheckCircle2, Clock, Download, FilePlus2, FlaskConical, Inbox, RotateCw, UserRound, Users, X,
} from "lucide-react";
import { Card, PageHeader, Pager, Spinner } from "@/components/app-ui";
import { DailyColumnChart } from "@/components/charts/daily-column-chart";
import {
  AttentionCard, CardHead, Chip as ToneChip, clinicDate, clinicDay, clinicDayNumber, clinicTime, clinicWeekday, DashboardGrid, DateBadge, greeting, headerBtn,
  IconBadge, KpiRow, KpiTile, longDay, plural, Progress, relative, rowBtn as btn, type Tone,
} from "@/components/dashboard";
import { RenewalQueue } from "@/components/renewal-queue";
import { UserAvatar } from "@/components/user-avatar";
import { useDoctorSide } from "@/lib/acting-patient";
import { useAuth } from "@/auth/AuthProvider";
import { useAppointments, useAppointmentStatus, useDoctorOverview, usePatients } from "@/hooks/queries";
import { downloadReportPdf } from "@/lib/download";
import { fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment, DoctorOverview } from "@/types/api";

// ------------------------------------------------------------------ page

/** The doctor's day: who is next, what waits for a decision, what was left open, and fresh lab results. */
export default function DoctorDashboard() {
  const { user } = useAuth();
  const clinic = useDoctorSide() === undefined;
  const overview = useDoctorOverview();
  const o = overview.data;

  return (
    <>
      <PageHeader
        title={clinic ? "Clinic overview" : `${greeting()}, ${user?.name ?? "Doctor"}`}
        subtitle={o ? `${clinic ? "All doctors · " : ""}${daySummary(o)}` : "Your clinic today."}
        action={
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link to="/doctor/prescribe" className={headerBtn.primary}>
              <FilePlus2 className="h-4 w-4" /> New Rx
            </Link>
            <Link to="/doctor/patients" className={headerBtn.secondary}>
              <Users className="h-4 w-4" /> Patients
            </Link>
          </div>
        }
      />

      {overview.isLoading || !o ? <Spinner /> : (
        <>
          <KpiRow>
            <KpiTile
              label="Today's visits"
              value={<>{o.today.completed}<span className="text-base font-semibold text-muted-foreground"> / {o.today.total}</span></>}
              hint={o.today.next ? `Next ${clinicTime(o.today.next.scheduled_at)} · ${o.today.next.patient.name}` : o.today.total ? "All seen for today" : "No visits booked today"}
              icon={CalendarCheck2}
              tone={o.today.remaining ? "good" : "neutral"}
            >
              <Progress done={o.today.completed} total={o.today.total} label="Visits seen today" />
            </KpiTile>
            <KpiTile label="Booking requests" value={o.pending_requests} hint={o.stale_requests ? `${o.stale_requests} past their time` : "Waiting for you to confirm"} icon={Inbox} tone={o.stale_requests ? "bad" : o.pending_requests ? "warn" : "neutral"} />
            <KpiTile label="Renewal requests" value={o.renewals_pending} hint="Patients asking for a refill" icon={RotateCw} tone={o.renewals_pending ? "warn" : "neutral"} />
            <KpiTile label={clinic ? "Patients" : "Patients in care"} value={o.patients} hint={`${o.prescriptions.today} Rx today · ${o.prescriptions.last_7_days} this week`} icon={Users} />
          </KpiRow>

          <NeedsAttention o={o} />

          <DashboardGrid
            main={<>
              <TodaySchedule o={o} />
              <Requests />
              {/* Renewals are decisions too, so they sit with the requests (hidden when none wait). */}
              <div className="[&>section]:mt-0"><RenewalQueue /></div>
            </>}
            side={<>
              <WeekLoad o={o} />
              <ComingUp today={o.date} />
              <LabResults items={o.lab_results} />
              <MyPatients />
            </>}
          />
        </>
      )}
    </>
  );
}

function daySummary(o: DoctorOverview) {
  const day = longDay(o.date);
  if (!o.today.total) return `${day} · no visits booked today`;
  return `${day} · ${o.today.remaining ? `${o.today.remaining} of ${plural(o.today.total, "visit")} still to see` : `all ${plural(o.today.total, "visit")} seen`}`;
}

// ------------------------------------------------------------------ shared bits

/** One status mutation for the whole page; each row only disables itself while it is saving. */
function useStatus() {
  const m = useAppointmentStatus();
  return {
    set: (id: string, status: "confirmed" | "completed" | "cancelled") => m.mutate({ id, status }),
    busy: (id: string) => m.isPending && m.variables?.id === id,
  };
}

const STATUS_CHIP: Record<Appointment["status"], { text: string; tone: Tone | "info" }> = {
  requested: { text: "Request", tone: "warn" },
  confirmed: { text: "Confirmed", tone: "info" },
  completed: { text: "Seen", tone: "good" },
  cancelled: { text: "Cancelled", tone: "neutral" },
};

const Chip = ({ status }: { status: Appointment["status"] }) => <ToneChip tone={STATUS_CHIP[status].tone}>{STATUS_CHIP[status].text}</ToneChip>;

const PatientLink = ({ id, children = "Open 360°" }: { id: string; children?: ReactNode }) => (
  <Link to={`/doctor/patients?id=${id}`} className={btn.link}>{children}</Link>
);

// ------------------------------------------------------------------ needs attention

/** Visits from earlier days still marked confirmed, and requests whose time has gone by. */
function NeedsAttention({ o }: { o: DoctorOverview }) {
  const side = useDoctorSide();
  const status = useStatus();
  const overdue = useAppointments({ status: ["confirmed"], as: side, when: "past", per_page: 20 });
  const stale = useAppointments({ status: ["requested"], as: side, when: "past", per_page: 10 });
  // Earlier today is still today's clinic; it lives in the schedule below.
  const open = (overdue.data?.data ?? []).filter((a) => clinicDay(a.scheduled_at) !== o.date);
  const late = stale.data?.data ?? [];

  if (!o.overdue && !o.stale_requests) return null;

  return (
    <AttentionCard
      summary={<>
        {[o.overdue && `${plural(o.overdue, "past visit")} never closed`, o.stale_requests && `${plural(o.stale_requests, "request")} past their time`].filter(Boolean).join(" · ")}.
        {" "}Mark each visit seen or not attended, and decline requests that can no longer happen.
      </>}
    >
        {open.map((a) => (
          <li key={a.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <UserAvatar name={a.patient.name} seed={a.patient.id} size="sm" />
              <div className="min-w-0">
                <p className="truncate font-medium">{a.patient.name}</p>
                <p className="truncate text-xs text-muted-foreground">{clinicDate(a.scheduled_at)}, {clinicTime(a.scheduled_at)} · {a.reason}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "completed")} className={btn.good}><Check className="h-4 w-4" /> Seen</button>
              <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "cancelled")} className={btn.ghost}><X className="h-4 w-4" /> Didn't come</button>
            </div>
          </li>
        ))}
        {late.map((a) => (
          <li key={a.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <UserAvatar name={a.patient.name} seed={a.patient.id} size="sm" />
              <div className="min-w-0">
                <p className="flex items-center gap-2 truncate font-medium">{a.patient.name} <Chip status="requested" /></p>
                <p className="truncate text-xs text-muted-foreground">Wanted {clinicDate(a.scheduled_at)}, {clinicTime(a.scheduled_at)} · never confirmed</p>
              </div>
            </div>
            <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "cancelled")} className={btn.ghost}><X className="h-4 w-4" /> Decline</button>
          </li>
        ))}
        {(overdue.isLoading || stale.isLoading) && <li className="px-5 py-3"><Spinner /></li>}
    </AttentionCard>
  );
}

// ------------------------------------------------------------------ today

function TodaySchedule({ o }: { o: DoctorOverview }) {
  const status = useStatus();
  const list = o.today.appointments;

  return (
    <Card className="overflow-hidden p-0">
      <CardHead
        title="Today's schedule"
        sub={list.length ? `${o.today.completed} seen · ${o.today.remaining} to go` : undefined}
        action={<span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" /> Clinic time</span>}
      />
      {list.length === 0 ? (
        <div className="border-t border-border px-5 py-10 text-center">
          <CalendarClock className="mx-auto h-8 w-8 text-muted-foreground/60" aria-hidden />
          <p className="mt-2 text-sm text-muted-foreground">No visits booked for today. Confirmed bookings appear here in time order.</p>
        </div>
      ) : (
        <ol className="border-t border-border">
          {list.map((a) => {
            const isNext = o.today.next?.id === a.id;
            const past = new Date(a.scheduled_at).getTime() < Date.now();
            const done = a.status === "completed" || a.status === "cancelled";
            return (
              <li key={a.id} className={cn("flex flex-col gap-3 border-b border-border px-5 py-3 last:border-b-0 sm:flex-row sm:items-center", isNext && "bg-primary-soft/50", done && "opacity-70")}>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="w-16 shrink-0 text-right">
                    <p className={cn("text-sm font-semibold tabular-nums", a.status === "cancelled" && "line-through")}>{clinicTime(a.scheduled_at)}</p>
                    {isNext && <p className="text-[11px] font-semibold text-primary">{relative(a.scheduled_at)}</p>}
                  </div>
                  <span className={cn("h-10 w-1 shrink-0 rounded-full", a.status === "completed" ? "bg-emerald-500" : a.status === "confirmed" ? "bg-sky-500" : a.status === "requested" ? "bg-amber-400" : "bg-border")} aria-hidden />
                  <UserAvatar name={a.patient.name} seed={a.patient.id} size="sm" />
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <span className="truncate">{a.patient.name}</span>
                      {isNext ? <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Next</span> : <Chip status={a.status} />}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{a.reason}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-[4.75rem] sm:justify-end sm:pl-0">
                  {a.status === "requested" && !past && (
                    <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "confirmed")} className={btn.primary}><Check className="h-4 w-4" /> Confirm</button>
                  )}
                  {a.status === "requested" && (
                    <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "cancelled")} className={btn.ghost}>Decline</button>
                  )}
                  {a.status === "confirmed" && (
                    <>
                      <Link to={`/doctor/prescribe?patient=${a.patient.id}`} className={btn.ghost}><FilePlus2 className="h-4 w-4" /> Rx</Link>
                      <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "completed")} className={btn.good}><CheckCircle2 className="h-4 w-4" /> Complete</button>
                    </>
                  )}
                  <PatientLink id={a.patient.id} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ requests

function Requests() {
  const side = useDoctorSide();
  const [page, setPage] = useState(1);
  const status = useStatus();
  const query = useAppointments({ status: ["requested"], as: side, when: "upcoming", page, per_page: 5 });
  const list = query.data?.data ?? [];

  return (
    <Card className="overflow-hidden p-0">
      <CardHead title="Booking requests" sub="Soonest first. Confirming puts the patient in your care." />
      {query.isLoading ? <Spinner /> : list.length === 0 ? (
        <p className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">No requests waiting. New bookings from patients appear here.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {list.map((a) => (
            <li key={a.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar name={a.patient.name} seed={a.patient.id} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.patient.name}</p>
                  <p className="truncate text-xs text-muted-foreground"><span className="font-medium text-foreground">{clinicDate(a.scheduled_at)}, {clinicTime(a.scheduled_at)}</span> · {a.reason}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "confirmed")} className={btn.primary}><Check className="h-4 w-4" /> Confirm</button>
                <button disabled={status.busy(a.id)} onClick={() => status.set(a.id, "cancelled")} className={btn.ghost}><X className="h-4 w-4" /> Decline</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {(query.data?.meta.last_page ?? 1) > 1 && <div className="border-t border-border px-5 py-3"><Pager meta={query.data?.meta} onPage={setPage} /></div>}
    </Card>
  );
}

// ------------------------------------------------------------------ side column

function WeekLoad({ o }: { o: DoctorOverview }) {
  const total = o.week.reduce((n, d) => n + d.confirmed + d.requested + d.completed, 0);
  return (
    <Card>
      <h2 className="font-semibold">Next 7 days</h2>
      <p className="mb-4 text-xs text-muted-foreground">{total} visit{total === 1 ? "" : "s"} booked, including requests</p>
      <DailyColumnChart
        title="Booked visits per day, next 7 days"
        height={140}
        data={o.week.map((d) => {
          const n = d.confirmed + d.requested + d.completed;
          return {
            date: d.date, value: n, label: `${n} visit${n === 1 ? "" : "s"}`,
            sub: [d.completed && `${d.completed} seen`, d.confirmed && `${d.confirmed} confirmed`, d.requested && `${d.requested} requested`].filter(Boolean).join(" · ") || "Nothing booked",
          };
        })}
        valueFormat={(n) => String(n)}
        integers
      />
    </Card>
  );
}

function ComingUp({ today }: { today: string }) {
  const side = useDoctorSide();
  const query = useAppointments({ status: ["confirmed"], as: side, when: "upcoming", per_page: 20 });
  const list = (query.data?.data ?? []).filter((a) => clinicDay(a.scheduled_at) !== today).slice(0, 5);

  return (
    <Card className="overflow-hidden p-0">
      <CardHead title="Coming up" sub="Confirmed visits after today" />
      {query.isLoading ? <Spinner /> : list.length === 0 ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-muted-foreground">Nothing confirmed after today yet.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {list.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-2.5">
              <DateBadge top={clinicWeekday(a.scheduled_at)} day={clinicDayNumber(a.scheduled_at)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.patient.name}</p>
                <p className="truncate text-xs text-muted-foreground">{clinicTime(a.scheduled_at)} · {a.reason}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LabResults({ items }: { items: DoctorOverview["lab_results"] }) {
  const own = useDoctorSide() !== undefined;
  const [busy, setBusy] = useState<string | null>(null);
  const download = async (id: string, no: string) => {
    setBusy(id);
    try { await downloadReportPdf(id, `${no}.pdf`); } finally { setBusy(null); }
  };

  return (
    <Card className="overflow-hidden p-0">
      <CardHead title="New lab results" sub={`${own ? "Your patients" : "All patients"}, last 14 days`} />
      {items.length === 0 ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-muted-foreground">{own ? "No new reports for your patients." : "No new lab reports."}</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
              <IconBadge icon={FlaskConical} tone={r.abnormal ? "bad" : "neutral"} />
              <div className="min-w-0 flex-1">
                <Link to={`/doctor/patients?id=${r.patient.id}`} className="block truncate text-sm font-medium hover:underline">{r.test_name}</Link>
                <p className="truncate text-xs text-muted-foreground">{r.patient.name} · {fmtDay(r.reported_on)}</p>
              </div>
              {r.results > 0 && (
                <ToneChip tone={r.abnormal ? "bad" : "good"}>{r.abnormal ? `${r.abnormal} abnormal` : "Normal"}</ToneChip>
              )}
              <button onClick={() => download(r.id, r.report_no)} disabled={busy === r.id} aria-label={`Download ${r.test_name} PDF`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
                <Download className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MyPatients() {
  const own = useDoctorSide() !== undefined;
  const patients = usePatients({ per_page: 5 });
  const list = patients.data?.data ?? [];
  const total = patients.data?.meta.total ?? 0;

  return (
    <Card className="overflow-hidden p-0">
      <CardHead title={own ? "My patients" : "Patients"} sub={total ? (own ? `${total} in your care` : `${total} registered`) : undefined} action={<Link to="/doctor/patients" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">All <ArrowRight className="h-3.5 w-3.5" /></Link>} />
      {patients.isLoading ? <Spinner /> : list.length === 0 ? (
        <p className="flex items-center justify-center gap-2 border-t border-border px-5 py-6 text-center text-sm text-muted-foreground"><UserRound className="h-4 w-4" /> Patients appear once you confirm a visit or admin assigns them.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-5 py-2">
              <UserAvatar name={p.name} seed={p.id} size="sm" />
              <p className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</p>
              <PatientLink id={p.id} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
