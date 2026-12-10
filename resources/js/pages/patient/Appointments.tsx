import { useState } from "react";
import { CalendarPlus, CalendarX2, Clock, Stethoscope, X } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { BookingDialog } from "@/components/booking-dialog";
import { useActingPatient } from "@/lib/acting-patient";
import { Dialog } from "@/components/dialog";
import { Pagination } from "@/components/pagination";
import { useAppointments, useAppointmentStatus } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import type { Appointment, AppointmentStatus } from "@/types/api";

type Tab = "upcoming" | "past" | "cancelled";

/** Which visits each tab holds. A confirmed visit whose time has passed moves to Past, not Upcoming. */
const TAB_QUERY: Record<Tab, { status: AppointmentStatus[]; when?: "upcoming" | "past" }> = {
  upcoming: { status: ["requested", "confirmed"], when: "upcoming" },
  past: { status: ["completed", "confirmed", "requested"], when: "past" },
  cancelled: { status: ["cancelled"] },
};

const TABS: { key: Tab; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS: Record<AppointmentStatus, { label: string; badge: string; dot: string }> = {
  requested: { label: "Awaiting confirmation", badge: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  confirmed: { label: "Confirmed", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500" },
  completed: { label: "Completed", badge: "bg-sky-50 text-sky-700 ring-sky-600/20", dot: "bg-sky-500" },
  cancelled: { label: "Cancelled", badge: "bg-slate-50 text-slate-600 ring-slate-500/20", dot: "bg-slate-400" },
};

export default function PatientAppointments() {
  const [tab, setTab] = useState<Tab>("upcoming");
  const [page, setPage] = useState(1);
  const [booking, setBooking] = useState(false);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  const acting = useActingPatient();
  const list = useAppointments({ ...TAB_QUERY[tab], ...acting.scope, page, per_page: 10 });
  const counts: Record<Tab, number | undefined> = {
    upcoming: useAppointments({ ...TAB_QUERY.upcoming, ...acting.scope, per_page: 1 }).data?.meta.total,
    past: useAppointments({ ...TAB_QUERY.past, ...acting.scope, per_page: 1 }).data?.meta.total,
    cancelled: useAppointments({ ...TAB_QUERY.cancelled, ...acting.scope, per_page: 1 }).data?.meta.total,
  };
  const changeStatus = useAppointmentStatus();

  // The API orders upcoming soonest-first and history newest-first.
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;
  const first = meta && meta.total ? (meta.current_page - 1) * meta.per_page + 1 : 0;
  const last = meta ? Math.min(meta.current_page * meta.per_page, meta.total) : 0;

  function confirmCancel() {
    if (!cancelling) return;
    changeStatus.mutate({ id: cancelling.id, status: "cancelled" }, { onSuccess: () => setCancelling(null) });
  }

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle="Book consultations and keep track of your visits."
        action={
          <button onClick={() => setBooking(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep">
            <CalendarPlus className="h-4 w-4" /> Book appointment
          </button>
        }
      />

      <Card className="overflow-hidden p-0">
        <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border px-4" role="tablist" aria-label="Appointments">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => { setTab(t.key); setPage(1); }}
              className={cn(
                "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition",
                tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {counts[t.key] !== undefined && (
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", tab === t.key ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>{counts[t.key]}</span>
              )}
            </button>
          ))}
        </div>

        <div className="relative overflow-x-auto">
          {list.isFetching && !list.isLoading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="w-56 px-4 py-3">Date &amp; time</th>
                <th scope="col" className="px-4 py-3">Doctor</th>
                <th scope="col" className="px-4 py-3">Reason</th>
                <th scope="col" className="w-48 px-4 py-3">Status</th>
                <th scope="col" className="w-28 px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.isLoading && <tr><td colSpan={5}><Spinner /></td></tr>}
              {!list.isLoading && rows.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-14 text-center">
                  <CalendarX2 className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 font-medium">{tab === "upcoming" ? "No upcoming appointments" : tab === "past" ? "No past visits yet" : "No cancelled appointments"}</p>
                  {tab === "upcoming" && (
                    <button onClick={() => setBooking(true)} className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
                      <CalendarPlus className="h-4 w-4" /> Book appointment
                    </button>
                  )}
                </td></tr>
              )}
              {rows.map((a) => {
                const d = new Date(a.scheduled_at);
                const s = STATUS[a.status];
                return (
                  <tr key={a.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="grid w-11 shrink-0 place-items-center rounded-lg bg-muted py-1 text-center leading-none">
                          <span className="text-[10px] font-semibold uppercase text-muted-foreground">{d.toLocaleDateString(undefined, { month: "short" })}</span>
                          <span className="text-base font-bold">{d.getDate()}</span>
                        </div>
                        <div>
                          <p className="font-medium">
                            {d.toLocaleDateString(undefined, { weekday: "long" })}
                            {d.getFullYear() !== new Date().getFullYear() && `, ${d.getFullYear()}`}
                          </p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" />{d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 font-medium"><Stethoscope className="h-4 w-4 text-muted-foreground" />{a.doctor.name}</span>
                    </td>
                    <td className="max-w-xs px-4 py-3"><p className="line-clamp-2 text-muted-foreground" title={a.reason}>{a.reason}</p></td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", s.badge)}>
                        <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} /> {s.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {a.can_cancel && (
                        <button onClick={() => setCancelling(a)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted">
                          <X className="h-3.5 w-3.5" /> Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
          <p className="text-muted-foreground">
            {meta && meta.total > 0 ? <>Showing <span className="font-medium text-foreground">{first}–{last}</span> of <span className="font-medium text-foreground">{meta.total}</span></> : "No results"}
          </p>
          <Pagination meta={meta} onPage={setPage} />
        </div>
      </Card>

      {booking && <BookingDialog open onClose={() => setBooking(false)} patientId={acting.onBehalf ? acting.id ?? undefined : undefined} />}

      <Dialog
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title="Cancel this appointment?"
        description="The time slot will be released for other patients. This can't be undone."
        footer={
          <>
            <button onClick={() => setCancelling(null)} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Keep appointment</button>
            <button onClick={confirmCancel} disabled={changeStatus.isPending} className="h-10 rounded-lg bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90 disabled:opacity-60">
              {changeStatus.isPending ? "Cancelling…" : "Cancel appointment"}
            </button>
          </>
        }
      >
        {cancelling && (
          <div className="rounded-xl bg-muted p-4 text-sm">
            <p className="font-medium">{cancelling.doctor.name}</p>
            <p className="text-muted-foreground">{new Date(cancelling.scheduled_at).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}</p>
            <p className="mt-1 text-muted-foreground">{cancelling.reason}</p>
          </div>
        )}
      </Dialog>
    </>
  );
}
