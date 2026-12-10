import { useDeferredValue, useEffect, useState, type ReactNode } from "react";
import { format, startOfMonth, subDays } from "date-fns";
import { ArrowDownRight, ArrowUpRight, FileSpreadsheet, Inbox, Loader2, Printer, RotateCcw, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { FormAlert } from "@/components/auth-layout";
import { DateRangePicker, type DayRange } from "@/components/date-range-picker";
import { Dialog } from "@/components/dialog";
import { Pagination } from "@/components/pagination";
import { downloadFile, fieldCls, fromPaisa, money, openReceipt, QtyInput, toPaisa } from "@/components/pharmacy/kit";
import { useReturnSale, useSale, useSales, type SaleFilters } from "@/hooks/pharmacy";
import { apiError } from "@/lib/api";
import { parseFormError } from "@/lib/form-errors";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PAYMENT_METHODS, RETURN_REASONS, type PaymentMethod, type ReturnReason, type Sale, type SalesSummary, type SaleStatus } from "@/types/pharmacy";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const today = () => iso(new Date());
const PRESETS: { key: string; label: string; range: () => DayRange }[] = [
  { key: "today", label: "Today", range: () => ({ from: today(), to: today() }) },
  { key: "yesterday", label: "Yesterday", range: () => ({ from: iso(subDays(new Date(), 1)), to: iso(subDays(new Date(), 1)) }) },
  { key: "7d", label: "Last 7 days", range: () => ({ from: iso(subDays(new Date(), 6)), to: today() }) },
  { key: "month", label: "This month", range: () => ({ from: iso(startOfMonth(new Date())), to: today() }) },
  { key: "all", label: "All time", range: () => ({ from: "", to: "" }) },
];

/** Fixed colour per payment method (validated categorical palette): the colour follows the method, never its rank. */
const PAY_COLOR: Record<PaymentMethod, string> = { cash: "#2a78d6", bkash: "#eb6834", nagad: "#1baf7a", card: "#eda100" };
const payLabel = (m: PaymentMethod) => PAYMENT_METHODS.find((p) => p.value === m)?.label ?? m;

