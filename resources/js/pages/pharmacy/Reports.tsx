import { useState } from "react";
import { format, startOfMonth, subDays } from "date-fns";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { DateRangePicker, type DayRange } from "@/components/date-range-picker";
import { DailyColumnChart } from "@/components/charts/daily-column-chart";
import { downloadFile, money, StockBadge } from "@/components/pharmacy/kit";
import { useSalesReport, useStockReport } from "@/hooks/pharmacy";
import { apiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PAYMENT_METHODS } from "@/types/pharmacy";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const PRESETS: { label: string; range: () => DayRange }[] = [
  { label: "Last 7 days", range: () => ({ from: iso(subDays(new Date(), 6)), to: iso(new Date()) }) },
  { label: "Last 30 days", range: () => ({ from: iso(subDays(new Date(), 29)), to: iso(new Date()) }) },
  { label: "This month", range: () => ({ from: iso(startOfMonth(new Date())), to: iso(new Date()) }) },
];

type Tab = "sales" | "stock";

/** Sales and stock reports, with CSV (for Excel) and PDF exports. */
export default function PharmacyReports() {
  const [tab, setTab] = useState<Tab>("sales");
  return (
    <>
      <PageHeader title="Reports" subtitle="Sales, profit and stock value. Export to Excel (CSV) or PDF." />
      <div className="mb-4 inline-flex rounded-xl bg-muted p-1 text-sm font-semibold" role="tablist">
        {(["sales", "stock"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("rounded-lg px-4 py-2 capitalize", tab === t ? "bg-card text-primary shadow-soft" : "text-muted-foreground")}>{t === "sales" ? "Sales & profit" : "Stock value"}</button>
        ))}
      </div>
      {tab === "sales" ? <SalesReport /> : <StockReport />}
    </>
  );
}

function ExportButton({ label, icon: Icon, run }: { label: string; icon: typeof Download; run: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <button onClick={async () => { setBusy(true); try { await run(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); } }} disabled={busy}
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold hover:bg-muted disabled:opacity-60">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />} {label}
    </button>
  );
}

