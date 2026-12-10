import { useDeferredValue, useState, type FormEvent } from "react";
import { Check, FlaskConical, Inbox, RotateCcw, Search, ShieldCheck, Stethoscope, Pill, UserPlus, X } from "lucide-react";
import { Card, FormField, inputCls, PageHeader, PrimaryButton, Spinner } from "@/components/app-ui";
import { Dialog } from "@/components/dialog";
import { Pagination } from "@/components/pagination";
import { useAdminUsers, useAssignDoctor, useDoctors, useReviewStaffRequest, useStaffRequests } from "@/hooks/queries";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StaffRequest, StaffRequestStatus, StaffRole } from "@/types/api";

type Tab = StaffRequestStatus | "all";
type RoleFilter = "" | StaffRole;

const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

const STATUS: Record<StaffRequestStatus, { label: string; badge: string; dot: string }> = {
  pending: { label: "Pending", badge: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  approved: { label: "Approved", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500" },
  rejected: { label: "Rejected", badge: "bg-rose-50 text-rose-700 ring-rose-600/20", dot: "bg-rose-500" },
};

const ROLE = {
  doctor: { label: "Doctor", icon: Stethoscope, badge: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  pharmacy: { label: "Pharmacist", icon: Pill, badge: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  lab: { label: "Lab technician", icon: FlaskConical, badge: "bg-amber-50 text-amber-800 ring-amber-600/20" },
} as const satisfies Record<StaffRole, unknown>;

const controlCls = "h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

export default function AdminStaff() {
  const [tab, setTab] = useState<Tab>("pending");
  const [role, setRole] = useState<RoleFilter>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [decision, setDecision] = useState<{ request: StaffRequest; approve: boolean } | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const term = useDeferredValue(search.trim());

  const list = useStaffRequests({ status: tab === "all" ? undefined : tab, role, search: term, page, per_page: perPage });
  const counts: Record<Tab, number | undefined> = {
    pending: useStaffRequests({ status: "pending", per_page: 1 }).data?.meta.total,
    approved: useStaffRequests({ status: "approved", per_page: 1 }).data?.meta.total,
    rejected: useStaffRequests({ status: "rejected", per_page: 1 }).data?.meta.total,
    all: useStaffRequests({ per_page: 1 }).data?.meta.total,
  };
  const review = useReviewStaffRequest();
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;
  const filtered = !!(role || search);
  const first = meta && meta.total ? (meta.current_page - 1) * meta.per_page + 1 : 0;
  const last = meta ? Math.min(meta.current_page * meta.per_page, meta.total) : 0;

  function changeTab(next: Tab) {
    setTab(next);
    setPage(1);
  }

  function confirmDecision() {
    if (!decision) return;
    review.mutate({ id: decision.request.id, approve: decision.approve }, { onSuccess: () => setDecision(null) });
  }

  return (
    <>
      <PageHeader
        title="Staff Access"
        subtitle="Verify credentials before doctor, pharmacy and lab portals are activated."
        action={
          <PrimaryButton onClick={() => setAssignOpen(true)} className="h-11 px-5 text-sm">
            <UserPlus className="h-4 w-4" /> Assign patient to doctor
          </PrimaryButton>
        }
      />

      <Card className="overflow-hidden p-0">
        {/* Status tabs */}
        <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border px-4" role="tablist" aria-label="Request status">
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
              {t.label}
              {counts[t.key] !== undefined && (
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", tab === t.key ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>
                  {counts[t.key]}
                </span>
              )}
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
              placeholder="Search applicant name or email…"
              aria-label="Search applicant"
              className={cn(controlCls, "w-full pl-9")}
            />
          </div>
          <select value={role} onChange={(e) => { setRole(e.target.value as RoleFilter); setPage(1); }} className={controlCls} aria-label="Requested role">
            <option value="">All roles</option>
            <option value="doctor">Doctor</option>
            <option value="pharmacy">Pharmacist</option>
            <option value="lab">Lab technician</option>
          </select>
          {filtered && (
            <button onClick={() => { setRole(""); setSearch(""); setPage(1); }} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          )}
        </div>

        {/* Table */}
        <div className="relative overflow-x-auto">
          {list.isFetching && !list.isLoading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3">Applicant</th>
                <th scope="col" className="w-36 px-4 py-3">Role</th>
                <th scope="col" className="px-4 py-3">Credentials</th>
                <th scope="col" className="w-40 px-4 py-3">Submitted</th>
                <th scope="col" className="w-32 px-4 py-3">Status</th>
                <th scope="col" className="w-48 px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.isLoading && <tr><td colSpan={6}><Spinner /></td></tr>}
              {list.isError && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  Could not load requests. <button className="font-semibold text-primary" onClick={() => void list.refetch()}>Try again</button>
                </td></tr>
              )}
              {!list.isLoading && !list.isError && rows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-14 text-center">
                  <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 font-medium">
                    {filtered ? "No requests match these filters" : tab === "pending" ? "No pending verification requests" : `No ${tab === "all" ? "" : tab + " "}requests yet`}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">Staff apply from their profile page; requests appear here for review.</p>
                </td></tr>
              )}
              {rows.map((r) => {
                const roleInfo = ROLE[r.role];
                const status = STATUS[r.status];
                const RoleIcon = roleInfo.icon;
                return (
                  <tr key={r.id} className="align-top transition-colors hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">{initials(r.user?.name ?? "")}</span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{r.user?.name ?? "Applicant"}</p>
                          <p className="truncate text-xs text-muted-foreground">{r.user?.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", roleInfo.badge)}>
                        <RoleIcon className="h-3.5 w-3.5" /> {roleInfo.label}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="line-clamp-2 whitespace-pre-line text-muted-foreground" title={r.credentials}>{r.credentials}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{fmtDate(r.created_at)}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", status.badge)}>
                        <span className={cn("h-1.5 w-1.5 rounded-full", status.dot)} /> {status.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status === "pending" ? (
                        <div className="inline-flex gap-2">
                          <button
                            onClick={() => setDecision({ request: r, approve: false })}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                          <button
                            onClick={() => setDecision({ request: r, approve: true })}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-deep"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-muted-foreground">
                          <p>by <span className="font-medium text-foreground">{r.reviewed_by?.name ?? "—"}</span></p>
                          <p>{fmtDate(r.reviewed_at)}</p>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
          <p className="text-muted-foreground">
            {meta && meta.total > 0 ? <>Showing <span className="font-medium text-foreground">{first}–{last}</span> of <span className="font-medium text-foreground">{meta.total}</span></> : "No results"}
          </p>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-muted-foreground">
              Rows
              <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }} className="h-8 rounded-md border border-border bg-card px-2 text-sm text-foreground">
                {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <Pagination meta={meta} onPage={setPage} />
          </div>
        </div>
      </Card>

      {/* Approve / reject confirmation */}
      <Dialog
        open={!!decision}
        onClose={() => setDecision(null)}
        title={decision?.approve ? "Approve staff access?" : "Reject this request?"}
        description={
          decision
            ? decision.approve
              ? `${decision.request.user?.name} will get the ${ROLE[decision.request.role].label.toLowerCase()} portal immediately.`
              : `${decision.request.user?.name} will not get the ${ROLE[decision.request.role].label.toLowerCase()} portal. They cannot re-apply for this role.`
            : undefined
        }
        footer={
          <>
            <button onClick={() => setDecision(null)} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
            <button
              onClick={confirmDecision}
              disabled={review.isPending}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold disabled:opacity-60",
                decision?.approve ? "bg-primary text-primary-foreground hover:bg-primary-deep" : "bg-foreground text-background hover:opacity-90",
              )}
            >
              {decision?.approve ? <ShieldCheck className="h-4 w-4" /> : <X className="h-4 w-4" />}
              {review.isPending ? "Saving…" : decision?.approve ? "Approve" : "Reject"}
            </button>
          </>
        }
      >
        {decision && (
          <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-sm">
            <dt className="text-muted-foreground">Applicant</dt><dd className="font-medium">{decision.request.user?.name} <span className="font-normal text-muted-foreground">· {decision.request.user?.email}</span></dd>
            <dt className="text-muted-foreground">Role</dt><dd>{ROLE[decision.request.role].label}</dd>
            <dt className="text-muted-foreground">Credentials</dt><dd className="whitespace-pre-line">{decision.request.credentials}</dd>
          </dl>
        )}
      </Dialog>

      {/* Mounted only while open: no patient/doctor queries until needed, fresh search each time. */}
      {assignOpen && <AssignDialog open onClose={() => setAssignOpen(false)} />}
    </>
  );
}

/** Gives a doctor access to a patient's 360° record. */
function AssignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const term = useDeferredValue(query.trim());
  const patients = useAdminUsers({ role: "patient", search: term, per_page: 50 });
  const doctors = useDoctors();
  const assign = useAssignDoctor();
  const patientList = patients.data?.data ?? [];
  const total = patients.data?.meta.total ?? 0;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    assign.mutate(
      { patient_id: String(f.get("patient_id")), doctor_id: String(f.get("doctor_id")) },
      { onSuccess: () => { setQuery(""); onClose(); } },
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Assign patient to doctor" description="The doctor gets access to this patient's 360° record.">
      <form id="assign-form" onSubmit={submit} className="space-y-4">
        <FormField label="Find patient">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email…" className={cn(inputCls, "pl-10")} />
          </div>
        </FormField>
        <FormField label={total > patientList.length ? `Patient (showing ${patientList.length} of ${total}, refine the search)` : "Patient"}>
          <select name="patient_id" required className={inputCls}>
            <option value="">{patientList.length ? "Select patient…" : "No patients match"}</option>
            {patientList.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.email}</option>)}
          </select>
        </FormField>
        <FormField label="Doctor">
          <select name="doctor_id" required className={inputCls}>
            <option value="">Select doctor…</option>
            {(doctors.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-11 rounded-xl px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <PrimaryButton type="submit" disabled={assign.isPending} className="h-11 text-sm">{assign.isPending ? "Assigning…" : "Assign"}</PrimaryButton>
        </div>
      </form>
    </Dialog>
  );
}
