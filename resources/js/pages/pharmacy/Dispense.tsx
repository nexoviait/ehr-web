import { useRef, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Printer, RotateCcw, ScanLine, Search, Stethoscope, User } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/app-ui";
import { FormAlert } from "@/components/auth-layout";
import { fieldCls, fromPaisa, MedicineSearch, money, openReceipt, OtcBadge, QtyInput, StockBadge, toPaisa } from "@/components/pharmacy/kit";
import { ValidityBadge } from "@/components/validity-badge";
import { useDispenseLookup, useDispenseWithBill } from "@/hooks/pharmacy";
import { apiError } from "@/lib/api";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PAYMENT_METHODS, type DispensePlanLine, type LookupResult, type Medicine, type PaymentMethod, type Sale } from "@/types/pharmacy";

type Line = { plan: DispensePlanLine; medicine: Medicine | null; quantity: number; skip: boolean };

const initialLine = (plan: DispensePlanLine): Line => {
  const best = plan.matches.find((m) => m.on_hand > 0) ?? plan.matches[0] ?? null;
  const qty = Math.max(1, plan.suggested_quantity ?? 1);
  return { plan, medicine: best, quantity: best ? Math.min(qty, Math.max(best.on_hand, 1)) : qty, skip: !best || best.on_hand === 0 };
};

/**
 * The dispensing counter. Scan or type the patient's code; each prescribed medicine is matched to
 * stock with a suggested quantity worked out from the dose. Adjust, take payment, print the bill.
 */
