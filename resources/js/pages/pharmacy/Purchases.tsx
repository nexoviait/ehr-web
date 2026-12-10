import { useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { addDays, format } from "date-fns";
import { Building2, Inbox, Loader2, Pencil, Phone, Plus, Trash2, Truck } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { FormAlert } from "@/components/auth-layout";
import { DatePicker } from "@/components/date-picker";
import { Dialog } from "@/components/dialog";
import { Pagination } from "@/components/pagination";
import { fieldCls, fromPaisa, MedicineSearch, money, toPaisa } from "@/components/pharmacy/kit";
import { usePurchase, usePurchases, useReceivePurchase, useSaveSupplier, useSuppliers } from "@/hooks/pharmacy";
import { clinicToday } from "@/lib/clinic-time";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { fmtDate, fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Medicine, Supplier } from "@/types/pharmacy";

type Tab = "purchases" | "suppliers";

/** Stock in: deliveries from suppliers (each line becomes a batch), and the supplier list. */
export default function PharmacyPurchases() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("purchases");
  const [page, setPage] = useState(1);
  const purchases = usePurchases({ page });
  const [viewing, setViewing] = useState<string | null>(null);
  const receiving = params.get("new") === "1";
  const rows = purchases.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Purchases & suppliers"
        subtitle="Record deliveries as they arrive. Each line becomes a batch with its own expiry, cost and MRP."
        action={<button onClick={() => setParams({ new: "1" })} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep"><Truck className="h-4 w-4" /> Receive stock</button>}
      />

      <Card className="overflow-hidden p-0">
        <div className="flex gap-1 border-b border-border px-4" role="tablist">
          {(["purchases", "suppliers"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("-mb-px border-b-2 px-3 py-3 text-sm font-medium capitalize", tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{t}</button>
          ))}
        </div>

        {tab === "suppliers" ? <SuppliersPanel /> : purchases.isLoading ? <Spinner /> : (
          <>
            <table className="w-full text-left text-sm md:min-w-[720px]">
              <thead className="hidden border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:table-header-group">
                <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Invoice</th><th className="px-4 py-3 text-right">Lines</th><th className="px-4 py-3 text-right">Total cost</th><th className="px-4 py-3">Received by</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((p) => (
                  <tr key={p.id} onClick={() => setViewing(p.id)} className="cursor-pointer hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <span className="font-medium">{fmtDay(p.purchased_on)}</span>
                      <span className="block text-xs text-muted-foreground md:hidden">{p.supplier?.name ?? "No supplier"} · {p.items_count} lines · {money(p.total_cost)}</span>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">{p.supplier?.name ?? <span className="text-muted-foreground">—</span>}</td>
                    <td className="hidden px-4 py-3 font-mono text-xs md:table-cell">{p.invoice_no ?? "—"}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{p.items_count}</td>
                    <td className="hidden px-4 py-3 text-right font-semibold tabular-nums md:table-cell">{money(p.total_cost)}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{p.created_by?.name ?? "—"}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-14 text-center"><Inbox className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-2 font-medium">No purchases yet</p>
                    <button onClick={() => setParams({ new: "1" })} className="mt-1 text-sm font-medium text-primary hover:underline">Receive the first delivery</button></td></tr>
                )}
              </tbody>
            </table>
            {purchases.data && purchases.data.meta.last_page > 1 && <div className="border-t border-border px-4 py-3"><Pagination meta={purchases.data.meta} onPage={setPage} /></div>}
          </>
        )}
      </Card>

      {receiving && <ReceiveDialog onClose={() => setParams({})} />}
      <PurchaseDrawer id={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

type Line = { medicine: Medicine; batch_no: string; expires_on: string; quantity: string; unit_cost: string; sale_price: string };

function ReceiveDialog({ onClose }: { onClose: () => void }) {
  const today = clinicToday();
  const tomorrow = format(addDays(new Date(`${today}T00:00:00`), 1), "yyyy-MM-dd");
  const receive = useReceivePurchase();
  const suppliers = useSuppliers();
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const total = lines.reduce((s, l) => s + toPaisa(l.unit_cost) * (Number(l.quantity) || 0), 0);
  const setLine = (i: number, patch: Partial<Line>) => {
    setLines((all) => all.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`items.${i}.`))));
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const found: FieldErrors = {};
    if (!lines.length) found.items = "Add at least one medicine to the delivery.";
    lines.forEach((l, i) => {
      if (!l.batch_no.trim()) found[`items.${i}.batch_no`] = "Batch no.";
      if (!l.expires_on) found[`items.${i}.expires_on`] = "Expiry";
      if (!(Number(l.quantity) > 0)) found[`items.${i}.quantity`] = "Qty";
      if (l.unit_cost === "") found[`items.${i}.unit_cost`] = "Cost";
      if (Number(l.medicine.sale_price) === 0 && !(Number(l.sale_price) > 0)) found[`items.${i}.sale_price`] = "MRP needed";
    });
    setErrors(found);
    if (Object.keys(found).length) { setAlert("Please fill in the highlighted fields."); return; }
    setAlert(null);
    receive.mutate({
      supplier_id: supplierId, invoice_no: invoiceNo.trim(), purchased_on: date, notes: notes.trim(),
      items: lines.map((l) => ({ medicine_id: l.medicine.id, batch_no: l.batch_no.trim(), expires_on: l.expires_on, quantity: Number(l.quantity), unit_cost: l.unit_cost, sale_price: l.sale_price })),
    }, {
      onSuccess: onClose,
      onError: (err) => { const f = parseFormError(err); setErrors(f.fields); setAlert(f.message ?? "Please fix the highlighted fields."); },
    });
  }

  return (
    <Dialog open onClose={onClose} title="Receive stock" description="Enter the delivery as it appears on the supplier's invoice." className="max-w-5xl"
      footer={<div className="flex w-full items-center justify-between gap-3">
        <p className="text-sm">Total cost <span className="font-bold tabular-nums">{money(fromPaisa(total))}</span></p>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <button type="submit" form="receive-form" disabled={receive.isPending} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">{receive.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Add to stock</button>
        </div>
      </div>}>
      <form id="receive-form" onSubmit={submit} noValidate className="space-y-5">
        <FormAlert message={alert} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <L label="Supplier"><select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={fieldCls}><option value="">— None —</option>{(suppliers.data ?? []).filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></L>
          <L label="Supplier invoice no."><input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} maxLength={60} placeholder="Optional" className={fieldCls} /></L>
          <L label="Received on" error={errors.purchased_on}><DatePicker value={date} onChange={setDate} max={today} aria-label="Received on" /></L>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Medicines</p>
          <MedicineSearch allowEmpty onPick={(m) => setLines((all) => [...all, { medicine: m, batch_no: "", expires_on: "", quantity: "", unit_cost: "", sale_price: Number(m.sale_price) > 0 ? m.sale_price : "" }])} placeholder="Search any of 21,000+ medicines by brand, generic or barcode…" />
          {errors.items && <p className="mt-1 text-sm text-destructive">{errors.items}</p>}
          {lines.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr><th className="px-3 py-2">Medicine</th><th className="w-28 px-2 py-2">Batch no.</th><th className="w-40 px-2 py-2">Expiry</th><th className="w-20 px-2 py-2">Qty</th><th className="w-24 px-2 py-2">Unit cost ৳</th><th className="w-24 px-2 py-2">MRP ৳</th><th className="w-24 px-2 py-2 text-right">Line</th><th className="w-10" /></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines.map((l, i) => {
                    const err = (k: string) => errors[`items.${i}.${k}`];
                    const margin = Number(l.sale_price) > 0 && Number(l.unit_cost) > 0 ? ((Number(l.sale_price) - Number(l.unit_cost)) / Number(l.sale_price)) * 100 : null;
                    return (
                      <tr key={i} className="align-top">
                        <td className="px-3 py-2"><p className="font-medium">{l.medicine.display_name}</p><p className="text-xs text-muted-foreground">{l.medicine.on_hand} in stock{margin !== null ? ` · margin ${margin.toFixed(0)}%` : ""}</p></td>
                        <td className="px-2 py-2"><input value={l.batch_no} onChange={(e) => setLine(i, { batch_no: e.target.value })} maxLength={60} aria-label="Batch number" aria-invalid={!!err("batch_no")} className={fieldCls} /></td>
                        <td className="px-2 py-2"><DatePicker value={l.expires_on} onChange={(v) => setLine(i, { expires_on: v })} min={tomorrow} placeholder="Expiry" aria-label="Expiry date" />{err("expires_on") && <span className="text-xs text-destructive">{err("expires_on")}</span>}</td>
                        <td className="px-2 py-2"><input value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value.replace(/\D/g, "") })} inputMode="numeric" aria-label="Quantity" aria-invalid={!!err("quantity")} className={fieldCls} /></td>
                        <td className="px-2 py-2"><input value={l.unit_cost} onChange={(e) => setLine(i, { unit_cost: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" aria-label="Unit cost" aria-invalid={!!err("unit_cost")} className={fieldCls} /></td>
                        <td className="px-2 py-2"><input value={l.sale_price} onChange={(e) => setLine(i, { sale_price: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" aria-label="MRP" placeholder={Number(l.medicine.sale_price) === 0 ? "Required" : l.medicine.sale_price} aria-invalid={!!err("sale_price")} className={fieldCls} />{err("sale_price") && <span className="text-xs text-destructive">{err("sale_price")}</span>}</td>
                        <td className="px-2 py-2 pt-4 text-right font-semibold tabular-nums">{money(fromPaisa(toPaisa(l.unit_cost) * (Number(l.quantity) || 0)))}</td>
                        <td className="py-2 pr-2"><button type="button" onClick={() => setLines((all) => all.filter((_, j) => j !== i))} aria-label={`Remove ${l.medicine.display_name}`} className="grid h-10 w-8 place-items-center text-muted-foreground hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <L label="Notes (optional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} className={fieldCls} /></L>
      </form>
    </Dialog>
  );
}

function L({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span>{children}{error && <span className="mt-1 block text-xs text-destructive">{error}</span>}</label>;
}

function PurchaseDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const p = usePurchase(id).data;
  return (
    <Dialog open={!!id} onClose={onClose} variant="right" title={p ? `Delivery of ${fmtDay(p.purchased_on)}` : "Purchase"} description={p ? [p.supplier?.name, p.invoice_no].filter(Boolean).join(" · ") : undefined}>
      {!p ? <Spinner /> : (
        <div className="space-y-4">
          <p className="text-sm">Total cost <span className="font-bold tabular-nums">{money(p.total_cost)}</span> · received by {p.created_by?.name ?? "—"} · {fmtDate(p.created_at)}</p>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {(p.items ?? []).map((b) => (
              <li key={b.id} className="px-3 py-2.5 text-sm">
                <p className="font-medium">{b.medicine?.display_name}</p>
                <p className="text-xs text-muted-foreground">Batch {b.batch_no} · exp {b.expires_on ? fmtDay(b.expires_on) : "—"} · {b.quantity_received} received ({b.quantity_on_hand} left) · cost {money(b.unit_cost)} · MRP {money(b.sale_price)}</p>
              </li>
            ))}
          </ul>
          {p.notes && <p className="rounded-lg bg-muted p-3 text-sm">{p.notes}</p>}
        </div>
      )}
    </Dialog>
  );
}

function SuppliersPanel() {
  const suppliers = useSuppliers();
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const list = suppliers.data ?? [];
  return (
    <div className="p-4">
      <div className="mb-3 flex justify-end"><button onClick={() => setEditing("new")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-muted"><Plus className="h-4 w-4" /> Add supplier</button></div>
      {suppliers.isLoading ? <Spinner /> : list.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No suppliers yet.</p> : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => (
            <li key={s.id} className={cn("rounded-xl border border-border p-4", !s.is_active && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <p className="flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4 text-muted-foreground" />{s.name}</p>
                <button onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`} className="grid h-7 w-7 place-items-center rounded-md hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{s.contact_person ?? "—"}</p>
              {s.phone && <p className="mt-1 flex items-center gap-1.5 text-sm"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{s.phone}</p>}
              <p className="mt-2 text-xs text-muted-foreground">{s.purchases_count ?? 0} deliveries{s.is_active ? "" : " · inactive"}</p>
            </li>
          ))}
        </ul>
      )}
      {editing && <SupplierDialog supplier={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SupplierDialog({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const save = useSaveSupplier();
  const [v, setV] = useState({ name: supplier?.name ?? "", contact_person: supplier?.contact_person ?? "", phone: supplier?.phone ?? "", email: supplier?.email ?? "", address: supplier?.address ?? "", is_active: supplier?.is_active ?? true });
  const [errors, setErrors] = useState<FieldErrors>({});
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) { setErrors({ name: "Enter the supplier's name." }); return; }
    save.mutate({ id: supplier?.id, data: { ...v, name: v.name.trim(), email: v.email.trim() || null } }, { onSuccess: onClose, onError: (err) => setErrors(parseFormError(err).fields) });
  }
  const input = (k: keyof typeof v, label: string, extra: object = {}) => (
    <L label={label} error={errors[k]}><input value={v[k] as string} onChange={(e) => setV({ ...v, [k]: e.target.value })} aria-invalid={!!errors[k]} className={fieldCls} {...extra} /></L>
  );
  return (
    <Dialog open onClose={onClose} title={supplier ? "Edit supplier" : "Add supplier"}
      footer={<><button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button><button type="submit" form="supplier-form" disabled={save.isPending} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">Save</button></>}>
      <form id="supplier-form" onSubmit={submit} noValidate className="space-y-4">
        {input("name", "Name", { autoFocus: true, maxLength: 200 })}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{input("contact_person", "Contact person", { maxLength: 150 })}{input("phone", "Phone", { maxLength: 40, inputMode: "tel" })}</div>
        {input("email", "Email", { type: "email", maxLength: 150 })}
        {input("address", "Address", { maxLength: 500 })}
        {supplier && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} className="h-4 w-4 accent-[var(--primary)]" /> Active</label>}
      </form>
    </Dialog>
  );
}
