import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, AlertTriangle, CalendarRange, Download, Eye, FilePlus2, FlaskConical, Inbox, Search, Users } from "lucide-react";
import { useUser } from "@/auth/AuthProvider";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { DailyColumnChart } from "@/components/charts/daily-column-chart";
import { CardHead, DashboardGrid, greeting, headerBtn, IconBadge, KpiRow, KpiTile, ListCard, ListRow, longDay, plural } from "@/components/dashboard";
import { downloadReportPdf } from "@/lib/download";
import { Dialog } from "@/components/dialog";
import { DownloadPdfButton, ResultsTable } from "@/components/lab-results";
import { Pagination } from "@/components/pagination";
import { useLabOverview, useLabReports } from "@/hooks/queries";
import { fmtDate, fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LabOverview, TestReport } from "@/types/api";

const abnormal = (t: TestReport) => t.results.filter((r) => r.flag === "low" || r.flag === "high").length;

/** The lab desk: today's work, results the doctor must hear about, and every report entered. */
export default function LabDashboard() {
  const user = useUser();
  const overview = useLabOverview();
  const o = overview.data;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name}`}
        subtitle={o ? `${longDay(o.date)} · ${o.today.count ? `${plural(o.today.count, "report")} entered today` : "no reports entered yet today"}` : "Reports you enter reach the patient and their doctor as soon as they are saved."}
        action={<Link to="/lab/new" className={headerBtn.primary}><FilePlus2 className="h-4 w-4" /> New test report</Link>}
      />

      <KpiRow>
        <KpiTile label="Reports today" loading={!o} value={o?.today.count ?? 0} hint={o?.today.abnormal ? `${o.today.abnormal} with abnormal values` : "None abnormal"} icon={FlaskConical} tone={o?.today.count ? "good" : "neutral"} />
        <KpiTile label="Last 7 days" loading={!o} value={o?.week_total ?? 0} hint={o && `${o.month_total} in the last 30 days`} icon={CalendarRange} />
        <KpiTile label="Abnormal this week" loading={!o} value={o?.week_abnormal ?? 0} hint="Reports with a value out of range" icon={AlertTriangle} tone={o?.week_abnormal ? "bad" : "neutral"} />
        <KpiTile label="Patients tested" loading={!o} value={o?.patients_month ?? 0} hint="Different patients, last 30 days" icon={Users} />
      </KpiRow>

      <DashboardGrid
        main={<>
          {o && <Flagged items={o.flagged} total={o.week_abnormal} />}
          <AllReports />
        </>}
        side={o ? <>
          <Card>
            <h2 className="font-semibold">Reports, last 7 days</h2>
            <p className="mb-4 text-xs text-muted-foreground">{plural(o.week_total, "report")} entered</p>
            <DailyColumnChart
              title="Reports entered per day, last 7 days"
              height={140}
              integers
              valueFormat={(n) => String(n)}
              data={o.daily.map((d) => ({ date: d.date, value: d.count, label: plural(d.count, "report"), sub: d.abnormal ? `${d.abnormal} abnormal` : undefined }))}
            />
          </Card>
          <TopTests items={o.top_tests} />
        </> : <Card><Spinner /></Card>}
      />
    </>
  );
}

/** Reports with values out of range this week: the ones a doctor should hear about. */
function Flagged({ items, total }: { items: LabOverview["flagged"]; total: number }) {
  const [busy, setBusy] = useState<string | null>(null);
  const download = async (id: string, no: string) => {
    setBusy(id);
    try { await downloadReportPdf(id, `${no}.pdf`); } finally { setBusy(null); }
  };
  return (
    <ListCard title="Abnormal results this week" sub="Values outside the reference range. Make sure the referring doctor knows." empty="No abnormal results this week." footer={total > items.length ? `+${total - items.length} more this week. Search the reports below to find them.` : undefined}>
      {items.map((r) => (
        <ListRow
          key={r.id}
          lead={<IconBadge icon={Activity} tone="bad" />}
          title={r.test_name}
          meta={<><span className="font-semibold text-rose-700">{r.abnormal} of {r.results} abnormal</span> · {r.patient.name} · {fmtDay(r.reported_on)} · {r.report_no}</>}
          trailing={
            <span className="flex items-center gap-2">
              <button onClick={() => download(r.id, r.report_no)} disabled={busy === r.id} aria-label={`Download ${r.test_name} PDF`} className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
                <Download className="h-4 w-4" />
              </button>
            </span>
          }
        />
      ))}
    </ListCard>
  );
}

/** Most requested tests in 30 days; thin bars relative to the top test (one series). */
function TopTests({ items }: { items: LabOverview["top_tests"] }) {
  return (
    <Card>
      <h2 className="font-semibold">Most done tests</h2>
      <p className="text-xs text-muted-foreground">Last 30 days</p>
      {items.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No reports yet.</p> : (
        <ol className="mt-3 space-y-3">
          {items.map((t, i) => (
            <li key={t.name} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate"><span className="mr-1.5 tabular-nums text-muted-foreground">{i + 1}.</span>{t.name}</span>
                <span className="shrink-0 font-semibold tabular-nums">{t.count}</span>
              </div>
              <span className="mt-1 block h-1.5 rounded-full bg-muted" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${(t.count / items[0].count) * 100}%`, backgroundColor: "#2a78d6" }} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** Every report this technician entered: search, view, download. */