export default function PharmacyDispense() {
  const lookup = useDispenseLookup();
  const dispense = useDispenseWithBill();
  const [code, setCode] = useState("");
  const [found, setFound] = useState<LookupResult | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [done, setDone] = useState<Sale | null | "no-bill">(null);
  const input = useRef<HTMLInputElement>(null);

  function find(e?: FormEvent) {
    e?.preventDefault();
    const c = code.trim();
    if (!c) return;
    setAlert(null);
    setErrors({});
    lookup.mutate(c, {
      onSuccess: (res) => { setFound(res); setLines(res.plan.map(initialLine)); },
      onError: (err) => { setFound(null); setAlert(apiError(err, "No prescription matches this code.")); },
    });
  }

  function reset() {
    setCode(""); setFound(null); setLines([]); setDiscount(""); setPayment("cash"); setErrors({}); setAlert(null); setDone(null);
    setTimeout(() => input.current?.focus(), 0);
  }

  const rx = found?.data;
  const blocked = rx ? (rx.status === "dispensed" ? `Already dispensed${rx.dispensed_at ? ` on ${fmtDate(rx.dispensed_at)}` : ""}.` : rx.is_expired ? "This prescription has expired. Ask the patient to request a renewal." : null) : null;
  const billed = lines.filter((l) => !l.skip && l.medicine);
  const subtotal = billed.reduce((sum, l) => sum + toPaisa(l.medicine!.sale_price) * l.quantity, 0);
  const off = Math.min(toPaisa(discount), subtotal);

  function submit() {
    if (!rx || blocked) return;
    setAlert(null);
    setErrors({});
    const sent = billed;
    dispense.mutate(
      {
        code: rx.code ?? code.trim(),
        items: sent.map((l) => ({ prescription_item_id: l.plan.prescription_item_id, medicine_id: l.medicine!.id, quantity: l.quantity })),
        payment_method: payment,
        discount: discount || "0",
      },
      {
        onSuccess: (res) => setDone(res.sale ?? "no-bill"),
        onError: (err) => {
          const f = parseFormError(err);
          // Map "items.N.*" (N = index among the billed lines) back to the plan row it came from.
          const mapped: FieldErrors = {};
          for (const [k, v] of Object.entries(f.fields)) {
            const m = /^items\.(\d+)\./.exec(k);
            if (m && sent[Number(m[1])]) mapped[`line.${sent[Number(m[1])].plan.prescription_item_id}`] = v;
            else mapped[k] = v;
          }
          setErrors(mapped);
          setAlert(f.message ?? (Object.keys(mapped).length ? "Please fix the highlighted lines." : "Could not dispense."));
        },
      },
    );
  }

  if (done) {
    return (
      <>
        <PageHeader title="Dispense" subtitle="Scan or type the code from the patient's prescription." />
        <Card className="mx-auto max-w-lg text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <p className="mt-3 text-lg font-semibold">Dispensed to {rx?.patient?.name}</p>
          {done !== "no-bill" ? (
            <>
              <p className="text-sm text-muted-foreground">Invoice {done.invoice_no} · {done.items?.length ?? 0} lines · paid by {PAYMENT_METHODS.find((p) => p.value === done.payment_method)?.label}</p>
              <p className="mt-3 text-3xl font-bold tabular-nums">{money(done.total)}</p>
              {Number(done.discount) > 0 && <p className="text-xs text-muted-foreground">after {money(done.discount)} discount</p>}
            </>
          ) : <p className="text-sm text-muted-foreground">Marked as dispensed without a bill.</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {done !== "no-bill" && (
              <button onClick={() => openReceipt(done.id).catch((e) => toast.error(apiError(e)))} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
                <Printer className="h-4 w-4" /> Print receipt
              </button>
            )}
            <button onClick={reset} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"><ScanLine className="h-4 w-4" /> Next patient</button>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dispense" subtitle="Scan or type the code from the patient's prescription. Stock is matched and the bill worked out for you." />

      <form onSubmit={find} className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <ScanLine className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input ref={input} value={code} onChange={(e) => setCode(e.target.value)} autoFocus autoComplete="off" spellCheck={false}
            placeholder="RX-XXXXXX — type it or scan the patient's QR" aria-label="Prescription code"
            className="h-12 w-full rounded-xl border border-border bg-card pl-11 pr-3 font-mono text-base uppercase tracking-wider outline-none focus:border-primary focus:ring-2 focus:ring-ring/30" />
        </div>
        <button type="submit" disabled={lookup.isPending || !code.trim()} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
          {lookup.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Find
        </button>
        {found && <button type="button" onClick={reset} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted"><RotateCcw className="h-4 w-4" /> Clear</button>}
      </form>

      <FormAlert message={alert} />

      {!rx ? (
        !alert && (
          <Card className="py-14 text-center">
            <ScanLine className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 font-medium">Ready for the next patient</p>
            <p className="mt-1 text-sm text-muted-foreground">The code is on the patient's prescription pass (RX-XXXXXX). A scanner works too.</p>
          </Card>
        )
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="min-w-0 space-y-4 xl:col-span-2">
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-primary">{rx.code}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-lg font-semibold"><User className="h-4 w-4 text-muted-foreground" />{rx.patient?.name}</p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Stethoscope className="h-4 w-4" />{rx.doctor?.name} · {fmtDate(rx.created_at)}{rx.diagnosis ? ` · ${rx.diagnosis}` : ""}</p>
                </div>
                <ValidityBadge expiresAt={rx.expires_at} isExpired={rx.is_expired} />
              </div>
              {blocked && <p className="mt-4 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700"><AlertTriangle className="h-4 w-4" />{blocked}</p>}
            </Card>

            <Card className="overflow-hidden p-0">
              <div className="border-b border-border px-5 py-3">
                <h2 className="font-semibold">Medicines to give</h2>
                <p className="text-xs text-muted-foreground">Quantities are worked out from the dose and duration; change them if needed. Untick a line the patient will buy elsewhere.</p>
              </div>
              <ul className="divide-y divide-border">
                {lines.map((l, i) => {
                  const err = errors[`line.${l.plan.prescription_item_id}`];
                  const set = (patch: Partial<Line>) => setLines((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <li key={l.plan.prescription_item_id} className={cn("p-4 sm:px-5", l.skip && "bg-muted/40")}>
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={!l.skip} disabled={!!blocked || !l.medicine} onChange={(e) => set({ skip: !e.target.checked })} aria-label={`Give ${l.plan.medication}`} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
                        <div className="min-w-0 flex-1 space-y-3">
                          <div>
                            <p className="font-semibold">{l.plan.medication}</p>
                            <p className="text-xs text-muted-foreground">{l.plan.dosage} · {l.plan.duration}{l.plan.suggested_quantity ? ` → ${l.plan.suggested_quantity} units` : ""}</p>
                          </div>
                          {l.plan.matches.length > 0 || l.medicine ? (
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                              <select
                                value={l.medicine?.id ?? ""}
                                onChange={(e) => {
                                  const m = [...l.plan.matches, ...(l.medicine ? [l.medicine] : [])].find((x) => x.id === e.target.value) ?? null;
                                  set({ medicine: m, skip: !m || m.on_hand === 0, quantity: m ? Math.min(l.quantity, Math.max(1, m.on_hand)) : l.quantity });
                                }}
                                disabled={!!blocked || l.skip}
                                aria-label="Product to give"
                                className={cn(fieldCls, "sm:max-w-xs")}
                              >
                                {[...l.plan.matches, ...(l.medicine && !l.plan.matches.some((m) => m.id === l.medicine!.id) ? [l.medicine] : [])].map((m) => (
                                  <option key={m.id} value={m.id} disabled={m.on_hand === 0}>{m.display_name} · {money(m.sale_price)} · {m.on_hand === 0 ? "out of stock" : `${m.on_hand} in stock`}</option>
                                ))}
                              </select>
                              {l.medicine && <QtyInput value={l.quantity} onChange={(n) => set({ quantity: n })} max={Math.max(1, l.medicine.on_hand)} label={`Quantity of ${l.medicine.display_name}`} />}
                              {l.medicine && <span className="ml-auto text-sm font-semibold tabular-nums">{l.skip ? "—" : money(fromPaisa(toPaisa(l.medicine.sale_price) * l.quantity))}</span>}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-sm text-amber-800">Not in the catalogue. Pick a substitute, or leave it for the patient to buy elsewhere.</p>
                            </div>
                          )}
                          {!blocked && (
                            <details className="text-xs">
                              <summary className="cursor-pointer font-medium text-primary">Use a different product</summary>
                              <div className="mt-2"><MedicineSearch onPick={(m) => set({ medicine: m, skip: m.on_hand === 0, quantity: Math.min(l.quantity, Math.max(1, m.on_hand)) })} placeholder="Search brand or generic…" /></div>
                            </details>
                          )}
                          {l.medicine && (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <StockBadge status={l.medicine.stock_status} onHand={l.medicine.on_hand} /><OtcBadge otc={l.medicine.is_otc} />
                              {l.medicine.generic_name && <span>{l.medicine.generic_name}</span>}
                            </div>
                          )}
                          {err && <p className="text-sm text-destructive">{err}</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          <div className="min-w-0">
            <Card className="xl:sticky xl:top-24">
              <h2 className="font-semibold">Bill</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">{billed.length} of {lines.length} lines</dt><dd className="tabular-nums">{money(fromPaisa(subtotal))}</dd></div>
                <div className="flex items-center justify-between gap-3">
                  <dt><label htmlFor="discount" className="text-muted-foreground">Discount (৳)</label></dt>
                  <dd><input id="discount" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.discount} className={cn(fieldCls, "h-9 w-28 text-right tabular-nums")} /></dd>
                </div>
                {errors.discount && <p className="text-xs text-destructive">{errors.discount}</p>}
                <div className="flex justify-between border-t border-border pt-3 text-lg font-bold"><dt>Total</dt><dd className="tabular-nums">{money(fromPaisa(subtotal - off))}</dd></div>
              </dl>
              <fieldset className="mt-4">
                <legend className="mb-2 text-sm font-medium">Payment</legend>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAYMENT_METHODS.map((p) => (
                    <button key={p.value} type="button" onClick={() => setPayment(p.value)} aria-pressed={payment === p.value}
                      className={cn("h-9 rounded-lg border text-xs font-semibold", payment === p.value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/40")}>{p.label}</button>
                  ))}
                </div>
                {errors.payment_method && <p className="mt-1 text-xs text-destructive">{errors.payment_method}</p>}
              </fieldset>
              <button onClick={submit} disabled={!!blocked || dispense.isPending} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep disabled:opacity-50">
                {dispense.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Dispensing…</> : billed.length ? <>Dispense &amp; bill {money(fromPaisa(subtotal - off))}</> : "Mark dispensed (no bill)"}
              </button>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">Prices are per batch MRP; the receipt shows the exact amount. Stock is taken earliest expiry first.</p>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
