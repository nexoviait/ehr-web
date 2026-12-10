import { useDeferredValue, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Inbox, Loader2, Pencil, Plus, Search, SlidersHorizontal, Truck } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { FormAlert } from "@/components/auth-layout";
import { Dialog } from "@/components/dialog";
import { DrugPicker, type DrugProduct } from "@/components/drug-search";
import { Pagination } from "@/components/pagination";
import { daysUntil, fieldCls, money, OtcBadge, StockBadge } from "@/components/pharmacy/kit";
import { useAdjustStock, useMedicine, useMedicines, useSaveMedicine, useStockMovements, type MedicineFilters } from "@/hooks/pharmacy";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { fmtDate, fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADJUST_REASONS, MEDICINE_FORMS, type AdjustReason, type Medicine, type MedicineInput, type StockBatch } from "@/types/pharmacy";

type StockTab = NonNullable<MedicineFilters["stock"]>;
const TABS: { key: StockTab; label: string }[] = [
  { key: "", label: "All" }, { key: "in", label: "In stock" }, { key: "low", label: "Low stock" }, { key: "out", label: "Out of stock" }, { key: "expiring", label: "Expiring ≤ 90 days" },
];

/** The catalogue with live stock: find a medicine, see its batches and history, correct stock. */
export default function PharmacyMedicines() {
  const [params, setParams] = useSearchParams();
  const stock = (params.get("stock") ?? "") as StockTab;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const list = useMedicines({ search: term, stock, page, per_page: 20, include_inactive: true });
  const [editing, setEditing] = useState<Medicine | "new" | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const rows = list.data?.data ?? [];

  useEffect(() => setPage(1), [term, stock]);

  return (
    <>
      <PageHeader
        title="Medicines & stock"
        subtitle="The catalogue with live stock. Stock is held in batches and sold earliest expiry first."
        action={
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link to="/pharmacy/purchases?new=1" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-muted"><Truck className="h-4 w-4" /> Receive stock</Link>
            <button onClick={() => setEditing("new")} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep"><Plus className="h-4 w-4" /> Add medicine</button>
          </div>
        }
      />

      <Card className="overflow-hidden p-0">
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4" role="tablist" aria-label="Stock filter">
          {TABS.map((t) => (
            <button key={t.key || "all"} role="tab" aria-selected={stock === t.key} onClick={() => setParams(t.key ? { stock: t.key } : {})}
              className={cn("-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium", stock === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="border-b border-border p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search brand, generic, manufacturer or barcode…" aria-label="Search medicines" className={cn(fieldCls, "pl-9")} />
          </div>
        </div>

        {list.isLoading ? <Spinner /> : (
          <table className="w-full text-left text-sm md:min-w-[760px]">
            <thead className="hidden border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:table-header-group">
              <tr><th className="px-4 py-3">Medicine</th><th className="px-4 py-3 text-right">MRP</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Nearest expiry</th><th className="px-4 py-3 text-right">Reorder at</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((m) => {
                const days = m.nearest_expiry ? daysUntil(m.nearest_expiry) : null;
                const expiry = m.nearest_expiry ? <span className={cn(days !== null && days <= 90 && "font-medium", days !== null && days <= 30 ? "text-rose-700" : days !== null && days <= 90 ? "text-amber-700" : "text-muted-foreground")}>{fmtDay(m.nearest_expiry)}{days !== null && days <= 90 ? ` · ${days}d` : ""}</span> : <span className="text-muted-foreground">—</span>;
                return (
                  <tr key={m.id} className={cn("align-top hover:bg-muted/40", !m.is_active && "opacity-60")}>
                    <td className="px-4 py-3">
                      <button onClick={() => setViewing(m.id)} className="text-left">
                        <span className="flex items-center gap-1.5 font-medium hover:text-primary">{m.display_name}<OtcBadge otc={m.is_otc} />{!m.is_active && <span className="rounded bg-muted px-1.5 text-[10px] font-semibold uppercase">Inactive</span>}</span>
                        <span className="block text-xs text-muted-foreground">{[m.generic_name, m.manufacturer].filter(Boolean).join(" · ") || "—"}</span>
                      </button>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs md:hidden">
                        <StockBadge status={m.stock_status} onHand={m.on_hand} /><span className="font-semibold">{money(m.sale_price)}</span><span>Exp {expiry}</span>
                      </div>
                    </td>
                    <td className={cn("hidden px-4 py-3 text-right tabular-nums md:table-cell", Number(m.sale_price) === 0 && "text-amber-700")}>{Number(m.sale_price) === 0 ? "Set price" : money(m.sale_price)}</td>
                    <td className="hidden px-4 py-3 md:table-cell"><StockBadge status={m.stock_status} onHand={m.on_hand} /></td>
                    <td className="hidden whitespace-nowrap px-4 py-3 md:table-cell">{expiry}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums text-muted-foreground md:table-cell">{m.reorder_level}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button onClick={() => setViewing(m.id)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted"><SlidersHorizontal className="h-3.5 w-3.5" /> Stock</button>
                        <button onClick={() => setEditing(m)} aria-label={`Edit ${m.display_name}`} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-14 text-center">
                  <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 font-medium">{term || stock ? "Nothing matches" : "No medicines yet"}</p>
                  {!term && !stock && <button onClick={() => setEditing("new")} className="mt-1 text-sm font-medium text-primary hover:underline">Add the first medicine</button>}
                </td></tr>
              )}
            </tbody>
          </table>
        )}
        {list.data && list.data.meta.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
            <p className="text-muted-foreground">{list.data.meta.total} medicines</p>
            <Pagination meta={list.data.meta} onPage={setPage} />
          </div>
        )}
      </Card>

      {editing && <MedicineDialog medicine={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <MedicineDrawer id={viewing} onClose={() => setViewing(null)} onEdit={(m) => { setViewing(null); setEditing(m); }} />
    </>
  );
}

const blank: MedicineInput = { name: "", generic_name: "", strength: "", form: "tablet", manufacturer: "", barcode: "", sale_price: "", reorder_level: 10, is_otc: false, is_active: true };

function MedicineDialog({ medicine, onClose }: { medicine: Medicine | null; onClose: () => void }) {
  const save = useSaveMedicine();
  const [v, setV] = useState<MedicineInput>(medicine ? {
    name: medicine.name, generic_name: medicine.generic_name ?? "", strength: medicine.strength ?? "", form: medicine.form, manufacturer: medicine.manufacturer ?? "",
    barcode: medicine.barcode ?? "", sale_price: medicine.sale_price, reorder_level: medicine.reorder_level, is_otc: medicine.is_otc, is_active: medicine.is_active,
  } : blank);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const set = <K extends keyof MedicineInput>(k: K, val: MedicineInput[K]) => { setV((x) => ({ ...x, [k]: val })); setErrors((e) => ({ ...e, [k]: "" })); };

  function fromDatabase(p: DrugProduct) {
    if (p.in_catalogue) {
      setAlert(`${p.display_name} is already in your catalogue.`);
      return;
    }
    setAlert(null);
    setErrors({});
    setPicked(p.display_name);
    setV((x) => ({
      ...x,
      name: p.brand_name,
      generic_name: p.generic_name,
      strength: p.strength ?? "",
      form: (MEDICINE_FORMS as string[]).includes(p.form) ? (p.form as MedicineInput["form"]) : "other",
      manufacturer: p.manufacturer,
    }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const found: FieldErrors = {};
    if (!v.name.trim()) found.name = "Enter the brand name.";
    if (v.sale_price === "" || Number.isNaN(Number(v.sale_price)) || Number(v.sale_price) < 0) found.sale_price = "Enter the MRP per unit, e.g. 1.20.";
    setErrors(found);
    if (Object.keys(found).length) return;
    const data = { ...v, name: v.name.trim(), generic_name: v.generic_name.trim() || null, strength: v.strength.trim() || null, manufacturer: v.manufacturer.trim() || null, barcode: v.barcode.trim() || null };
    save.mutate({ id: medicine?.id, data: data as unknown as Partial<MedicineInput> }, {
      onSuccess: onClose,
      onError: (err) => { const f = parseFormError(err); setErrors(f.fields); setAlert(f.message); },
    });
  }

  return (
    <Dialog open onClose={onClose} title={medicine ? `Edit ${medicine.display_name}` : "Add medicine"} description="One entry per brand, strength and form. Stock is added by receiving a purchase." className="max-w-2xl"
      footer={<>
        <button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
        <button type="submit" form="medicine-form" disabled={save.isPending} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save</button>
      </>}>
      <form id="medicine-form" onSubmit={submit} noValidate className="space-y-4">
        <FormAlert message={alert} />
        {!medicine && (
          <div className="rounded-xl bg-muted/50 p-3">
            <p className="mb-2 text-sm font-medium">Start from the Bangladesh drug database</p>
            <DrugPicker onPick={fromDatabase} autoFocus />
            <p className="mt-1.5 text-xs text-muted-foreground">{picked ? `Filled from ${picked}. Set the MRP, reorder level and OTC below.` : "21,000+ registered products. Or type the details yourself."}</p>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <F label="Brand name" error={errors.name}><input value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={200} placeholder="e.g. Napa" aria-invalid={!!errors.name} className={fieldCls} autoFocus={!!medicine} /></F>
          <F label="Generic name" error={errors.generic_name}><input value={v.generic_name} onChange={(e) => set("generic_name", e.target.value)} maxLength={200} placeholder="e.g. Paracetamol" className={fieldCls} /></F>
          <F label="Strength" error={errors.strength}><input value={v.strength} onChange={(e) => set("strength", e.target.value)} maxLength={60} placeholder="e.g. 500mg" className={fieldCls} /></F>
          <F label="Form" error={errors.form}>
            <select value={v.form} onChange={(e) => set("form", e.target.value as MedicineInput["form"])} className={fieldCls}>{MEDICINE_FORMS.map((f) => <option key={f} value={f}>{f[0].toUpperCase() + f.slice(1)}</option>)}</select>
          </F>
          <F label="Manufacturer" error={errors.manufacturer}><input value={v.manufacturer} onChange={(e) => set("manufacturer", e.target.value)} maxLength={150} placeholder="e.g. Beximco" className={fieldCls} /></F>
          <F label="Barcode (optional)" error={errors.barcode}><input value={v.barcode} onChange={(e) => set("barcode", e.target.value)} maxLength={64} placeholder="Scan or type" aria-invalid={!!errors.barcode} className={fieldCls} /></F>
          <F label="MRP per unit (৳)" error={errors.sale_price}><input value={v.sale_price} onChange={(e) => set("sale_price", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.sale_price} className={fieldCls} /></F>
          <F label="Reorder when stock falls to" error={errors.reorder_level}><input value={v.reorder_level} onChange={(e) => set("reorder_level", Number(e.target.value.replace(/\D/g, "")) || 0)} inputMode="numeric" className={fieldCls} /></F>
        </div>
        <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
          <input type="checkbox" checked={v.is_otc} onChange={(e) => set("is_otc", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
          <span><span className="font-medium">Over the counter (OTC)</span><span className="block text-xs text-muted-foreground">Can be sold without a prescription. Leave unticked for antibiotics and other prescription-only medicines.</span></span>
        </label>
        {medicine && (
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={v.is_active ?? true} onChange={(e) => set("is_active", e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" /> Active (shown for sale and dispensing)</label>
        )}
      </form>
    </Dialog>
  );
}

function F({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-destructive">{error}</span>}
    </label>
  );
}

function MedicineDrawer({ id, onClose, onEdit }: { id: string | null; onClose: () => void; onEdit: (m: Medicine) => void }) {
  const medicine = useMedicine(id);
  const ledger = useStockMovements({ medicine_id: id ?? undefined, per_page: 15 }, !!id);
  const [adjusting, setAdjusting] = useState<StockBatch | null>(null);
  const m = medicine.data;

  return (
    <Dialog open={!!id} onClose={onClose} variant="right" title={m?.display_name ?? "Medicine"} description={m ? [m.generic_name, m.manufacturer].filter(Boolean).join(" · ") : undefined}
      footer={m ? <button onClick={() => onEdit(m)} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted"><Pencil className="h-4 w-4" /> Edit details</button> : undefined}>
      {!m ? <Spinner /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">On hand</p><p className="text-lg font-bold tabular-nums">{m.on_hand}</p></div>
            <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">MRP</p><p className="text-lg font-bold tabular-nums">{money(m.sale_price)}</p></div>
            <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Reorder at</p><p className="text-lg font-bold tabular-nums">{m.reorder_level}</p></div>
          </div>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Batches (sold earliest expiry first)</h3>
            {(m.batches ?? []).length === 0 ? <p className="rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">No stock. <Link to="/pharmacy/purchases?new=1" className="font-medium text-primary">Receive stock</Link></p> : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {m.batches!.map((b) => {
                  const days = b.expires_on ? daysUntil(b.expires_on) : null;
                  return (
                    <li key={b.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">Batch {b.batch_no}</p>
                        <p className={cn("text-xs", b.is_expired ? "font-semibold text-rose-700" : days !== null && days <= 90 ? "text-amber-700" : "text-muted-foreground")}>
                          {b.expires_on ? (b.is_expired ? `Expired ${fmtDay(b.expires_on)}` : `Expires ${fmtDay(b.expires_on)}${days !== null && days <= 90 ? ` (${days} days)` : ""}`) : "No expiry recorded"} · cost {money(b.unit_cost)} · MRP {money(b.sale_price)}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">{b.quantity_on_hand}</span>
                      <button onClick={() => setAdjusting(b)} className="h-8 rounded-lg border border-border px-2.5 text-xs font-semibold hover:bg-muted">Adjust</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Stock history</h3>
            {ledger.isLoading ? <Spinner /> : (ledger.data?.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No movements yet.</p> : (
              <ul className="space-y-2">
                {ledger.data!.data.map((mv) => (
                  <li key={mv.id} className="flex items-start gap-3 text-sm">
                    <span className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full", mv.quantity > 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
                      {mv.quantity > 0 ? <ArrowDownRight className="h-3.5 w-3.5" aria-label="In" /> : <ArrowUpRight className="h-3.5 w-3.5" aria-label="Out" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p><span className="font-semibold tabular-nums">{mv.quantity > 0 ? `+${mv.quantity}` : mv.quantity}</span> · {MOVE_LABEL[mv.type]}{mv.reason ? ` (${ADJUST_REASONS.find((r) => r.value === mv.reason)?.label.toLowerCase()})` : ""}{mv.reference ? ` · ${mv.reference.label}` : ""}</p>
                      <p className="text-xs text-muted-foreground">{fmtDate(mv.created_at)} · {mv.user?.name ?? "System"} · balance {mv.balance_after}{mv.note ? ` · “${mv.note}”` : ""}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {adjusting && <AdjustDialog batch={adjusting} onClose={() => setAdjusting(null)} />}
    </Dialog>
  );
}

const MOVE_LABEL = { purchase: "Received", dispense: "Dispensed", sale: "Sold", adjustment: "Adjusted", return: "Returned by customer" } as const;

function AdjustDialog({ batch, onClose }: { batch: StockBatch; onClose: () => void }) {
  const adjust = useAdjustStock();
  const [direction, setDirection] = useState<"out" | "in">("out");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<AdjustReason>("damaged");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | undefined>();
  const n = Number(qty);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!Number.isInteger(n) || n <= 0) { setError("Enter how many units."); return; }
    if (direction === "out" && n > batch.quantity_on_hand) { setError(`Only ${batch.quantity_on_hand} in this batch.`); return; }
    adjust.mutate({ stock_batch_id: batch.id, quantity: direction === "out" ? -n : n, reason, note: note.trim() }, {
      onSuccess: onClose,
      onError: (err) => { const f = parseFormError(err); setError(f.fields.quantity ?? f.message ?? undefined); },
    });
  }

  return (
    <Dialog open onClose={onClose} title={`Adjust batch ${batch.batch_no}`} description={`${batch.quantity_on_hand} units on hand. Every adjustment is recorded with your name and reason.`}
      footer={<>
        <button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
        <button type="submit" form="adjust-form" disabled={adjust.isPending} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">Save adjustment</button>
      </>}>
      <form id="adjust-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Direction">
          {(["out", "in"] as const).map((d) => (
            <button key={d} type="button" onClick={() => { setDirection(d); setReason(d === "out" ? "damaged" : "count"); }} aria-pressed={direction === d}
              className={cn("h-10 rounded-lg border text-sm font-semibold", direction === d ? "border-primary bg-primary-soft text-primary" : "border-border")}>{d === "out" ? "Remove stock" : "Add stock"}</button>
          ))}
        </div>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Units</span><input value={qty} onChange={(e) => { setQty(e.target.value.replace(/\D/g, "")); setError(undefined); }} inputMode="numeric" autoFocus aria-invalid={!!error} className={fieldCls} />{error && <span className="mt-1 block text-xs text-destructive">{error}</span>}</label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Reason</span>
          <select value={reason} onChange={(e) => setReason(e.target.value as AdjustReason)} className={fieldCls}>
            {ADJUST_REASONS.filter((r) => direction === "out" || r.value === "count" || r.value === "other").map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Strip torn during delivery" className={fieldCls} /></label>
      </form>
    </Dialog>
  );
}
