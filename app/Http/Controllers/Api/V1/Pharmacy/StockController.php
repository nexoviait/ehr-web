<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\StockMovementType;
use App\Http\Controllers\Controller;
use App\Http\Resources\Pharmacy\StockMovementResource;
use App\Models\StockBatch;
use App\Models\StockMovement;
use App\Support\StockLedger;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** The stock ledger, and hand corrections to it (damaged, expired, recounted, returned). */
#[Group('Pharmacy', weight: 8)]
class StockController extends Controller
{
    /** The stock ledger: every change with who, when, why and balance after. */
    public function movements(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'medicine_id' => ['sometimes', 'nullable', 'uuid'],
            'type' => ['sometimes', 'nullable', Rule::enum(StockMovementType::class)],
            'from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:200'],
        ]);
        $tz = config('app.clinic_timezone');

        return StockMovementResource::collection(
            StockMovement::query()
                ->when($filters['medicine_id'] ?? null, fn ($q, $id) => $q->where('medicine_id', $id))
                ->when($filters['type'] ?? null, fn ($q, $t) => $q->where('type', $t))
                ->when($filters['from'] ?? null, fn ($q, $d) => $q->where('created_at', '>=', now($tz)->parse($d, $tz)->startOfDay()->utc()))
                ->when($filters['to'] ?? null, fn ($q, $d) => $q->where('created_at', '<=', now($tz)->parse($d, $tz)->endOfDay()->utc()))
                ->with(['medicine', 'batch', 'user:id,name', 'reference'])
                ->latest('id')
                ->paginate($filters['per_page'] ?? 30)
                ->withQueryString()
        );
    }

    /** Correct a batch's stock (damaged, expired, count correction, returned to supplier). */
    public function adjust(Request $request): JsonResponse
    {
        $data = $request->validate([
            'stock_batch_id' => ['required', 'uuid', 'exists:stock_batches,id'],
            'quantity' => ['required', 'integer', 'not_in:0', 'min:-1000000', 'max:1000000'],
            'reason' => ['required', Rule::in(StockMovement::REASONS)],
            'note' => ['nullable', 'string', 'max:500'],
        ], ['quantity.not_in' => 'Enter how many units to add (+) or remove (−).']);

        $movement = DB::transaction(fn () => StockLedger::move(
            StockBatch::findOrFail($data['stock_batch_id']),
            StockMovementType::Adjustment,
            (int) $data['quantity'],
            reason: $data['reason'],
            note: $data['note'] ?? null,
        ));

        return (new StockMovementResource($movement->load(['medicine', 'batch', 'user:id,name'])))->response()->setStatusCode(201);
    }
}
