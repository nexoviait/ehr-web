<?php

namespace App\Support;

use App\Enums\PrescriptionStatus;
use App\Models\Medicine;
use App\Models\Prescription;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockBatch;
use Carbon\CarbonImmutable;
use Carbon\CarbonPeriod;
use Illuminate\Support\Collection;

/**
 * The numbers behind the pharmacy dashboard and reports. Days are clinic days (Asia/Dhaka), so
 * "today" and "by day" match the shop's opening hours rather than UTC midnight.
 */
final class PharmacyReports
{
    private string $tz;

    public function __construct()
    {
        $this->tz = config('app.clinic_timezone');
    }

    public function overview(): array
    {
        $today = CarbonImmutable::now($this->tz)->startOfDay();
        $monthStart = $today->startOfMonth();

        $todaySales = $this->salesBetween($today, $today->endOfDay());
        $monthSales = $this->salesBetween($monthStart, $today->endOfDay());
        $week = $this->byDay($today->subDays(6), $today);

        return [
            'sales_today' => ['count' => $todaySales->count(), 'total' => $this->sum($todaySales, 'total')],
            'sales_month' => [
                'count' => $monthSales->count(),
                'total' => $this->sum($monthSales, 'total'),
                'profit' => Money::toTaka($this->paisa($monthSales, 'total') - $this->paisa($monthSales, 'cost')),
            ],
            'awaiting_dispensing' => Prescription::query()->where('status', PrescriptionStatus::Issued)->valid()->count(),
            'dispensed_today' => Prescription::query()->where('status', PrescriptionStatus::Dispensed)
                ->where('dispensed_at', '>=', $today->utc())->count(),
            'stock' => [
                'medicines' => Medicine::query()->where('is_active', true)->count(),
                'stocked' => Medicine::query()->where('is_active', true)->stocked()->count(),
                'low_stock' => Medicine::query()->where('is_active', true)->stocked()->lowStock()->whereNot(fn ($q) => $q->outOfStock())->count(),
                'out_of_stock' => Medicine::query()->where('is_active', true)->stocked()->outOfStock()->count(),
                'expiring_30' => $this->expiringBatches(30)->count(),
                'expiring_90' => $this->expiringBatches(90)->count(),
                'expired_batches' => $this->expiredBatches()->count(),
                ...$this->stockValue(),
            ],
            'alerts' => [
                'low_stock' => Medicine::query()->withStock()->where('is_active', true)->stocked()->lowStock()
                    ->orderByRaw('on_hand asc')->orderBy('name')->limit(8)->get()
                    ->map(fn (Medicine $m) => ['id' => $m->id, 'medicine' => $m->displayName(), 'on_hand' => (int) $m->on_hand, 'reorder_level' => $m->reorder_level])->values(),
                'expiring' => $this->expiringBatches(90)->limit(8)->get()->map(fn (StockBatch $b) => $this->batchAlert($b))->values(),
                'expired' => $this->expiredBatches()->limit(8)->get()->map(fn (StockBatch $b) => $this->batchAlert($b))->values(),
            ],
            'sales_last_7_days' => $week,
            'top_medicines' => $this->topMedicines($today->subDays(29), $today->endOfDay(), 5),
        ];
    }

    /** Totals, a line per day, payment split and best sellers for a date range (inclusive). */
    public function sales(string $from, string $to): array
    {
        $start = CarbonImmutable::parse($from, $this->tz)->startOfDay();
        $end = CarbonImmutable::parse($to, $this->tz)->endOfDay();
        $sales = $this->salesBetween($start, $end);
        $units = (int) SaleItem::query()->whereIn('sale_id', $sales->pluck('id'))->selectRaw('coalesce(sum(quantity - returned_quantity), 0) as units')->value('units');

        return [
            'from' => $start->toDateString(),
            'to' => $end->toDateString(),
            'totals' => [
                'count' => $sales->count(),
                'units' => $units,
                'subtotal' => $this->sum($sales, 'subtotal'),
                'discount' => $this->sum($sales, 'discount'),
                'total' => $this->sum($sales, 'total'),
                'cost' => $this->sum($sales, 'cost'),
                'profit' => Money::toTaka($this->paisa($sales, 'total') - $this->paisa($sales, 'cost')),
                'dispensing_count' => $sales->whereNotNull('prescription_id')->count(),
                'walk_in_count' => $sales->whereNull('prescription_id')->count(),
            ],
            'by_day' => $this->byDay($start, $end->startOfDay(), $sales),
            'by_payment' => $sales->groupBy(fn (Sale $s) => $s->payment_method->value)
                ->map(fn (Collection $group, string $method) => ['method' => $method, 'count' => $group->count(), 'total' => $this->sum($group, 'total')])
                ->sortByDesc(fn ($row) => Money::toPaisa($row['total']))->values(),
            'top_medicines' => $this->topMedicines($start, $end, 10),
        ];
    }

