import { useDeferredValue, useEffect, useId, useRef, useState, type InputHTMLAttributes } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { CheckCircle2, Database, Search } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/** One product from the Bangladesh drug database (reference list, not stock). */
export interface DrugProduct {
  id: string;
  brand_name: string;
  generic_name: string;
  strength: string | null;
  dosage_form: string;
  form: string;
  manufacturer: string;
  display_name: string;
  /** The pharmacy catalogue entry for this product, if it is already stocked. */
  in_catalogue: string | null;
}

type DrugResponse = { data: DrugProduct[]; attribution: string };

export function useDrugSearch(term: string, limit = 12) {
  const q = term.trim();
  return useQuery({
    queryKey: ["drug-products", q, limit],
    queryFn: () => api.get<DrugResponse>("/drug-products", { params: { search: q, limit } }).then((r) => r.data),
    enabled: q.length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}

/** Credit the dataset wherever its rows are shown (CC BY 4.0). */
function Attribution() {
  return (
    <p className="flex items-center gap-1.5 border-t border-border bg-muted/40 px-3 py-1.5 text-[10px] text-muted-foreground">
      <Database className="h-3 w-3 shrink-0" aria-hidden />
      Bangladesh drug database · Rahman &amp; Khan (2024), Mendeley Data, CC BY 4.0
    </p>
  );
}

function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const on = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", on);
    return () => document.removeEventListener("mousedown", on);
  }, [ref, close]);
}

function Results({ items, active, onActive, onPick, loading, term, listId }: {
  items: DrugProduct[]; active: number; onActive: (i: number) => void; onPick: (p: DrugProduct) => void; loading: boolean; term: string; listId: string;
}) {
  return (
    <div id={listId} role="listbox" className="absolute z-40 mt-1 w-full overflow-hidden rounded-xl border border-border bg-card shadow-soft">
      <div className="max-h-72 overflow-y-auto">
        {items.length === 0 ? (
          <p className="px-4 py-5 text-center text-sm text-muted-foreground">{loading ? "Searching…" : `No registered medicine matches “${term}”. You can still type it in.`}</p>
        ) : items.map((p, i) => (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={i === active}
            onMouseEnter={() => onActive(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(p)}
            className={cn("flex w-full items-start gap-3 px-3 py-2 text-left text-sm", i === active && "bg-muted")}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{p.display_name}</span>
              <span className="block truncate text-xs text-muted-foreground">{p.generic_name} · {p.manufacturer}</span>
            </span>
            {p.in_catalogue && <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" aria-hidden /> Stocked</span>}
          </button>
        ))}
      </div>
      <Attribution />
    </div>
  );
}

/** Search box over the drug database; picking a product hands it to the caller. */
export function DrugPicker({ onPick, placeholder = "Search the Bangladesh drug database by brand or generic…", autoFocus }: {
  onPick: (p: DrugProduct) => void; placeholder?: string; autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDeferredValue(q);
  const found = useDrugSearch(term);
  const items = found.data?.data ?? [];
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  useOutside(box, () => setOpen(false));
  useEffect(() => setActive(0), [term]);

  const pick = (p: DrugProduct) => { onPick(p); setQ(""); setOpen(false); };

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && items[active]) { e.preventDefault(); pick(items[active]); }
          if (e.key === "Escape") setOpen(false);
        }}
        autoFocus={autoFocus}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open && term.trim().length >= 2}
        aria-controls={listId}
        aria-label="Search the drug database"
        className="h-11 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
      />
      {open && term.trim().length >= 2 && <Results items={items} active={active} onActive={setActive} onPick={pick} loading={found.isFetching} term={term.trim()} listId={listId} />}
    </div>
  );
}

/**
 * A free-text medicine field with suggestions from the drug database. The doctor can type
 * anything; choosing a suggestion fills "Brand strength" (e.g. "Napa 500 mg"), which the
 * pharmacy's matcher reads back to find the product.
 */
export function MedicationInput({ value, onChange, onPicked, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string; onChange: (v: string) => void; onPicked?: (p: DrugProduct) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDeferredValue(value);
  const found = useDrugSearch(term, 8);
  const items = found.data?.data ?? [];
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  useOutside(box, () => setOpen(false));
  useEffect(() => setActive(0), [term]);

  const pick = (p: DrugProduct) => {
    onChange([p.brand_name, p.strength].filter(Boolean).join(" "));
    onPicked?.(p);
    setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      <input
        {...rest}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !items.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); pick(items[active]); }
          if (e.key === "Escape") setOpen(false);
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && term.trim().length >= 2 && items.length > 0}
        aria-controls={listId}
        autoComplete="off"
      />
      {open && term.trim().length >= 2 && items.length > 0 && <Results items={items} active={active} onActive={setActive} onPick={pick} loading={found.isFetching} term={term.trim()} listId={listId} />}
    </div>
  );
}