const STATUS: Record<SaleStatus, { label: string; cls: string } | null> = {
  completed: null,
  partially_returned: { label: "Part returned", cls: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  returned: { label: "Returned", cls: "bg-rose-50 text-rose-700 ring-rose-600/20" },
};

/**
 * Every bill from the counter with the numbers a pharmacy closes the day on: net sales,
 * profit, refunds, average bill and the cash-in-drawer split, compared with the period before.
 */
export default function PharmacySales() {
  const [preset, setPreset] = useState("today");
  const [range, setRange] = useState<DayRange>(PRESETS[0].range());
  const [search, setSearch] = useState("");
  const [type, setType] = useState<SaleFilters["type"]>("");
  const [status, setStatus] = useState<SaleFilters["status"]>("");
  const [payment, setPayment] = useState<"" | PaymentMethod>("");
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const filters: SaleFilters = { search: term, type, status, payment_method: payment, from: range.from, to: range.to || range.from };
  const sales = useSales({ ...filters, page, per_page: 20 });
  const [viewing, setViewing] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);
  const rows = sales.data?.data ?? [];
  const s = sales.data?.summary;

  useEffect(() => setPage(1), [term, type, status, payment, range.from, range.to]);

  async function exportCsv() {
    try {
      await downloadFile("/pharmacy/sales", { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), format: "csv" }, "sales.csv");
    } catch (e) {
      toast.error(apiError(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Sales"
        subtitle="Every bill from the counter, with net takings, profit, refunds and the cash-in-drawer split."
        action={<button onClick={() => void exportCsv()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-muted"><FileSpreadsheet className="h-4 w-4" /> Export CSV</button>}
      />

      {/* Period */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button key={p.key} onClick={() => { setPreset(p.key); setRange(p.range()); }} aria-pressed={preset === p.key}
            className={cn("h-9 rounded-full border px-3.5 text-xs font-semibold", preset === p.key ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground/30")}>
            {p.label}
          </button>
        ))}
        <div className="w-64"><DateRangePicker value={range} onChange={(r) => { setPreset(""); setRange(r); }} placeholder="Custom range" /></div>
      </div>

      {/* Summary */}
      {s && <Summary s={s} comparable={!!range.from} />}

      <Card className="mt-6 overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Invoice no., customer, phone or patient…" aria-label="Search sales" className={cn(fieldCls, "pl-9")} />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:flex">
            <select value={type} onChange={(e) => setType(e.target.value as SaleFilters["type"])} aria-label="Bill type" className={cn(fieldCls, "sm:w-36")}>
              <option value="">All bills</option><option value="dispense">Prescriptions</option><option value="walk_in">Walk-in</option>
            </select>
            <select value={payment} onChange={(e) => setPayment(e.target.value as "" | PaymentMethod)} aria-label="Payment method" className={cn(fieldCls, "sm:w-36")}>
              <option value="">Any payment</option>{PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value as SaleFilters["status"])} aria-label="Status" className={cn(fieldCls, "sm:w-36")}>
              <option value="">Any status</option><option value="completed">Completed</option><option value="returned">With returns</option>
            </select>
          </div>
        </div>

        {sales.isLoading ? <Spinner /> : (
          <table className="w-full text-left text-sm lg:min-w-[980px]">
            <thead className="hidden border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground lg:table-header-group">
              <tr>
                <th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Type</th><th className="px-4 py-3 text-right">Items</th>
                <th className="px-4 py-3">Payment</th><th className="px-4 py-3 text-right">Net total</th><th className="px-4 py-3 text-right">Profit</th><th className="px-4 py-3">Served by</th><th className="px-4 py-3">Time</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((sale) => {
                const who = sale.patient?.name ?? sale.customer_name ?? "Walk-in customer";
                const badge = STATUS[sale.status];
                const refunded = Number(sale.refunded) > 0;
                return (
                  <tr key={sale.id} onClick={() => setViewing(sale.id)} className="cursor-pointer align-top hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold">{sale.invoice_no}</span>
                      {badge && <span className={cn("mt-1 block w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset", badge.cls)}>{badge.label}</span>}
                      <span className="mt-0.5 block text-xs text-muted-foreground lg:hidden">{who} · {payLabel(sale.payment_method)} · {fmtDate(sale.created_at)}</span>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">{who}{sale.customer_phone && <span className="block text-xs text-muted-foreground">{sale.customer_phone}</span>}</td>
                    <td className="hidden px-4 py-3 lg:table-cell"><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", sale.type === "dispense" ? "bg-sky-50 text-sky-700" : "bg-muted text-muted-foreground")}>{sale.type === "dispense" ? "Prescription" : "Walk-in"}</span></td>
                    <td className="hidden px-4 py-3 text-right tabular-nums lg:table-cell">{sale.items_count}</td>
                    <td className="hidden px-4 py-3 lg:table-cell"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: PAY_COLOR[sale.payment_method] }} aria-hidden />{payLabel(sale.payment_method)}</span></td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-semibold tabular-nums">{money(sale.net_total)}</span>
                      {refunded && <span className="block text-xs tabular-nums text-muted-foreground line-through">{money(sale.total)}</span>}
                    </td>
                    <td className={cn("hidden px-4 py-3 text-right tabular-nums lg:table-cell", Number(sale.profit) < 0 ? "text-rose-700" : "text-muted-foreground")}>{money(sale.profit)}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground lg:table-cell">{sale.sold_by?.name ?? "—"}</td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground lg:table-cell">{fmtDate(sale.created_at)}</td>
                    <td className="hidden px-4 py-3 text-right lg:table-cell">
                      <div className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
                        <IconBtn label={`Print receipt ${sale.invoice_no}`} onClick={() => openReceipt(sale.id).catch((err) => toast.error(apiError(err)))}><Printer className="h-4 w-4" /></IconBtn>
                        <IconBtn label={`Return items from ${sale.invoice_no}`} disabled={sale.status === "returned"} onClick={() => setReturning(sale.id)}><Undo2 className="h-4 w-4" /></IconBtn>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={10} className="px-4 py-14 text-center"><Inbox className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-2 font-medium">No bills in this period</p><p className="text-sm text-muted-foreground">Try another date range or clear the filters.</p></td></tr>
              )}
            </tbody>
          </table>
        )}
        {sales.data && sales.data.meta.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row">
            <p className="text-muted-foreground">{sales.data.meta.total} {sales.data.meta.total === 1 ? "bill" : "bills"}</p>
            <Pagination meta={sales.data.meta} onPage={setPage} />
          </div>
        )}
      </Card>

      <SaleDrawer id={viewing} onClose={() => setViewing(null)} onReturn={(id) => { setViewing(null); setReturning(id); }} />
      {returning && <ReturnDialog saleId={returning} onClose={() => setReturning(null)} />}
    </>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-40">{children}</button>;
}

/** Change against the period before, as an arrow + percent (never colour alone). */
function Delta({ now, before }: { now: string; before?: string }) {
  if (before === undefined) return null;
  const a = Number(now), b = Number(before);
  if (b === 0) return <span className="text-xs text-muted-foreground">{a > 0 ? "no sales before" : ""}</span>;
  const pct = ((a - b) / b) * 100;
  const up = pct >= 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", up ? "text-emerald-700" : "text-rose-700")}>
      {up ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}{Math.abs(pct).toFixed(0)}% <span className="font-normal text-muted-foreground">vs previous</span>
    </span>
  );
}

function Summary({ s, comparable }: { s: SalesSummary; comparable: boolean }) {
  const net = Number(s.net);
  const margin = net > 0 ? (Number(s.profit) / net) * 100 : 0;
  const methods = PAYMENT_METHODS.map((p) => ({ ...p, row: s.by_payment.find((b) => b.method === p.value) })).filter((p) => p.row);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-2 xl:grid-cols-4">
        <Kpi label="Net sales" value={money(s.net)}>{comparable && <Delta now={s.net} before={s.previous?.net} />}</Kpi>
        <Kpi label="Bills" value={s.count}><span className="text-xs text-muted-foreground">avg {money(s.average_bill)}</span></Kpi>
        <Kpi label="Profit" value={money(s.profit)}><span className="text-xs text-muted-foreground">{margin.toFixed(1)}% margin</span></Kpi>
        <Kpi label="Refunds" value={money(s.refunded)}><span className="text-xs text-muted-foreground">{s.returns_count} bills · discounts {money(s.discount)}</span></Kpi>
      </div>
      <Card className="min-w-0">
        <p className="text-sm font-semibold">Cash in drawer</p>
        <p className="text-xs text-muted-foreground">Net takings by payment method</p>
        {methods.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No takings in this period.</p> : (
          <>
            {/* one thin segmented bar; 2px gaps separate the parts */}
            <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={methods.map((m) => `${m.label} ${money(m.row!.total)}`).join(", ")}>
              {methods.map((m) => <span key={m.value} style={{ width: `${net > 0 ? (Number(m.row!.total) / net) * 100 : 0}%`, backgroundColor: PAY_COLOR[m.value] }} />)}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              {methods.map((m) => (
                <li key={m.value} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: PAY_COLOR[m.value] }} aria-hidden />{m.label}</span>
                  <span className="font-semibold tabular-nums">{money(m.row!.total)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

function Kpi({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-soft">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
      <div className="mt-0.5 min-h-4">{children}</div>
    </div>
  );
}

function SaleDrawer({ id, onClose, onReturn }: { id: string | null; onClose: () => void; onReturn: (id: string) => void }) {
  const sale = useSale(id).data;
  return (
    <Dialog open={!!id} onClose={onClose} variant="right" title={sale?.invoice_no ?? "Bill"} description={sale ? `${sale.type === "dispense" ? "Prescription" : "Walk-in"} · ${fmtDate(sale.created_at)} · ${sale.sold_by?.name ?? ""}` : undefined}
      footer={sale ? (
        <div className="grid w-full grid-cols-2 gap-2">
          <button onClick={() => onReturn(sale.id)} disabled={sale.status === "returned"} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted disabled:opacity-40"><Undo2 className="h-4 w-4" /> Return items</button>
          <button onClick={() => openReceipt(sale.id).catch((e) => toast.error(apiError(e)))} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary-deep"><Printer className="h-4 w-4" /> Receipt</button>
        </div>
      ) : undefined}>
      {!sale ? <Spinner /> : <SaleBody sale={sale} />}
    </Dialog>
  );
}

function SaleBody({ sale }: { sale: Sale }) {
  return (
    <div className="space-y-4 text-sm">
      <p>{sale.patient?.name ?? sale.customer_name ?? "Walk-in customer"}{sale.customer_phone ? ` · ${sale.customer_phone}` : ""}</p>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {(sale.items ?? []).map((i) => (
          <li key={i.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
            <div>
              <p className="font-medium">{i.medicine_name}</p>
              <p className="text-xs text-muted-foreground">Batch {i.batch_no} · {i.quantity} × {money(i.unit_price)}{i.returned_quantity > 0 && <span className="font-semibold text-rose-700"> · {i.returned_quantity} returned</span>}</p>
            </div>
            <span className="font-semibold tabular-nums">{money(i.line_total)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-1.5">
        <Row k="Subtotal" v={money(sale.subtotal)} />
        {Number(sale.discount) > 0 && <Row k="Discount" v={`−${money(sale.discount)}`} />}
        <Row k={`Paid (${payLabel(sale.payment_method)})`} v={money(sale.total)} />
        {Number(sale.refunded) > 0 && <Row k="Refunded" v={`−${money(sale.refunded)}`} />}
        <div className="flex justify-between border-t border-border pt-2 text-base font-bold"><dt>Net</dt><dd className="tabular-nums">{money(sale.net_total)}</dd></div>
        <Row k="Profit" v={money(sale.profit)} muted />
      </dl>
      {(sale.returns ?? []).length > 0 && (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><RotateCcw className="h-3.5 w-3.5" /> Returns</h3>
          <ul className="space-y-2">
            {sale.returns!.map((r) => (
              <li key={r.id} className="rounded-lg bg-muted/60 px-3 py-2">
                <p className="flex justify-between"><span className="font-mono text-xs font-semibold">{r.return_no}</span><span className="font-semibold tabular-nums">−{money(r.amount)}</span></p>
                <p className="text-xs text-muted-foreground">{RETURN_REASONS.find((x) => x.value === r.reason)?.label} · {r.restocked ? "put back in stock" : "not restocked"} · {r.by} · {fmtDate(r.created_at)}</p>
                {r.note && <p className="mt-0.5 text-xs">“{r.note}”</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return <div className={cn("flex justify-between", muted && "text-xs text-muted-foreground")}><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{v}</dd></div>;
}

function ReturnDialog({ saleId, onClose }: { saleId: string; onClose: () => void }) {
  const sale = useSale(saleId).data;
  const save = useReturnSale();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<ReturnReason>("changed_mind");
  const [note, setNote] = useState("");
  const [alert, setAlert] = useState<string | null>(null);

  const lines = (sale?.items ?? []).map((i) => ({ item: i, left: i.quantity - i.returned_quantity }));
  const picked = lines.filter((l) => (qty[l.item.id] ?? 0) > 0);
  const subtotal = toPaisa(sale?.subtotal ?? 0);
  const discount = toPaisa(sale?.discount ?? 0);
  const refund = picked.reduce((sum, l) => {
    const gross = toPaisa(l.item.unit_price) * qty[l.item.id];
    return sum + gross - (subtotal > 0 ? Math.round((gross * discount) / subtotal) : 0);
  }, 0);
  const restock = RETURN_REASONS.find((r) => r.value === reason)?.restock;

  function submit() {
    if (!sale || !picked.length) { setAlert("Choose at least one item and how many."); return; }
    setAlert(null);
    save.mutate({ saleId: sale.id, items: picked.map((l) => ({ sale_item_id: l.item.id, quantity: qty[l.item.id] })), reason, note: note.trim() }, {
      onSuccess: onClose,
      onError: (err) => { const f = parseFormError(err); setAlert(f.message ?? Object.values(f.fields)[0] ?? "Could not record the return."); },
    });
  }

  return (
    <Dialog open onClose={onClose} title={`Return items · ${sale?.invoice_no ?? ""}`} description={sale ? `Refund by ${payLabel(sale.payment_method)}, net of the bill's discount.` : undefined} className="max-w-2xl"
      footer={<div className="flex w-full items-center justify-between gap-3">
        <p className="text-sm">Refund <span className="text-lg font-bold tabular-nums">{money(fromPaisa(refund))}</span></p>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-lg px-4 text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <button type="button" onClick={submit} disabled={save.isPending || !picked.length} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Record return</button>
        </div>
      </div>}>
      {!sale ? <Spinner /> : (
        <div className="space-y-4">
          <FormAlert message={alert} />
          <ul className="divide-y divide-border rounded-xl border border-border">
            {lines.map(({ item, left }) => (
              <li key={item.id} className={cn("flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm", left === 0 && "opacity-50")}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.medicine_name}</p>
                  <p className="text-xs text-muted-foreground">Sold {item.quantity} × {money(item.unit_price)}{item.returned_quantity ? ` · ${item.returned_quantity} already returned` : ""}</p>
                </div>
                {left === 0 ? <span className="text-xs font-medium">Fully returned</span> : (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={(qty[item.id] ?? 0) > 0} onChange={(e) => setQty((q) => ({ ...q, [item.id]: e.target.checked ? left : 0 }))} className="h-4 w-4 accent-[var(--primary)]" /> Return</label>
                    {(qty[item.id] ?? 0) > 0 && <QtyInput value={qty[item.id]} max={left} onChange={(n) => setQty((q) => ({ ...q, [item.id]: n }))} label={`Quantity of ${item.medicine_name} to return`} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Reason</span>
            <select value={reason} onChange={(e) => setReason(e.target.value as ReturnReason)} className={fieldCls}>{RETURN_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
            <span className={cn("mt-1 block text-xs", restock ? "text-emerald-700" : "text-amber-700")}>{restock ? "The items go back into stock." : "The items are not put back into stock."}</span>
          </label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Unopened strip, receipt seen" className={fieldCls} /></label>
        </div>
      )}
    </Dialog>
  );
}
