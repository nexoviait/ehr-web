<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\ReceivePurchase;
use App\Http\Controllers\Controller;
use App\Http\Resources\Pharmacy\PurchaseResource;
use App\Models\Purchase;
use App\Support\ClinicCalendar;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Stock in: deliveries from suppliers. */
#[Group('Pharmacy', weight: 8)]
class PurchaseController extends Controller
{
    /** Stock deliveries received, newest first. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'supplier_id' => ['sometimes', 'nullable', 'uuid'],
            'from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        return PurchaseResource::collection(
            Purchase::query()
                ->when($filters['supplier_id'] ?? null, fn ($q, $id) => $q->where('supplier_id', $id))
                ->when($filters['from'] ?? null, fn ($q, $d) => $q->where('purchased_on', '>=', $d))
                ->when($filters['to'] ?? null, fn ($q, $d) => $q->where('purchased_on', '<=', $d))
                ->with(['supplier', 'creator:id,name'])
                ->withCount('batches')
                ->latest('purchased_on')->latest('id')
                ->paginate($filters['per_page'] ?? 20)
                ->withQueryString()
        );
    }

    /** Receive a delivery: creates stock batches and ledger entries. */
    public function store(Request $request, ReceivePurchase $receive): JsonResponse
    {
        $today = ClinicCalendar::today();
        $data = $request->validate([
            'supplier_id' => ['nullable', 'uuid', 'exists:suppliers,id'],
            'invoice_no' => ['nullable', 'string', 'max:60'],
            'purchased_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.$today],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.medicine_id' => ['required', 'uuid', 'exists:medicines,id'],
            'items.*.batch_no' => ['required', 'string', 'max:60'],
            'items.*.expires_on' => ['required', 'date_format:Y-m-d', 'after:'.$today],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:1000000'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0', 'max:1000000', 'decimal:0,2'],
            'items.*.sale_price' => ['nullable', 'numeric', 'min:0', 'max:1000000', 'decimal:0,2'],
        ], [
            'items.required' => 'Add at least one medicine to the purchase.',
            'items.min' => 'Add at least one medicine to the purchase.',
            'items.*.expires_on.after' => 'Expired stock cannot be received.',
            'items.*.quantity.min' => 'Quantity must be at least 1.',
            'purchased_on.before_or_equal' => 'The purchase date cannot be in the future.',
        ]);

        return (new PurchaseResource($receive->handle($request->user(), $data)))->response()->setStatusCode(201);
    }

    /** One delivery with its lines. */
    public function show(Purchase $purchase): PurchaseResource
    {
        return new PurchaseResource($purchase->load(['supplier', 'creator:id,name', 'batches' => fn ($q) => $q->with('medicine')->orderBy('id')]));
    }
}