    /** Every active medicine with its sellable stock and what that stock is worth. */
    public function stock(): array
    {
        $batches = StockBatch::query()->sellable()->get()->groupBy('medicine_id');
        // Products the pharmacy has stocked; the rest of the national catalogue has nothing to value.
        $items = Medicine::query()->where('is_active', true)->stocked()->orderBy('name')->get()->map(function (Medicine $m) use ($batches) {
            $own = $batches->get($m->id, collect());
            $onHand = (int) $own->sum('quantity_on_hand');

            return [
                'id' => $m->id,
                'name' => $m->displayName(),
                'generic_name' => $m->generic_name,
                'on_hand' => $onHand,
                'reorder_level' => $m->reorder_level,
                'status' => $m->stockStatus($onHand),
                'nearest_expiry' => $own->pluck('expires_on')->filter()->min()?->format('Y-m-d'),
                'value_cost' => Money::toTaka($own->sum(fn ($b) => Money::toPaisa($b->unit_cost) * $b->quantity_on_hand)),
                'value_retail' => Money::toTaka($own->sum(fn ($b) => Money::toPaisa($b->sale_price) * $b->quantity_on_hand)),
            ];
        });

        return [
            'totals' => [
                'medicines' => $items->count(),
                'units' => $items->sum('on_hand'),
                'value_cost' => Money::toTaka($items->sum(fn ($i) => Money::toPaisa($i['value_cost']))),
                'value_retail' => Money::toTaka($items->sum(fn ($i) => Money::toPaisa($i['value_retail']))),
            ],
            'items' => $items->values(),
        ];
    }

    // ------------------------------------------------------------------ helpers

    private function salesBetween(CarbonImmutable $start, CarbonImmutable $end): Collection
    {
        // `total` and `cost` are replaced by their net values (less refunds) for every figure built on them.
        return Sale::query()->whereBetween('created_at', [$start->utc(), $end->utc()])
            ->get(['id', 'prescription_id', 'subtotal', 'discount', 'total', 'cost', 'refunded', 'refunded_cost', 'payment_method', 'created_at'])
            ->each(function (Sale $s): void {
                $s->setAttribute('gross_total', $s->total);
                $s->setAttribute('total', $s->netTotal());
                $s->setAttribute('cost', $s->netCost());
            });
    }

    /** One row per clinic day from $start to $end, including days with no sales. */
    private function byDay(CarbonImmutable $start, CarbonImmutable $end, ?Collection $sales = null): array
    {
        $sales ??= $this->salesBetween($start, $end->endOfDay());
        $grouped = $sales->groupBy(fn (Sale $s) => $s->created_at->copy()->setTimezone($this->tz)->toDateString());

        return collect(CarbonPeriod::create($start->toDateString(), $end->toDateString()))->map(function ($day) use ($grouped) {
            $rows = $grouped->get($day->toDateString(), collect());

            return [
                'date' => $day->toDateString(),
                'count' => $rows->count(),
                'total' => $this->sum($rows, 'total'),
                'cost' => $this->sum($rows, 'cost'),
                'profit' => Money::toTaka($this->paisa($rows, 'total') - $this->paisa($rows, 'cost')),
            ];
        })->values()->all();
    }

    private function topMedicines(CarbonImmutable $start, CarbonImmutable $end, int $limit): array
    {
        return SaleItem::query()
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->whereBetween('sales.created_at', [$start->utc(), $end->utc()])
            ->groupBy('sale_items.medicine_name')
            ->selectRaw('sale_items.medicine_name as name, sum(sale_items.quantity - sale_items.returned_quantity) as quantity, sum(sale_items.line_total - sale_items.returned_amount) as revenue, sum(sale_items.unit_cost * (sale_items.quantity - sale_items.returned_quantity)) as cost')
            ->havingRaw('sum(sale_items.quantity - sale_items.returned_quantity) > 0')
            ->orderByDesc('quantity')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'name' => $row->name,
                'quantity' => (int) $row->quantity,
                'revenue' => Money::toTaka(Money::toPaisa($row->revenue)),
                'profit' => Money::toTaka(Money::toPaisa($row->revenue) - Money::toPaisa($row->cost)),
            ])->all();
    }

    private function stockValue(): array
    {
        $batches = StockBatch::query()->sellable()->get(['quantity_on_hand', 'unit_cost', 'sale_price']);

        return [
            'value_cost' => Money::toTaka($batches->sum(fn ($b) => Money::toPaisa($b->unit_cost) * $b->quantity_on_hand)),
            'value_retail' => Money::toTaka($batches->sum(fn ($b) => Money::toPaisa($b->sale_price) * $b->quantity_on_hand)),
        ];
    }

    private function expiringBatches(int $days)
    {
        $today = ClinicCalendar::today();

        return StockBatch::query()->with('medicine')->where('quantity_on_hand', '>', 0)
            ->whereBetween('expires_on', [$today, CarbonImmutable::now($this->tz)->addDays($days)->toDateString()])
            ->orderBy('expires_on');
    }

    private function expiredBatches()
    {
        return StockBatch::query()->with('medicine')->where('quantity_on_hand', '>', 0)
            ->where('expires_on', '<', ClinicCalendar::today())->orderBy('expires_on');
    }

    private function batchAlert(StockBatch $b): array
    {
        return [
            'batch_id' => $b->id,
            'medicine_id' => $b->medicine_id,
            'medicine' => $b->medicine?->displayName(),
            'batch_no' => $b->batch_no,
            'expires_on' => $b->expires_on?->format('Y-m-d'),
            'days_left' => (int) CarbonImmutable::parse(ClinicCalendar::today())->diffInDays(CarbonImmutable::parse($b->expires_on->format('Y-m-d')), false),
            'quantity' => $b->quantity_on_hand,
        ];
    }

    private function paisa(Collection $rows, string $field): int
    {
        return (int) $rows->sum(fn ($row) => Money::toPaisa($row->{$field}));
    }

    private function sum(Collection $rows, string $field): string
    {
        return Money::toTaka($this->paisa($rows, $field));
    }
}
