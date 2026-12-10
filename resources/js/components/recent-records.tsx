import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { differenceInCalendarDays, format, isThisYear, parseISO } from "date-fns";
import { AlertTriangle, ArrowRight, ChevronRight, FileText, FlaskConical, Inbox, Pill, type LucideIcon } from "lucide-react";
import { Card } from "@/components/app-ui";
import { DownloadPdfButton } from "@/components/lab-results";
import { medicineCount, medicineSummary, PatientPrescription } from "@/components/prescription-sheet";
import { RecordDetailDialog, type RecordDetail } from "@/components/record-detail";
import { fmtClinicDay } from "@/components/validity-badge";
import { cn } from "@/lib/utils";
import type { MedicalRecord, Prescription, TestReport } from "@/types/api";

type Kind = "prescription" | "report" | "note";
type Filter = "all" | Kind;
type Tone = "green" | "blue" | "amber" | "red";

interface Item {
  key: string;
  kind: Kind;
  title: string;
  meta: string[];
  alert?: string;
  /** ISO timestamp, or YYYY-MM-DD for date-only records (test date). */
  at: string;
  status?: { label: string; tone: Tone; hint?: string };
  open: () => void;
  report?: TestReport;
}

const KIND: Record<Kind, { icon: LucideIcon; tile: string; label: string; plural: string }> = {
  prescription: { icon: Pill, tile: "bg-sky-50 text-sky-700", label: "Prescription", plural: "Prescriptions" },
  report: { icon: FlaskConical, tile: "bg-amber-50 text-amber-700", label: "Test report", plural: "Test reports" },
  note: { icon: FileText, tile: "bg-primary-soft text-primary", label: "Clinical note", plural: "Notes" },
};

const TONE: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

const LIMIT = 6;

function rxStatus(p: Prescription): Item["status"] {
  const until = `Valid until ${fmtClinicDay(p.expires_at)}`;
  if (p.renewal?.status === "pending") return { label: "Renewal requested", tone: "amber" };
  if (p.status === "dispensed") return { label: "Dispensed", tone: "blue" };
  if (p.is_expired) return { label: "Expired", tone: "red", hint: `Expired ${fmtClinicDay(p.expires_at)}` };
  return { label: "Active", tone: "green", hint: until };
}

function bucket(at: string): string {
  const days = differenceInCalendarDays(new Date(), parseISO(at));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  if (days < 31) return "This month";
  return "Earlier";
}

/**
 * The patient's latest prescriptions, test reports and notes in one feed. Every row opens the
 * full record in place; reports can be downloaded straight from the row.
 */
