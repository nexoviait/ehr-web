import { useDeferredValue, useState } from "react";
import { FileText, FlaskConical, Pill, RotateCcw, Search, Settings, ShieldAlert, Syringe, UserRound, type LucideIcon } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { DateRangePicker } from "@/components/date-range-picker";
import { Pagination } from "@/components/pagination";
import { useAuditLogs, type AuditFilters } from "@/hooks/queries";
import { cn } from "@/lib/utils";

/** Action → label and badge colours (kept distinct from each other and from the theme red). */
const ACTIONS: Record<string, { label: string; badge: string; dot: string }> = {
  INSERT: { label: "Created", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500" },
  UPDATE: { label: "Updated", badge: "bg-sky-50 text-sky-700 ring-sky-600/20", dot: "bg-sky-500" },
  VIEW: { label: "Viewed", badge: "bg-violet-50 text-violet-700 ring-violet-600/20", dot: "bg-violet-500" },
  DELETE: { label: "Deleted", badge: "bg-rose-50 text-rose-700 ring-rose-600/20", dot: "bg-rose-500" },
  LOOKUP_FAILED: { label: "Failed code lookup", badge: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  DOWNLOAD: { label: "Downloaded", badge: "bg-violet-50 text-violet-700 ring-violet-600/20", dot: "bg-violet-500" },
  LOGIN: { label: "Signed in", badge: "bg-slate-50 text-slate-700 ring-slate-500/20", dot: "bg-slate-400" },
  LOGIN_FAILED: { label: "Failed sign-in", badge: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  PASSWORD_CHANGED: { label: "Password changed", badge: "bg-sky-50 text-sky-700 ring-sky-600/20", dot: "bg-sky-500" },
  PASSWORD_RESET: { label: "Password reset", badge: "bg-sky-50 text-sky-700 ring-sky-600/20", dot: "bg-sky-500" },
};

const RECORDS: Record<string, { label: string; icon: LucideIcon }> = {
  medical_records: { label: "Medical record", icon: FileText },
  prescriptions: { label: "Prescription", icon: Pill },
  test_reports: { label: "Test report", icon: FlaskConical },
  vaccinations: { label: "Vaccination", icon: Syringe },
  users: { label: "Account", icon: UserRound },
  settings: { label: "Site settings", icon: Settings },
};

const EMPTY: AuditFilters = { action: "", entity: "", search: "", from: "", to: "" };
const selectCls = "h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

function dateParts(iso: string) {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
  };
}

export default function AdminAudit() {
  const [filters, setFilters] = useState<AuditFilters>(EMPTY);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const deferredSearch = useDeferredValue(search.trim());

  const query = useAuditLogs({ ...filters, search: deferredSearch, page, per_page: perPage });
  const logs = query.data?.data ?? [];
  const meta = query.data?.meta;
  const active = Object.values(filters).some(Boolean) || !!search;

  function set<K extends keyof AuditFilters>(key: K, value: AuditFilters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }

  function reset() {
    setFilters(EMPTY);
    setSearch("");
    setPage(1);
  }

  const first = meta && meta.total ? (meta.current_page - 1) * meta.per_page + 1 : 0;
  const last = meta ? Math.min(meta.current_page * meta.per_page, meta.total) : 0;

  return (
    <>
      <PageHeader title="Audit Log" subtitle="Every clinical change and every report or prescription view — who, what, and when." />

      <Card className="overflow-hidden p-0">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search user or patient…"
              aria-label="Search user or patient"
              className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring/40"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={filters.action} onChange={(e) => set("action", e.target.value)} className={selectCls} aria-label="Action">
              <option value="">All actions</option>
              {Object.entries(ACTIONS).map(([key, a]) => <option key={key} value={key}>{a.label}</option>)}
            </select>
            <select value={filters.entity} onChange={(e) => set("entity", e.target.value)} className={selectCls} aria-label="Record type">
              <option value="">All records</option>
              {Object.entries(RECORDS).map(([key, r]) => <option key={key} value={key}>{r.label}</option>)}
            </select>
            <DateRangePicker
              value={{ from: filters.from ?? "", to: filters.to ?? "" }}
              onChange={(r) => { setFilters((f) => ({ ...f, from: r.from, to: r.to })); setPage(1); }}
              placeholder="Any date"
              className="min-w-56"
            />
            {active && (
              <button onClick={reset} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="relative overflow-x-auto">
          {query.isFetching && !query.isLoading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="w-44 px-4 py-3">Date &amp; time</th>
                <th scope="col" className="px-4 py-3">User</th>
                <th scope="col" className="w-44 px-4 py-3">Action</th>
                <th scope="col" className="w-44 px-4 py-3">Record</th>
                <th scope="col" className="px-4 py-3">Patient</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {query.isLoading && (
                <tr><td colSpan={5}><Spinner /></td></tr>
              )}
              {query.isError && (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  Could not load the audit log. <button className="font-semibold text-primary" onClick={() => void query.refetch()}>Try again</button>
                </td></tr>
              )}
              {!query.isLoading && !query.isError && logs.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-12 text-center">
                  <ShieldAlert className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 font-medium">{active ? "No entries match these filters" : "No activity recorded yet"}</p>
                  {active && <button onClick={reset} className="mt-1 text-sm font-semibold text-primary">Clear filters</button>}
                </td></tr>
              )}
              {logs.map((l) => {
                const action = ACTIONS[l.action] ?? { label: l.action, badge: "bg-muted text-muted-foreground ring-border", dot: "bg-muted-foreground" };
                const record = RECORDS[l.entity];
                const RecordIcon = record?.icon ?? FileText;
                const when = dateParts(l.created_at);
                return (
                  <tr key={l.id} className="transition-colors hover:bg-muted/40">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-medium tabular-nums">{when.date}</p>
                      <p className="text-xs tabular-nums text-muted-foreground">{when.time}</p>
                    </td>
                    <td className="px-4 py-3">
                      {l.actor ? (
                        <div className="flex items-center gap-3">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">{initials(l.actor.name)}</span>
                          <span className="font-medium">{l.actor.name}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3" title="Recorded without a signed-in user (e.g. demo data or a system task)">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-muted-foreground">SYS</span>
                          <span className="text-muted-foreground">System</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", action.badge)}>
                        <span className={cn("h-1.5 w-1.5 rounded-full", action.dot)} />
                        {action.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2">
                        <RecordIcon className="h-4 w-4 text-muted-foreground" />
                        {record?.label ?? l.entity}
                      </span>
                    </td>
                    <td className="px-4 py-3">{l.patient?.name ?? <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer: count, page size, paging */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
          <p className="text-muted-foreground">
            {meta && meta.total > 0 ? <>Showing <span className="font-medium text-foreground">{first}–{last}</span> of <span className="font-medium text-foreground">{meta.total}</span></> : "No results"}
          </p>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-muted-foreground">
              Rows
              <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }} className="h-8 rounded-md border border-border bg-card px-2 text-sm text-foreground">
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <Pagination meta={meta} onPage={setPage} />
          </div>
        </div>
      </Card>
    </>
  );
}
