import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Banknote, CalendarClock, ClipboardList, PackageX, Pill, ScanLine, ShoppingCart, Wallet } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { DailyColumnChart } from "@/components/charts/daily-column-chart";
import { KpiTile } from "@/components/dashboard";
import { money } from "@/components/pharmacy/kit";
import { medicineCount, medicineSummary } from "@/components/prescription-sheet";
import { usePrescriptions } from "@/hooks/queries";
import { usePharmacyOverview } from "@/hooks/pharmacy";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The counter at a glance: today's takings, the dispensing queue and what needs restocking. */
export default function PharmacyDashboard() {
  const overview = usePharmacyOverview();
  const queue = usePrescriptions({ status: "issued", validity: "valid", per_page: 6 });
  const o = overview.data;
  const waiting = queue.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Pharmacy Dashboard"
        subtitle="Today's counter, the dispensing queue and stock that needs attention."
        action={
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link to="/pharmacy/dispense" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-primary hover:bg-primary-deep">
              <ScanLine className="h-4 w-4" /> Dispense
            </Link>
            <Link to="/pharmacy/pos" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-muted">
              <ShoppingCart className="h-4 w-4" /> New sale
            </Link>
          </div>
        }
      />

      {overview.isLoading || !o ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiTile label="Sales today" value={money(o.sales_today.total)} hint={`${o.sales_today.count} bills`} icon={Banknote} tone="good" />
            <KpiTile label="Awaiting dispensing" value={o.awaiting_dispensing} hint={`${o.dispensed_today} dispensed today`} icon={ClipboardList} tone={o.awaiting_dispensing ? "warn" : "neutral"} />
            <KpiTile label="Low / out of stock" value={`${o.stock.low_stock} / ${o.stock.out_of_stock}`} hint={`${o.stock.stocked} stocked · ${o.stock.medicines.toLocaleString()} in catalogue`} icon={PackageX} tone={o.stock.out_of_stock ? "bad" : o.stock.low_stock ? "warn" : "neutral"} />
            <KpiTile label="Expiring in 30 days" value={o.stock.expiring_30} hint={o.stock.expired_batches ? `${o.stock.expired_batches} expired batch${o.stock.expired_batches > 1 ? "es" : ""} on shelf` : `${o.stock.expiring_90} within 90 days`} icon={CalendarClock} tone={o.stock.expired_batches ? "bad" : o.stock.expiring_30 ? "warn" : "neutral"} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="min-w-0 space-y-6 xl:col-span-2">
              <Card>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">Sales, last 7 days</h2>
                    <p className="text-xs text-muted-foreground">This month: <span className="font-semibold text-foreground">{money(o.sales_month.total)}</span> · profit {money(o.sales_month.profit)}</p>
                  </div>
                  <Link to="/pharmacy/reports" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Reports <ArrowRight className="h-3.5 w-3.5" /></Link>
                </div>
                <DailyColumnChart
                  title="Sales per day, last 7 days"
                  data={o.sales_last_7_days.map((d) => ({ date: d.date, value: Number(d.total), label: money(d.total), sub: `${d.count} bills` }))}
                  valueFormat={shortTaka}
                />
              </Card>

              <Card className="overflow-hidden p-0">
                <div className="flex items-center justify-between px-5 pb-3 pt-5">
                  <div>
                    <h2 className="font-semibold">Awaiting dispensing</h2>
                    <p className="text-xs text-muted-foreground">Valid prescriptions not yet collected</p>
                  </div>
                  <Link to="/pharmacy/dispense" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Open counter <ArrowRight className="h-3.5 w-3.5" /></Link>
                </div>
                {queue.isLoading ? <Spinner /> : waiting.length === 0 ? (
                  <p className="border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">Nothing waiting. New prescriptions appear here as doctors issue them.</p>
                ) : (
                  <ul className="divide-y divide-border border-t border-border">
                    {waiting.map((rx) => (
                      <li key={rx.id} className="flex items-center gap-4 px-5 py-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><Pill className="h-5 w-5" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{medicineSummary(rx, 3)}</p>
                          <p className="truncate text-xs text-muted-foreground">{medicineCount(rx)} · {rx.patient?.name} · {fmtDate(rx.created_at)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {(queue.data?.meta.total ?? 0) > waiting.length && (
                  <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">+{(queue.data?.meta.total ?? 0) - waiting.length} more waiting</p>
                )}
              </Card>
            </div>

            <div className="min-w-0 space-y-6">
              <AlertList
                title="Low stock"
                empty="Every medicine is above its reorder level."
                link="/pharmacy/medicines?stock=low"
                items={o.alerts.low_stock.map((m) => ({
                  key: m.id, title: m.medicine,
                  meta: `Reorder level ${m.reorder_level}`,
                  badge: m.on_hand === 0 ? { text: "Out", tone: "bad" as const } : { text: `${m.on_hand} left`, tone: "warn" as const },
                }))}
              />
              <AlertList
                title="Expiring soon"
                empty="No stock expires in the next 90 days."
                link="/pharmacy/medicines?stock=expiring"
                items={[
                  ...o.alerts.expired.map((b) => ({ key: b.batch_id, title: b.medicine, meta: `Batch ${b.batch_no} · ${b.quantity} units · remove from shelf`, badge: { text: "Expired", tone: "bad" as const } })),
                  ...o.alerts.expiring.map((b) => ({ key: b.batch_id, title: b.medicine, meta: `Batch ${b.batch_no} · ${b.quantity} units`, badge: { text: `${b.days_left} days`, tone: b.days_left <= 30 ? "bad" as const : "warn" as const } })),
                ]}
              />
              <Card>
                <h2 className="font-semibold">Top sellers, 30 days</h2>
                {o.top_medicines.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No sales yet.</p> : (
                  <ol className="mt-3 space-y-3">
                    {o.top_medicines.map((m, i) => (
                      <li key={m.name} className="text-sm">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate"><span className="mr-1.5 tabular-nums text-muted-foreground">{i + 1}.</span>{m.name}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{m.quantity} <span className="text-xs font-normal text-muted-foreground">units</span></span>
                        </div>
                        {/* thin bar: units relative to the best seller */}
                        <span className="mt-1 block h-1.5 rounded-full bg-muted" aria-hidden>
                          <span className="block h-full rounded-full" style={{ width: `${(m.quantity / o.top_medicines[0].quantity) * 100}%`, backgroundColor: "#2a78d6" }} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              <Card className="flex items-center gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted"><Wallet className="h-5 w-5 text-muted-foreground" /></span>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Sellable stock value</p>
                  <p className="font-semibold tabular-nums">{money(o.stock.value_retail)} <span className="text-xs font-normal text-muted-foreground">at MRP · cost {money(o.stock.value_cost)}</span></p>
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  );
}

const shortTaka = (n: number) => `৳${n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : n.toFixed(0)}`;

function AlertList({ title, empty, link, items }: {
  title: string; empty: string; link: string;
  items: { key: string; title: string; meta: string; badge: { text: string; tone: "warn" | "bad" } }[];
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <h2 className="flex items-center gap-2 font-semibold">{items.length > 0 && <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden />}{title}</h2>
        <Link to={link} className="text-sm font-medium text-primary hover:underline">View</Link>
      </div>
      {items.length === 0 ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {items.slice(0, 6).map((i) => (
            <li key={i.key} className="flex items-center gap-3 px-5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.title}</p>
                <p className="truncate text-xs text-muted-foreground">{i.meta}</p>
              </div>
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", i.badge.tone === "bad" ? "bg-rose-50 text-rose-700 ring-rose-600/20" : "bg-amber-50 text-amber-800 ring-amber-600/20")}>{i.badge.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