function SalesReport() {
  const [range, setRange] = useState<DayRange>(PRESETS[1].range());
  const from = range.from || PRESETS[1].range().from;
  const to = range.to || range.from || PRESETS[1].range().to;
  const report = useSalesReport(from, to);
  const r = report.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => {
            const pr = p.range();
            const on = pr.from === from && pr.to === to;
            return <button key={p.label} onClick={() => setRange(pr)} aria-pressed={on} className={cn("h-9 rounded-full border px-3 text-xs font-semibold", on ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground/30")}>{p.label}</button>;
          })}
          <div className="w-64"><DateRangePicker value={range} onChange={setRange} placeholder="Custom range" /></div>
        </div>
        <div className="flex gap-2">
          <ExportButton label="Excel (CSV)" icon={FileSpreadsheet} run={() => downloadFile("/pharmacy/reports/sales", { from, to, format: "csv" }, `sales-${from}-to-${to}.csv`)} />
          <ExportButton label="PDF" icon={FileText} run={() => downloadFile("/pharmacy/reports/sales", { from, to, format: "pdf" }, `sales-${from}-to-${to}.pdf`)} />
        </div>
      </div>

      {report.isLoading || !r ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <Stat label="Sales" value={money(r.totals.total)} />
            <Stat label="Profit" value={money(r.totals.profit)} hint={Number(r.totals.total) > 0 ? `${((Number(r.totals.profit) / Number(r.totals.total)) * 100).toFixed(1)}% margin` : undefined} />
            <Stat label="Bills" value={r.totals.count} hint={`${r.totals.dispensing_count} Rx · ${r.totals.walk_in_count} walk-in`} />
            <Stat label="Units sold" value={r.totals.units} />
            <Stat label="Discounts given" value={money(r.totals.discount)} />
          </div>

          <Card>
            <h2 className="font-semibold">Sales per day</h2>
            <p className="mb-4 text-xs text-muted-foreground">{format(new Date(`${r.from}T00:00:00`), "d MMM yyyy")} – {format(new Date(`${r.to}T00:00:00`), "d MMM yyyy")}</p>
            <DailyColumnChart title="Sales per day" data={r.by_day.map((d) => ({ date: d.date, value: Number(d.total), label: money(d.total), sub: `${d.count} bills · profit ${money(d.profit ?? 0)}` }))}
              valueFormat={(n) => `৳${n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : n.toFixed(0)}`} height={220} />
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="overflow-hidden p-0">
              <h2 className="px-5 pb-3 pt-5 font-semibold">Top-selling medicines</h2>
              <table className="w-full text-sm">
                <thead className="border-y border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><tr><th className="px-5 py-2 text-left">Medicine</th><th className="px-3 py-2 text-right">Units</th><th className="px-3 py-2 text-right">Revenue</th><th className="px-5 py-2 text-right">Profit</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {r.top_medicines.map((m) => <tr key={m.name}><td className="px-5 py-2.5">{m.name}</td><td className="px-3 py-2.5 text-right tabular-nums">{m.quantity}</td><td className="px-3 py-2.5 text-right tabular-nums">{money(m.revenue)}</td><td className="px-5 py-2.5 text-right tabular-nums">{money(m.profit)}</td></tr>)}
                  {r.top_medicines.length === 0 && <tr><td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">No sales in this period.</td></tr>}
                </tbody>
              </table>
            </Card>
            <Card>
              <h2 className="font-semibold">By payment method</h2>
              {r.by_payment.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No sales in this period.</p> : (
                <ul className="mt-4 space-y-4">
                  {r.by_payment.map((p) => {
                    const share = Number(r.totals.total) > 0 ? (Number(p.total) / Number(r.totals.total)) * 100 : 0;
                    return (
                      <li key={p.method} className="text-sm">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-medium">{PAYMENT_METHODS.find((x) => x.value === p.method)?.label}</span>
                          <span className="tabular-nums"><span className="font-semibold">{money(p.total)}</span> <span className="text-xs text-muted-foreground">· {p.count} bills · {share.toFixed(0)}%</span></span>
                        </div>
                        <span className="mt-1.5 block h-2 rounded-full bg-muted" aria-hidden><span className="block h-full rounded-full" style={{ width: `${share}%`, backgroundColor: "#2a78d6" }} /></span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function StockReport() {
  const report = useStockReport();
  const r = report.data;
  return (
    <div className="space-y-6">
      <div className="flex justify-end"><ExportButton label="Excel (CSV)" icon={FileSpreadsheet} run={() => downloadFile("/pharmacy/reports/stock", { format: "csv" }, "stock.csv")} /></div>
      {report.isLoading || !r ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Medicines" value={r.totals.medicines} />
            <Stat label="Units on hand" value={r.totals.units.toLocaleString()} />
            <Stat label="Value at cost" value={money(r.totals.value_cost)} />
            <Stat label="Value at MRP" value={money(r.totals.value_retail)} hint={`potential margin ${money(Number(r.totals.value_retail) - Number(r.totals.value_cost))}`} />
          </div>
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><tr><th className="px-4 py-3 text-left">Medicine</th><th className="px-3 py-3 text-left">Stock</th><th className="px-3 py-3 text-left">Nearest expiry</th><th className="px-3 py-3 text-right">At cost</th><th className="px-4 py-3 text-right">At MRP</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {r.items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-4 py-2.5"><p className="font-medium">{i.name}</p><p className="text-xs text-muted-foreground">{i.generic_name ?? ""}</p></td>
                      <td className="px-3 py-2.5"><StockBadge status={i.status} onHand={i.on_hand} /></td>
                      <td className="px-3 py-2.5 text-muted-foreground">{i.nearest_expiry ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{money(i.value_cost)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{money(i.value_retail)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
