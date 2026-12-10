import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Search, XCircle } from "lucide-react";
import { Spinner } from "@/components/app-ui";
import { useMedicines } from "@/hooks/pharmacy";
import { cn } from "@/lib/utils";
import type { Medicine, StockStatus } from "@/types/pharmacy";

const taka = new Intl.NumberFormat("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "৳1,234.50" from the API's decimal string (or a number of taka). */
export function money(value: string | number | null | undefined) {
  return `৳${taka.format(Number(value ?? 0))}`;
}

/** Whole-paisa arithmetic for totals shown before the server confirms them. */
export const toPaisa = (v: string | number) => Math.round(Number(v || 0) * 100);
export const fromPaisa = (p: number) => (p / 100).toFixed(2);

export const fieldCls = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive";

const STOCK: Record<StockStatus, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
  ok: { label: "In stock", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", icon: CheckCircle2 },
  low: { label: "Low stock", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", icon: AlertTriangle },
  out: { label: "Out of stock", cls: "bg-rose-50 text-rose-700 ring-rose-600/20", icon: XCircle },
};

/** Stock state as icon + word, never colour alone. */
export function StockBadge({ status, onHand }: { status: StockStatus; onHand?: number }) {
  const s = STOCK[status];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", s.cls)}>
      <s.icon className="h-3 w-3" aria-hidden /> {onHand !== undefined && status !== "out" ? `${onHand} left` : s.label}
    </span>
  );
}

export function OtcBadge({ otc }: { otc: boolean }) {
  return otc
    ? <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">OTC</span>
    : <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-700" title="Prescription only">Rx</span>;
}

/** Days until a date (negative when past), counted in local calendar days. */
export function daysUntil(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86_400_000);
}

/**
 * Type-ahead over the catalogue (brand, generic or barcode). Enter picks the first result,
 * so a barcode scanner, which types the code and presses Enter, adds the item in one go.
 */
export function MedicineSearch({ onPick, placeholder = "Search medicine, generic or scan barcode…", autoFocus, otcOnly, exclude = [], allowEmpty = false }: {
  onPick: (m: Medicine) => void;
  placeholder?: string;
  autoFocus?: boolean;
  otcOnly?: boolean;
  exclude?: string[];
  /** Receiving stock: products with nothing on the shelf (or no price yet) must be pickable. */
  allowEmpty?: boolean;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDeferredValue(q.trim());
  const list = useMedicines({ search: term, per_page: 8 }, term.length >= 2);
  const results = (list.data?.data ?? []).filter((m) => !exclude.includes(m.id));
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => setActive(0), [term]);

  function pick(m: Medicine) {
    onPick(m);
    setQ("");
    setOpen(false);
  }

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && results[active]) { e.preventDefault(); pick(results[active]); }
          if (e.key === "Escape") setOpen(false);
        }}
        autoFocus={autoFocus}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open && term.length >= 2}
        aria-controls={listId}
        aria-label="Search medicines"
        className={cn(fieldCls, "h-11 pl-9")}
      />
      {open && term.length >= 2 && (
        <div id={listId} role="listbox" className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-border bg-card shadow-soft">
          {list.isLoading ? <Spinner /> : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">No medicine matches “{term}”.</p>
          ) : results.map((m, i) => {
            const unpriced = Number(m.sale_price) === 0;
            const blocked = !allowEmpty && ((otcOnly && !m.is_otc) || m.on_hand === 0 || unpriced);
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={i === active}
                disabled={blocked}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(m)}
                className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm", i === active && !blocked && "bg-muted", blocked && "cursor-not-allowed opacity-50")}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium"><span className="truncate">{m.display_name}</span><OtcBadge otc={m.is_otc} /></span>
                  <span className="block truncate text-xs text-muted-foreground">{[m.generic_name, m.manufacturer].filter(Boolean).join(" · ")}{otcOnly && !m.is_otc ? " · needs a prescription" : ""}</span>
                </span>
                <span className="text-right">
                  <span className={cn("block font-semibold tabular-nums", unpriced && "text-xs font-medium text-amber-700")}>{unpriced ? "No price yet" : money(m.sale_price)}</span>
                  <StockBadge status={m.stock_status} onHand={m.on_hand} />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** −/+ stepper with a typed value, clamped to 1…max. */
export function QtyInput({ value, onChange, max, label = "Quantity" }: { value: number; onChange: (n: number) => void; max?: number; label?: string }) {
  const clamp = (n: number) => Math.max(1, Math.min(max ?? 100000, Number.isFinite(n) ? Math.round(n) : 1));
  return (
    <div className="inline-flex h-9 items-center rounded-lg border border-border bg-card">
      <button type="button" onClick={() => onChange(clamp(value - 1))} disabled={value <= 1} aria-label={`Decrease ${label}`} className="grid h-full w-8 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40">−</button>
      <input value={value} onChange={(e) => onChange(clamp(Number(e.target.value)))} inputMode="numeric" aria-label={label} className="h-full w-12 border-x border-border bg-transparent text-center text-sm font-semibold tabular-nums outline-none" />
      <button type="button" onClick={() => onChange(clamp(value + 1))} disabled={max !== undefined && value >= max} aria-label={`Increase ${label}`} className="grid h-full w-8 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40">+</button>
    </div>
  );
}

/** Print-friendly opener for a receipt PDF that needs the session cookie. */
export async function openReceipt(saleId: string) {
  const { api } = await import("@/lib/api");
  const tab = window.open("", "_blank");
  try {
    const { data } = await api.get<Blob>(`/pharmacy/sales/${saleId}/receipt`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** Downloads a report file (CSV / PDF) through the authenticated API. */
export async function downloadFile(url: string, params: object, fallbackName: string) {
  const { api } = await import("@/lib/api");
  const { data, headers } = await api.get<Blob>(url, { params, responseType: "blob" });
  const disposition = String(headers["content-disposition"] ?? "");
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const href = URL.createObjectURL(data);
  const a = Object.assign(document.createElement("a"), { href, download: decodeURIComponent(name) });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