export function RecentRecords({ prescriptions = [], reports = [], notes = [], patientName, loading }: {
  prescriptions?: Prescription[];
  reports?: TestReport[];
  notes?: MedicalRecord[];
  patientName: string;
  loading?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [rx, setRx] = useState<Prescription | null>(null);
  const [detail, setDetail] = useState<RecordDetail | null>(null);

  const items = useMemo<Item[]>(() => [
    ...prescriptions.map((p): Item => ({
      key: `p${p.id}`, kind: "prescription",
      title: p.diagnosis || medicineSummary(p),
      meta: [p.diagnosis ? medicineSummary(p) : medicineCount(p), p.doctor?.name].filter(Boolean) as string[],
      at: p.created_at, status: rxStatus(p), open: () => setRx(p),
    })),
    ...reports.map((t): Item => {
      const abnormal = t.results.filter((r) => r.flag === "low" || r.flag === "high").length;
      return {
        key: `t${t.id}`, kind: "report", title: t.test_name,
        meta: [t.uploaded_by?.name, t.results.length ? `${t.results.length} results` : t.has_file ? "File attached" : null].filter(Boolean) as string[],
        alert: abnormal ? `${abnormal} abnormal` : undefined,
        at: t.reported_on,
        status: t.is_expired ? { label: "Expired", tone: "red", hint: `Expired ${fmtClinicDay(t.expires_at)}` } : { label: "Valid", tone: "green", hint: `Valid until ${fmtClinicDay(t.expires_at)}` },
        open: () => setDetail({ kind: "report", item: t }), report: t,
      };
    }),
    ...notes.map((r): Item => ({
      key: `r${r.id}`, kind: "note", title: r.title, meta: [r.kind, r.author?.name].filter(Boolean) as string[],
      at: r.created_at, open: () => setDetail({ kind: "note", item: r }),
    })),
  ].sort((a, b) => parseISO(b.at).getTime() - parseISO(a.at).getTime()), [prescriptions, reports, notes]);

  const counts: Record<Filter, number> = {
    all: items.length,
    prescription: prescriptions.length,
    report: reports.length,
    note: notes.length,
  };
  const matching = filter === "all" ? items : items.filter((i) => i.kind === filter);
  const shown = matching.slice(0, LIMIT);
  const groups = shown.reduce<{ label: string; items: Item[] }[]>((acc, item) => {
    const label = bucket(item.at);
    const last = acc[acc.length - 1];
    if (last?.label === label) last.items.push(item);
    else acc.push({ label, items: [item] });
    return acc;
  }, []);

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-5">
        <div>
          <h2 className="font-semibold">Recent records</h2>
          <p className="text-xs text-muted-foreground">Prescriptions, test reports and notes from your doctors</p>
        </div>
        <Link to="/patient/records" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary hover:underline">View all <ArrowRight className="h-3.5 w-3.5" /></Link>
      </div>

      <div className="flex gap-1.5 overflow-x-auto px-5 pb-3" role="tablist" aria-label="Record type">
        {(["all", "prescription", "report", "note"] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
              filter === f ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
            )}
          >
            {f === "all" ? "All" : KIND[f].plural}
            <span className={cn("tabular-nums", filter === f ? "opacity-70" : "opacity-60")}>{counts[f]}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <ul className="divide-y divide-border border-t border-border" aria-busy="true" aria-label="Loading records">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="flex items-center gap-4 px-5 py-3.5">
              <span className="h-10 w-10 animate-pulse rounded-xl bg-muted" />
              <span className="flex-1 space-y-2"><span className="block h-3.5 w-1/2 animate-pulse rounded bg-muted" /><span className="block h-3 w-1/3 animate-pulse rounded bg-muted" /></span>
              <span className="h-5 w-16 animate-pulse rounded-full bg-muted" />
            </li>
          ))}
        </ul>
      ) : shown.length === 0 ? (
        <div className="border-t border-border px-5 py-12 text-center">
          <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 font-medium">{filter === "all" ? "No records yet" : `No ${KIND[filter].plural.toLowerCase()} yet`}</p>
          <p className="mt-1 text-sm text-muted-foreground">They appear here as soon as your doctor or the lab adds them.</p>
        </div>
      ) : (
        <div className="border-t border-border">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h3 className="bg-muted/40 px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</h3>
              <ul className="divide-y divide-border">
                {g.items.map((item) => <Row key={item.key} item={item} />)}
              </ul>
            </section>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm">
            <span className="text-muted-foreground">Showing {shown.length} of {matching.length}</span>
            {matching.length > shown.length && (
              <Link to="/patient/records" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">See all {matching.length} <ArrowRight className="h-3.5 w-3.5" /></Link>
            )}
          </div>
        </div>
      )}

      <PatientPrescription prescription={rx} patientName={patientName} onClose={() => setRx(null)} />
      <RecordDetailDialog detail={detail} onClose={() => setDetail(null)} />
    </Card>
  );
}

function Row({ item }: { item: Item }) {
  const k = KIND[item.kind];
  const date = parseISO(item.at);
  const dateOnly = item.at.length === 10;

  return (
    <li className="group flex items-center gap-2 pr-3 transition hover:bg-muted/40">
      <button type="button" onClick={item.open} className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50" aria-label={`Open ${k.label.toLowerCase()}: ${item.title}`}>
        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", k.tile)}><k.icon className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium group-hover:text-primary">{item.title}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="hidden shrink-0 font-medium sm:inline">{k.label}</span>
            {item.meta.filter((m) => m !== k.label).map((m, i) => (
              <span key={m} className={cn("min-w-0 items-center gap-1.5", i === 0 ? "flex" : "hidden sm:flex")}><span aria-hidden className={cn(i === 0 && "hidden sm:inline")}>·</span><span className="truncate">{m}</span></span>
            ))}
            {item.alert && (
              <span className="flex shrink-0 items-center gap-1.5"><span aria-hidden>·</span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-rose-700"><AlertTriangle className="h-3 w-3" aria-hidden />{item.alert}</span>
              </span>
            )}
          </span>
        </span>
        {item.status && (
          <span className="hidden shrink-0 flex-col items-end gap-0.5 sm:flex">
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", TONE[item.status.tone])}>{item.status.label}</span>
            {item.status.hint && <span className="text-[11px] text-muted-foreground">{item.status.hint}</span>}
          </span>
        )}
        <span className="w-16 shrink-0 text-right">
          <span className="block text-xs font-medium tabular-nums">{format(date, isThisYear(date) ? "d MMM" : "d MMM yyyy")}</span>
          {!dateOnly && <span className="block text-[11px] tabular-nums text-muted-foreground">{format(date, "h:mm a")}</span>}
        </span>
      </button>
      {/* Same 32px slot either way, so dates line up down the list. */}
      {item.report ? <DownloadPdfButton report={item.report} variant="icon" /> : <span className="grid h-8 w-8 shrink-0 place-items-center text-muted-foreground" aria-hidden><ChevronRight className="h-4 w-4" /></span>}
    </li>
  );
}
