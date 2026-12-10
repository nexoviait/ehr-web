import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Meta = { current_page: number; last_page: number; total: number; per_page?: number };

/** Page numbers with gaps, e.g. 1 … 4 5 6 … 12 (always first, last, and one on each side). */
export function pageItems(current: number, last: number): (number | "gap")[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const pages = new Set([1, last, current - 1, current, current + 1].filter((p) => p >= 1 && p <= last));
  if (current <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (current >= last - 2) [last - 3, last - 2, last - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].sort((a, b) => a - b);
  // A gap that would hide a single page shows that page instead (1 2 3 4 5, not 1 … 3 4 5).
  return sorted.flatMap((p, i) => {
    const prev = sorted[i - 1];
    if (i === 0 || p - prev === 1) return [p];
    return p - prev === 2 ? [prev + 1, p] : (["gap", p] as const);
  });
}

/** Standard numbered pagination: ‹ 1 … 4 [5] 6 … 12 ›. Renders nothing for a single page. */
export function Pagination({ meta, onPage, className }: { meta?: Meta; onPage: (page: number) => void; className?: string }) {
  if (!meta || meta.last_page <= 1) return null;
  const { current_page: current, last_page: last } = meta;
  const btn = "grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm font-medium transition";

  return (
    <nav aria-label="Pagination" className={cn("flex items-center gap-1", className)}>
      <button type="button" onClick={() => onPage(current - 1)} disabled={current <= 1} className={cn(btn, "border border-border hover:bg-muted disabled:pointer-events-none disabled:opacity-40")} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pageItems(current, last).map((item, i) =>
        item === "gap" ? (
          <span key={`gap-${i}`} className="grid h-9 min-w-9 place-items-center text-sm text-muted-foreground" aria-hidden="true">…</span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPage(item)}
            aria-current={item === current ? "page" : undefined}
            aria-label={`Page ${item}`}
            className={cn(btn, item === current ? "bg-primary text-primary-foreground shadow-primary" : "border border-border hover:bg-muted")}
          >
            {item}
          </button>
        ),
      )}
      <button type="button" onClick={() => onPage(current + 1)} disabled={current >= last} className={cn(btn, "border border-border hover:bg-muted disabled:pointer-events-none disabled:opacity-40")} aria-label="Next page">
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
