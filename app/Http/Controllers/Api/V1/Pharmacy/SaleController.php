<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\CreateSale;
use App\Actions\Pharmacy\ReturnSale;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Http\Resources\Pharmacy\SaleResource;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Support\Money;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Bills: walk-in (POS) sales and prescription dispensing, with receipts. */
#[Group('Pharmacy', weight: 8)]
class SaleController extends Controller
{
    /**
     * Bills matching the filters, with a summary of the whole filtered set (net of refunds,
     * split by payment method, compared with the period just before). `format=csv` exports them.
     */
    public function index(Request $request): Response
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'type' => ['sometimes', 'nullable', Rule::in(['dispense', 'walk_in'])],
            'status' => ['sometimes', 'nullable', Rule::in(['completed', 'returned'])],
            'payment_method' => ['sometimes', 'nullable', Rule::enum(PaymentMethod::class)],
            'from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'format' => ['sometimes', Rule::in(['json', 'csv'])],
        ]);

        if (($filters['format'] ?? 'json') === 'csv') {
            return $this->csv($this->filtered($filters)->with(['seller:id,name', 'patient:id,name'])->withCount('items')->latest('id')->get());
        }

        $page = $this->filtered($filters)
            ->with(['seller:id,name', 'patient:id,name'])
            ->withCount('items')
            ->latest('id')
            ->paginate($filters['per_page'] ?? 20)
            ->withQueryString();

        $summary = $this->summary($this->filtered($filters)->get());
        if (! empty($filters['from']) && ! empty($filters['to'])) {
            // The same number of days immediately before, for "vs previous period".
            $from = CarbonImmutable::parse($filters['from']);
            $days = $from->diffInDays(CarbonImmutable::parse($filters['to'])) + 1;
            $previous = $this->summary($this->filtered([
                ...$filters, 'from' => $from->subDays($days)->toDateString(), 'to' => $from->subDay()->toDateString(),
            ])->get());
            $summary['previous'] = ['count' => $previous['count'], 'net' => $previous['net'], 'profit' => $previous['profit']];
        }

        return SaleResource::collection($page)->additional(['summary' => $summary])->response();
    }

    private function filtered(array $filters): Builder
    {
        $tz = config('app.clinic_timezone');
        $search = trim((string) ($filters['search'] ?? ''));
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $search).'%';

        return Sale::query()
            ->when(($filters['type'] ?? null) === 'dispense', fn (Builder $q) => $q->whereNotNull('prescription_id'))
            ->when(($filters['type'] ?? null) === 'walk_in', fn (Builder $q) => $q->whereNull('prescription_id'))
            ->when(($filters['status'] ?? null) === 'returned', fn (Builder $q) => $q->where('refunded', '>', 0))
            ->when(($filters['status'] ?? null) === 'completed', fn (Builder $q) => $q->where('refunded', 0))
            ->when($filters['payment_method'] ?? null, fn (Builder $q, string $m) => $q->where('payment_method', $m))
            ->when($filters['from'] ?? null, fn (Builder $q, string $d) => $q->where('created_at', '>=', CarbonImmutable::parse($d, $tz)->startOfDay()->utc()))
            ->when($filters['to'] ?? null, fn (Builder $q, string $d) => $q->where('created_at', '<=', CarbonImmutable::parse($d, $tz)->endOfDay()->utc()))
            ->when($search !== '', fn (Builder $q) => $q->where(fn (Builder $w) => $w->where('invoice_no', 'like', $like)
                ->orWhere('customer_name', 'like', $like)->orWhere('customer_phone', 'like', $like)
                ->orWhereHas('patient', fn (Builder $p) => $p->where('name', 'like', $like))));
    }

    /** @param Collection<int, Sale> $sales */
    private function summary(Collection $sales): array
    {
        $sum = fn (Collection $rows, callable $value) => (int) $rows->sum(fn (Sale $s) => $value($s));
        $net = $sum($sales, fn (Sale $s) => Money::toPaisa($s->netTotal()));
        $cost = $sum($sales, fn (Sale $s) => Money::toPaisa($s->netCost()));
        $count = $sales->count();

        return [
            'count' => $count,
            'gross' => Money::toTaka($sum($sales, fn (Sale $s) => Money::toPaisa($s->total))),
            'discount' => Money::toTaka($sum($sales, fn (Sale $s) => Money::toPaisa($s->discount))),
            'refunded' => Money::toTaka($sum($sales, fn (Sale $s) => Money::toPaisa($s->refunded))),
            'net' => Money::toTaka($net),
            'profit' => Money::toTaka($net - $cost),
            'average_bill' => Money::toTaka($count ? intdiv($net, $count) : 0),
            'returns_count' => $sales->filter(fn (Sale $s) => Money::toPaisa($s->refunded) > 0)->count(),
            'by_payment' => $sales->groupBy(fn (Sale $s) => $s->payment_method->value)
                ->map(fn (Collection $g, string $method) => [
                    'method' => $method,
                    'count' => $g->count(),
                    'total' => Money::toTaka($sum($g, fn (Sale $s) => Money::toPaisa($s->netTotal()))),
                ])
                ->sortByDesc(fn ($row) => Money::toPaisa($row['total']))->values(),
        ];
    }

    private function csv(Collection $sales): StreamedResponse
    {
        $tz = config('app.clinic_timezone');

        return response()->streamDownload(function () use ($sales, $tz): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Invoice', 'Date', 'Customer', 'Type', 'Items', 'Payment', 'Subtotal', 'Discount', 'Total', 'Refunded', 'Net', 'Profit', 'Served by'], escape: '\\');
            foreach ($sales as $s) {
                fputcsv($out, [
                    $s->invoice_no, $s->created_at->copy()->setTimezone($tz)->format('Y-m-d H:i'),
                    $s->patient?->name ?? $s->customer_name ?? 'Walk-in', $s->isDispensing() ? 'Prescription' : 'Walk-in',
                    $s->items_count, $s->payment_method->label(), $s->subtotal, $s->discount, $s->total, $s->refunded, $s->netTotal(),
                    Money::toTaka(Money::toPaisa($s->netTotal()) - Money::toPaisa($s->netCost())), $s->seller?->name,
                ], escape: '\\');
            }
            fclose($out);
        }, 'sales-'.now($tz)->toDateString().'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Walk-in sale at the counter. Prescription-only medicines are refused here. */
    public function store(Request $request, CreateSale $createSale): JsonResponse
    {
        $data = $request->validate([
            'customer_name' => ['nullable', 'string', 'max:150'],
            'customer_phone' => ['nullable', 'string', 'max:40'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.medicine_id' => ['required', 'uuid', 'distinct', 'exists:medicines,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'discount' => ['sometimes', 'nullable', 'numeric', 'min:0', 'decimal:0,2'],
        ], [
            'items.required' => 'Add at least one medicine to the bill.',
            'items.*.medicine_id.distinct' => 'This medicine is already in the bill; change its quantity instead.',
        ]);

        $sale = $createSale->handle(
            $request->user(),
            $data['items'],
            PaymentMethod::from($data['payment_method']),
            $data['discount'] ?? 0,
            customer: ['name' => $data['customer_name'] ?? null, 'phone' => $data['customer_phone'] ?? null],
        );

        return (new SaleResource($sale))->response()->setStatusCode(201);
    }

    /** Medicines brought back: refund net of discount, restock what is still sellable. */
    public function storeReturn(Request $request, Sale $sale, ReturnSale $returnSale): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.sale_item_id' => ['required', 'uuid', 'distinct', Rule::exists('sale_items', 'id')->where('sale_id', $sale->getKey())],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'reason' => ['required', Rule::in(array_keys(SaleReturn::REASONS))],
            'note' => ['nullable', 'string', 'max:500'],
        ], [
            'items.required' => 'Choose what is being returned.',
            'items.*.sale_item_id.exists' => 'This line is not on the bill.',
            'reason.required' => 'Say why it is being returned.',
        ]);

        $returnSale->handle($request->user(), $sale, $data['items'], $data['reason'], $data['note'] ?? null);

        return (new SaleResource($sale->fresh()->load(Sale::RESPONSE_RELATIONS)))->response()->setStatusCode(201);
    }

    /** One bill with its lines, batches and returns. */
    public function show(Sale $sale): SaleResource
    {
        return new SaleResource($sale->load(Sale::RESPONSE_RELATIONS));
    }

    /** An 80 mm receipt, the size thermal counter printers use. */
    public function receipt(Sale $sale): Response
    {
        $sale->load([...Sale::RESPONSE_RELATIONS, 'prescription.doctor:id,name']);
        $height = 330 + 34 * $sale->items->count();

        return Pdf::loadView('pdf.receipt', ['sale' => $sale, 'tz' => config('app.clinic_timezone')])
            ->setPaper([0, 0, 226.77, $height]) // 80 mm wide
            ->stream($sale->invoice_no.'.pdf')
            ->withHeaders(['Cache-Control' => 'private, no-store']);
    }
}
