import { useState } from "react";
import { format, isToday, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

/** Validated single-series hue (dataviz palette slot 1), not the brand red, which reads as "bad". */
const SERIES = "#2a78d6";

type Point = { date: string; value: number; label: string; sub?: string };

/**
 * Columns per day for one measure (e.g. sales). One series, so no legend: the card title names it.
 * Hover or keyboard focus shows the exact value; a visually hidden table carries the same numbers
 * for screen readers.
 */
export function DailyColumnChart({ data, title, height = 180, valueFormat, integers = false }: {
  data: Point[];
  title: string;
  height?: number;
  valueFormat: (n: number) => string;
  /** Counts (visits, reports): keep every tick a whole number. */
  integers?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 0);
  const top = integers ? wholeCeil(max) : niceCeil(max);
  const ticks = [0, top / 2, top];
  // Thin the date labels so they never collide (≈ one per 48px).
  const every = Math.max(1, Math.ceil(data.length / 12));

  return (
    <figure className="relative">
      <figcaption className="sr-only">{title}</figcaption>
      <div className="flex gap-2">
        {/* y-axis labels: recessive, three ticks */}
        <div className="flex w-14 shrink-0 flex-col justify-between text-right text-[10px] tabular-nums text-muted-foreground" style={{ height }} aria-hidden>
          {[...ticks].reverse().map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{valueFormat(t)}</span>)}
        </div>
        <div className="relative min-w-0 flex-1">
          {/* gridlines */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height }} aria-hidden>
            {ticks.map((t) => <span key={t} className="border-t border-dashed border-border" />)}
          </div>
          <div className="relative flex items-end" style={{ height }} role="list" aria-label={title}>
            {data.map((d, i) => {
              const h = top > 0 ? (d.value / top) * height : 0;
              return (
                <div
                  key={d.date}
                  role="listitem"
                  tabIndex={0}
                  aria-label={`${format(parseISO(d.date), "EEEE d MMMM")}: ${d.label}${d.sub ? `, ${d.sub}` : ""}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="group relative flex h-full flex-1 cursor-default items-end justify-center px-px outline-none"
                >
                  {/* the hit target is the whole slot; the mark is capped at 24px */}
                  <span
                    className={cn("block w-full max-w-6 rounded-t-[4px] transition-opacity", hover !== null && hover !== i && "opacity-40", d.value === 0 && "opacity-0")}
                    style={{ height: Math.max(h, d.value > 0 ? 2 : 0), backgroundColor: SERIES }}
                  />
                  {hover === i && (
                    <span className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs shadow-soft" style={{ bottom: Math.min(h + 6, height) }}>
                      <span className="block font-semibold tabular-nums">{d.label}</span>
                      <span className="block text-muted-foreground">{format(parseISO(d.date), "EEE, d MMM")}{d.sub ? ` · ${d.sub}` : ""}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex" aria-hidden>
            {data.map((d, i) => (
              <span key={d.date} className={cn("flex-1 text-center text-[10px] tabular-nums", isToday(parseISO(d.date)) ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {i % every === 0 || i === data.length - 1 ? (data.length <= 8 ? format(parseISO(d.date), "EEE") : format(parseISO(d.date), "d MMM")) : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Date</th><th>Value</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.label}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** An even whole-number axis maximum, so the middle tick is whole too (0 · 3 · 6, not 0 · 2.5 · 5). */
function wholeCeil(n: number) {
  const t = Math.max(2, Math.ceil(niceCeil(n)));
  return t % 2 ? t + 1 : t;
}

/** A round axis maximum: 1, 2, 2.5 or 5 × a power of ten, at or above the data. */
function niceCeil(n: number) {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= n) ?? 10) * p;
}
