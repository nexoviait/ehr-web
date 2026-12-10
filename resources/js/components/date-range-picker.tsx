import { useEffect, useRef, useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { endOfMonth, format, isValid, parseISO, startOfMonth, subDays } from "date-fns";
import { CalendarDays, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type DayRange = { from: string; to: string }; // "yyyy-MM-dd" or ""

const ISO = "yyyy-MM-dd";
const toIso = (d?: Date) => (d ? format(d, ISO) : "");
const fromIso = (s: string) => {
  const d = s ? parseISO(s) : undefined;
  return d && isValid(d) ? d : undefined;
};

const presets: { label: string; range: () => [Date, Date] }[] = [
  { label: "Today", range: () => [new Date(), new Date()] },
  { label: "Yesterday", range: () => [subDays(new Date(), 1), subDays(new Date(), 1)] },
  { label: "Last 7 days", range: () => [subDays(new Date(), 6), new Date()] },
  { label: "Last 30 days", range: () => [subDays(new Date(), 29), new Date()] },
  { label: "This month", range: () => [startOfMonth(new Date()), new Date()] },
  { label: "Last month", range: () => { const d = subDays(startOfMonth(new Date()), 1); return [startOfMonth(d), endOfMonth(d)]; } },
];

/**
 * Standard date-range filter: a button showing the chosen range that opens a two-month
 * calendar with quick presets. Future dates are disabled. Values are "yyyy-MM-dd" strings.
 */
export function DateRangePicker({ value, onChange, placeholder = "Any date", className }: { value: DayRange; onChange: (v: DayRange) => void; placeholder?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const ref = useRef<HTMLDivElement>(null);
  const wide = useMediaQuery("(min-width: 768px)");

  const from = fromIso(value.from);
  const to = fromIso(value.to);
  const hasValue = !!(from || to);

  useEffect(() => {
    if (!open) return;
    setDraft(from || to ? { from, to } : undefined);
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function apply(range: DateRange | undefined) {
    onChange({ from: toIso(range?.from), to: toIso(range?.to ?? range?.from) });
    setOpen(false);
  }

  const label = hasValue
    ? from && to && toIso(from) !== toIso(to)
      ? `${format(from, "dd MMM yyyy")} – ${format(to, "dd MMM yyyy")}`
      : format((from ?? to)!, "dd MMM yyyy")
    : placeholder;

  return (
    <div ref={ref} className={cn("relative", className)}>
      <div className={cn("flex h-10 items-center rounded-lg border bg-card text-sm transition", open ? "border-primary ring-2 ring-ring/30" : "border-border")}>
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex h-full flex-1 items-center gap-2 px-3 text-left" aria-haspopup="dialog" aria-expanded={open}>
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className={cn("whitespace-nowrap", !hasValue && "text-muted-foreground")}>{label}</span>
          {!hasValue && <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground" />}
        </button>
        {hasValue && (
          <button type="button" onClick={() => onChange({ from: "", to: "" })} className="mr-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Clear dates">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open && (
        <div role="dialog" aria-label="Choose dates" className="absolute right-0 z-40 mt-2 flex w-max max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft sm:flex-row">
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-2 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => { const [a, b] = p.range(); apply({ from: a, to: b }); }}
                className="whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm hover:bg-muted"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="p-3">
            <DayPicker
              mode="range"
              numberOfMonths={wide ? 2 : 1}
              selected={draft}
              onSelect={setDraft}
              defaultMonth={draft?.from ?? subDays(new Date(), 30)}
              disabled={{ after: new Date() }}
              weekStartsOn={0}
              showOutsideDays
              className="ehr-calendar"
            />
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                {draft?.from ? `${format(draft.from, "dd MMM yyyy")}${draft.to ? ` – ${format(draft.to, "dd MMM yyyy")}` : " – pick an end date"}` : "Pick a start date"}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setOpen(false)} className="h-9 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
                <button type="button" disabled={!draft?.from} onClick={() => apply(draft)} className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">Apply</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Two months side by side on wider screens, one on phones. */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}
