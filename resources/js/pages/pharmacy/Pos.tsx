import { useState } from "react";
import { CheckCircle2, Loader2, Printer, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/app-ui";
import { FormAlert } from "@/components/auth-layout";
import { fieldCls, fromPaisa, MedicineSearch, money, openReceipt, QtyInput, toPaisa } from "@/components/pharmacy/kit";
import { useCreateSale } from "@/hooks/pharmacy";
import { apiError } from "@/lib/api";
import { parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";
import { PAYMENT_METHODS, type Medicine, type PaymentMethod, type Sale } from "@/types/pharmacy";

type CartLine = { medicine: Medicine; quantity: number };

/**
 * Over-the-counter sale. Search or scan, adjust quantities, take payment, print. Only OTC medicines
 * can be added here; prescription-only ones go through Dispense with the patient's code.
 */
export default function PharmacyPos() {
  const sale = useCreateSale();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState({ name: "", phone: "" });
  const [discount, setDiscount] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [received, setReceived] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [done, setDone] = useState<Sale | null>(null);

  const subtotal = cart.reduce((s, l) => s + toPaisa(l.medicine.sale_price) * l.quantity, 0);
  const off = Math.min(toPaisa(discount), subtotal);
  const total = subtotal - off;
  const change = toPaisa(received) - total;

  function add(m: Medicine) {
    setAlert(null);
    setCart((c) => {
      const at = c.findIndex((l) => l.medicine.id === m.id);
      if (at >= 0) return c.map((l, i) => (i === at ? { ...l, quantity: Math.min(l.quantity + 1, m.on_hand) } : l));
      return [...c, { medicine: m, quantity: 1 }];
    });
  }

  function reset() {
    setCart([]); setCustomer({ name: "", phone: "" }); setDiscount(""); setPayment("cash"); setReceived(""); setErrors({}); setAlert(null); setDone(null);
  }

  function checkout() {
    if (!cart.length) return;
    setErrors({});
    setAlert(null);
    sale.mutate(
      { customer_name: customer.name.trim(), customer_phone: customer.phone.trim(), items: cart.map((l) => ({ medicine_id: l.medicine.id, quantity: l.quantity })), payment_method: payment, discount: discount || "0" },
      {
        onSuccess: setDone,
        onError: (err) => {
          const f = parseFormError(err);
          setErrors(f.fields);
          setAlert(f.message ?? "Please fix the highlighted lines.");
        },
      },
    );
  }

  if (done) {
    return (
      <>
        <PageHeader title="New sale" subtitle="Over-the-counter sale." />
        <Card className="mx-auto max-w-lg text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <p className="mt-3 text-lg font-semibold">Sale complete</p>
          <p className="text-sm text-muted-foreground">Invoice {done.invoice_no} · {PAYMENT_METHODS.find((p) => p.value === done.payment_method)?.label}</p>
          <p className="mt-3 text-3xl font-bold tabular-nums">{money(done.total)}</p>
          {payment === "cash" && toPaisa(received) > 0 && toPaisa(received) >= toPaisa(done.total) && (
            <p className="mt-1 text-sm">Change to give: <span className="font-semibold tabular-nums">{money(fromPaisa(toPaisa(received) - toPaisa(done.total)))}</span></p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button onClick={() => openReceipt(done.id).catch((e) => toast.error(apiError(e)))} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-deep"><Printer className="h-4 w-4" /> Print receipt</button>
            <button onClick={reset} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"><ShoppingCart className="h-4 w-4" /> Next customer</button>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="New sale" subtitle="Over-the-counter sale. Prescription-only medicines are sold through Dispense." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 xl:col-span-2">
          <MedicineSearch onPick={add} autoFocus otcOnly placeholder="Search medicine or scan barcode, then press Enter…" />
          <FormAlert message={alert} />
          <Card className="overflow-hidden p-0">
            {cart.length === 0 ? (
              <div className="px-5 py-14 text-center">
                <ShoppingCart className="mx-auto h-10 w-10 text-muted-foreground" />
                <p className="mt-3 font-medium">The bill is empty</p>
                <p className="mt-1 text-sm text-muted-foreground">Search above or scan a barcode to add medicines.</p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {cart.map((l, i) => {
                  const err = errors[`items.${i}.quantity`] ?? errors[`items.${i}.medicine_id`];
                  return (
                    <li key={l.medicine.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{l.medicine.display_name}</p>
                        <p className="text-xs text-muted-foreground">{money(l.medicine.sale_price)} each · {l.medicine.on_hand} in stock</p>
                        {err && <p className="mt-1 text-xs text-destructive">{err}</p>}
                      </div>
                      <QtyInput value={l.quantity} max={l.medicine.on_hand} onChange={(n) => setCart((c) => c.map((x, j) => (j === i ? { ...x, quantity: n } : x)))} label={`Quantity of ${l.medicine.display_name}`} />
                      <span className="w-24 text-right font-semibold tabular-nums">{money(fromPaisa(toPaisa(l.medicine.sale_price) * l.quantity))}</span>
                      <button onClick={() => setCart((c) => c.filter((_, j) => j !== i))} aria-label={`Remove ${l.medicine.display_name}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="min-w-0">
          <Card className="space-y-4 xl:sticky xl:top-24">
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-xs font-medium text-muted-foreground">Customer (optional)</span><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} maxLength={150} placeholder="Name" className={fieldCls} /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium text-muted-foreground">Phone</span><input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} maxLength={40} inputMode="tel" placeholder="01XXXXXXXXX" className={fieldCls} /></label>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">{cart.reduce((n, l) => n + l.quantity, 0)} items</dt><dd className="tabular-nums">{money(fromPaisa(subtotal))}</dd></div>
              <div className="flex items-center justify-between gap-3">
                <dt><label htmlFor="pos-discount" className="text-muted-foreground">Discount (৳)</label></dt>
                <dd><input id="pos-discount" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="0.00" aria-invalid={!!errors.discount} className={cn(fieldCls, "h-9 w-28 text-right tabular-nums")} /></dd>
              </div>
              {errors.discount && <p className="text-xs text-destructive">{errors.discount}</p>}
              <div className="flex justify-between border-t border-border pt-3 text-xl font-bold"><dt>Total</dt><dd className="tabular-nums">{money(fromPaisa(total))}</dd></div>
            </dl>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Payment</legend>
              <div className="grid grid-cols-4 gap-1.5">
                {PAYMENT_METHODS.map((p) => (
                  <button key={p.value} type="button" onClick={() => setPayment(p.value)} aria-pressed={payment === p.value}
                    className={cn("h-9 rounded-lg border text-xs font-semibold", payment === p.value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/40")}>{p.label}</button>
                ))}
              </div>
            </fieldset>
            {payment === "cash" && (
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Cash received (৳)</span>
                <input value={received} onChange={(e) => setReceived(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="0.00" className={cn(fieldCls, "h-9 w-28 text-right tabular-nums")} />
              </label>
            )}
            {payment === "cash" && toPaisa(received) > 0 && (
              <p className={cn("text-right text-sm font-semibold tabular-nums", change < 0 ? "text-destructive" : "text-emerald-700")}>{change < 0 ? `Short by ${money(fromPaisa(-change))}` : `Change: ${money(fromPaisa(change))}`}</p>
            )}
            <button onClick={checkout} disabled={!cart.length || sale.isPending || (payment === "cash" && toPaisa(received) > 0 && change < 0)}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep disabled:opacity-50">
              {sale.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Completing…</> : <>Complete sale {money(fromPaisa(total))}</>}
            </button>
            {cart.length > 0 && <button onClick={reset} className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground">Clear bill</button>}
          </Card>
        </div>
      </div>
    </>
  );
}
