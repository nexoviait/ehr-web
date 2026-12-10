import type { ReactNode } from "react";
import { AlertTriangle, type LucideIcon } from "lucide-react";
import { Card } from "@/components/app-ui";
import { clinicTimeZone } from "@/components/validity-badge";
import { cn } from "@/lib/utils";

/**
 * Building blocks shared by every portal's dashboard (patient, doctor, pharmacy, lab, admin), so
 * they read as one system: the same KPI tiles, card headers, list rows, attention banner and chips.
 */

export type Tone = "neutral" | "warn" | "bad" | "good";

const TILE_TONES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  warn: "bg-amber-50 text-amber-700",
  bad: "bg-rose-50 text-rose-700",
  good: "bg-emerald-50 text-emerald-700",
};

/** A headline number with its label, an icon whose colour carries the state, and one line of context. */
export function KpiTile({ label, value, hint, icon: Icon, tone = "neutral", loading, children }: {
  label: string; value: ReactNode; hint?: ReactNode; icon: LucideIcon; tone?: Tone; loading?: boolean; children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", TILE_TONES[tone])}><Icon className="h-4 w-4" aria-hidden /></span>
      </div>
      {loading ? <span className="my-1 h-7 w-16 animate-pulse rounded bg-muted" /> : <p className="text-xl font-bold tabular-nums sm:text-2xl">{value}</p>}
      {hint && !loading && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

/** The four (or two on phones) KPI tiles across the top of a dashboard. */
export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{children}</div>;
}

/** A thin "done out of total" bar for a KPI tile. */
export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  if (!total) return null;
  return (
    <span className="mt-1 block h-1.5 rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={label}>
      <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
    </span>
  );
}

/** Card title row: title, a one-line explanation, and an optional link or control on the right. */
export function CardHead({ title, sub, action, className }: { title: string; sub?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-2 px-5 pb-3 pt-5", className)}>
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** A card whose body is a divided list (or an empty message), edge to edge. */
export function ListCard({ title, sub, action, empty, loading, children, footer, className }: {
  title: string; sub?: ReactNode; action?: ReactNode; empty?: ReactNode; loading?: boolean; children?: ReactNode; footer?: ReactNode; className?: string;
}) {
  const hasItems = Array.isArray(children) ? children.flat().some(Boolean) : !!children;
  return (
    <Card className={cn("overflow-hidden p-0", className)}>
      <CardHead title={title} sub={sub} action={action} />
      {loading ? (
        <div className="border-t border-border px-5 py-6"><span className="block h-4 w-2/3 animate-pulse rounded bg-muted" /></div>
      ) : hasItems ? (
        <ul className="divide-y divide-border border-t border-border">{children}</ul>
      ) : (
        <div className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">{empty}</div>
      )}
      {footer && <div className="border-t border-border px-5 py-3 text-xs text-muted-foreground">{footer}</div>}
    </Card>
  );
}

/** One row of a ListCard: leading visual, title and meta, trailing actions (stacked on phones). */
export function ListRow({ lead, title, meta, trailing, stackOnMobile = false, className }: {
  lead?: ReactNode; title: ReactNode; meta?: ReactNode; trailing?: ReactNode; stackOnMobile?: boolean; className?: string;
}) {
  return (
    <li className={cn("flex gap-3 px-5 py-3", stackOnMobile ? "flex-col sm:flex-row sm:items-center" : "items-center", className)}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {lead}
        <div className="min-w-0">
          <div className="truncate font-medium">{title}</div>
          {meta && <p className="truncate text-xs text-muted-foreground">{meta}</p>}
        </div>
      </div>
      {trailing && <div className={cn("shrink-0", stackOnMobile && "grid grid-cols-2 gap-2 sm:flex")}>{trailing}</div>}
    </li>
  );
}

/** Square icon badge used as a ListRow lead. */
export function IconBadge({ icon: Icon, tone = "neutral" }: { icon: LucideIcon; tone?: Tone }) {
  return <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", TILE_TONES[tone])}><Icon className="h-4 w-4" aria-hidden /></span>;
}

/** Calendar-leaf date badge: weekday (or month) over the day number. */
export function DateBadge({ top, day }: { top: string; day: string | number }) {
  return (
    <div className="w-12 shrink-0 rounded-lg bg-muted py-1 text-center leading-tight">
      <p className="text-[10px] font-semibold uppercase text-muted-foreground">{top}</p>
      <p className="text-sm font-bold tabular-nums">{day}</p>
    </div>
  );
}

const CHIP_TONES: Record<Tone | "info", string> = {
  neutral: "bg-muted text-muted-foreground ring-border",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/20",
  bad: "bg-rose-50 text-rose-700 ring-rose-600/20",
  good: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  info: "bg-sky-50 text-sky-700 ring-sky-600/20",
};

/** Small status label; colour always comes with words. */
export function Chip({ tone, children }: { tone: Tone | "info"; children: ReactNode }) {
  return <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", CHIP_TONES[tone])}>{children}</span>;
}

/** Amber banner listing what was left undone; render nothing when there is nothing to say. */
export function AttentionCard({ title = "Needs your attention", summary, children }: { title?: string; summary: ReactNode; children?: ReactNode }) {
  return (
    <Card className="mt-6 overflow-hidden border-amber-300 p-0">
      <div className="flex items-start gap-3 bg-amber-50 px-5 py-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-semibold text-amber-950">{title}</h2>
          <div className="text-sm text-amber-900">{summary}</div>
        </div>
      </div>
      {children && <ul className="divide-y divide-border">{children}</ul>}
    </Card>
  );
}

/** Two-column dashboard body: main work on the left (2/3), context on the right (1/3). */
export function DashboardGrid({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="min-w-0 space-y-6 xl:col-span-2">{main}</div>
      <div className="min-w-0 space-y-6">{side}</div>
    </div>
  );
}

/** Page buttons in the header: the primary action first, then secondary ones. */
export const headerBtn = {
  primary: "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep",
  secondary: "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-muted",
};

/** Row buttons inside cards. */
export const rowBtn = {
  primary: "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60",
  good: "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60",
  ghost: "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium hover:bg-muted disabled:opacity-60",
  link: "inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-soft",
};

// ------------------------------------------------------------------ clinic-time helpers

/** The clinic calendar day (YYYY-MM-DD) an instant falls on. */
export const clinicDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: clinicTimeZone }).format(new Date(iso));
export const clinicTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeZone: clinicTimeZone, hour: "numeric", minute: "2-digit" });
export const clinicDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { timeZone: clinicTimeZone, weekday: "short", day: "numeric", month: "short" });
export const clinicWeekday = (iso: string) => new Date(iso).toLocaleDateString(undefined, { timeZone: clinicTimeZone, weekday: "short" });
export const clinicDayNumber = (iso: string) => new Date(iso).toLocaleDateString(undefined, { timeZone: clinicTimeZone, day: "numeric" });

/** "Good morning" / "Good afternoon" / "Good evening" by the clinic's clock. */
export function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: clinicTimeZone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Sunday, 29 November" for a clinic day (YYYY-MM-DD), or today. */
export function longDay(day?: string) {
  const d = day ? new Date(`${day}T12:00:00Z`) : new Date();
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: day ? "UTC" : clinicTimeZone });
}

/** "in 25 min", "in 2 h", "now", "40 min ago". */
export function relative(iso: string) {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (Math.abs(mins) < 5) return "now";
  const span = Math.abs(mins) < 60 ? `${Math.abs(mins)} min` : `${Math.round(Math.abs(mins) / 60)} h`;
  return mins > 0 ? `in ${span}` : `${span} ago`;
}

/** "3 visits" / "1 visit". */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
