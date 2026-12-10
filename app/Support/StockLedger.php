<?php

namespace App\Support;

use App\Enums\StockMovementType;
use App\Models\StockBatch;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * The only way stock changes. Moves quantity in or out of a batch and writes the ledger line in
 * the same step, so the ledger always explains the shelf. Callers hold a transaction; the batch
 * row is locked so two counters can never sell the same unit.
 */
final class StockLedger
{
    /**
     * @param  int  $quantity  positive adds stock, negative takes it out
     */
    public static function move(
        StockBatch $batch,
        StockMovementType $type,
        int $quantity,
        ?Model $reference = null,
        ?string $reason = null,
        ?string $note = null,
        string $errorField = 'quantity',
    ): StockMovement {
        $locked = StockBatch::query()->lockForUpdate()->findOrFail($batch->getKey());

        if ($locked->quantity_on_hand + $quantity < 0) {
            throw ValidationException::withMessages([
                $errorField => "Only {$locked->quantity_on_hand} left in batch {$locked->batch_no}.",
            ]);
        }

        $locked->update(['quantity_on_hand' => $locked->quantity_on_hand + $quantity]);
        $batch->setRawAttributes($locked->getAttributes(), true);

        return StockMovement::create([
            'medicine_id' => $locked->medicine_id,
            'stock_batch_id' => $locked->getKey(),
            'type' => $type,
            'quantity' => $quantity,
            'balance_after' => (int) StockBatch::query()->where('medicine_id', $locked->medicine_id)->sum('quantity_on_hand'),
            'reason' => $reason,
            'note' => $note,
            'reference_type' => $reference?->getMorphClass(),
            'reference_id' => $reference?->getKey(),
            'user_id' => Auth::id(),
        ]);
    }
}