function AllReports() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const reports = useLabReports({ search: term, page, per_page: 10 });
  const [open, setOpen] = useState<TestReport | null>(null);
  const rows = reports.data?.data ?? [];
  const meta = reports.data?.meta;

  return (
    <>
      <Card className="overflow-hidden p-0">
        <CardHead title="All reports" sub="Patients and their doctors see each report as soon as it is saved." />
        <div className="border-y border-border p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search patient, test or report number…" aria-label="Search reports"
              className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring/40" />
          </div>
        </div>

        {/* Phones: one card per report. Larger screens: the table. */}
        {!reports.isLoading && rows.length > 0 && (
          <ul className="divide-y divide-border sm:hidden">
            {rows.map((t) => (
              <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.test_name}</p>
                  <p className="truncate text-xs text-muted-foreground">{t.patient?.name} · {fmtDay(t.reported_on)}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold">{t.report_no}</span>
                    <ResultSummary report={t} />
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => setOpen(t)} aria-label={`View ${t.test_name}`} className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:bg-muted"><Eye className="h-4 w-4" /></button>
                  <DownloadPdfButton report={t} variant="icon" />
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className={cn("overflow-x-auto", rows.length > 0 && "hidden sm:block")}>
          {reports.isLoading ? <Spinner /> : (
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Report</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Test</th>
                  <th className="px-4 py-3">Test date</th>
                  <th className="px-4 py-3">Results</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((t) => {
                  return (
                    <tr key={t.id} className="hover:bg-muted/40">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold">{t.report_no}</td>
                      <td className="px-4 py-3 font-medium">{t.patient?.name}</td>
                      <td className="px-4 py-3">
                        <p>{t.test_name}</p>
                        {t.specimen && <p className="text-xs text-muted-foreground">{t.specimen}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{fmtDay(t.reported_on)}</td>
                      <td className="px-4 py-3">
                        <ResultSummary report={t} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          <button type="button" onClick={() => setOpen(t)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted"><Eye className="h-3.5 w-3.5" /> View</button>
                          <DownloadPdfButton report={t} variant="icon" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-14 text-center">
                    {term ? <Inbox className="mx-auto h-8 w-8 text-muted-foreground" /> : <FlaskConical className="mx-auto h-8 w-8 text-muted-foreground" />}
                    <p className="mt-2 font-medium">{term ? "No report matches this search" : "No reports yet"}</p>
                    {!term && <Link to="/lab/new" className="mt-1 inline-block text-sm font-medium text-primary hover:underline">Enter the first report</Link>}
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {meta && meta.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
            <p className="text-muted-foreground">{meta.total} {meta.total === 1 ? "report" : "reports"}</p>
            <Pagination meta={meta} onPage={setPage} />
          </div>
        )}
      </Card>

      <Dialog open={!!open} onClose={() => setOpen(null)} variant="right" title={open?.test_name ?? ""} description={open ? `${open.report_no} · ${open.patient?.name ?? ""}` : undefined}
        footer={open ? <DownloadPdfButton report={open} className="w-full" /> : undefined}>
        {open && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-xs text-muted-foreground">Test date</dt><dd className="font-medium">{fmtDay(open.reported_on)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Entered</dt><dd className="font-medium">{fmtDate(open.created_at)}</dd></div>
              {open.specimen && <div><dt className="text-xs text-muted-foreground">Specimen</dt><dd className="font-medium">{open.specimen}</dd></div>}
              <div><dt className="text-xs text-muted-foreground">Referred by</dt><dd className="font-medium">{open.referred_by?.name ?? "Self"}</dd></div>
            </dl>
            <ResultsTable results={open.results} compact />
            {open.result_text && <div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Findings</p><p className="mt-1 whitespace-pre-line">{open.result_text}</p></div>}
            {open.notes && <div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Comments</p><p className="mt-1 whitespace-pre-line">{open.notes}</p></div>}
          </div>
        )}
      </Dialog>
    </>
  );
}

/** "2 abnormal · 5 values", "All normal · 3 values", or what the report holds instead. */
function ResultSummary({ report: t }: { report: TestReport }) {
  const n = abnormal(t);
  if (!t.results.length) return <span className="text-xs text-muted-foreground">{t.has_file ? "File attached" : "Findings"}</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold", n ? "text-rose-700" : "text-emerald-700")}>
      {n ? <><AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {n} abnormal</> : "All normal"}
      <span className="font-normal text-muted-foreground">· {t.results.length} values</span>
    </span>
  );
}
