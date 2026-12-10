<?php

namespace App\Actions\Pharmacy;

use App\Enums\StockMovementType;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Models\StockBatch;
use App\Models\User;
use App\Support\Money;
use App\Support\StockLedger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Takes medicines back from a sale. The refund for each unit is its price less its share of the
 * bill's discount, so returning everything refunds exactly what was paid. Goods that are still
 * sellable go back into the batch they came from; damaged, expired or reacted-to goods do not.
 */
class ReturnSale
{
    /**
     * @param  list<array{sale_item_id: string, quantity: int}>  $lines
     */
    public function handle(User $user, Sale $sale, array $lines, string $reason, ?string $note = null): SaleReturn
    {
        return DB::transaction(function () use ($user, $sale, $lines, $reason, $note): SaleReturn {
            /** @var Sale $locked */
            $locked = Sale::query()->lockForUpdate()->findOrFail($sale->getKey());
            $items = SaleItem::query()->where('sale_id', $locked->getKey())->lockForUpdate()->get()->keyBy('id');

            $subtotal = Money::toPaisa($locked->subtotal);
            $discount = Money::toPaisa($locked->discount);
            $restock = SaleReturn::restocks($reason);

            $return = SaleReturn::create([
                'sale_id' => $locked->getKey(),
                'amount' => 0,
                'reason' => $reason,
                'note' => $note,
                'restocked' => $restock,
                'refund_method' => $locked->payment_method,
                'created_by' => $user->getKey(),
            ]);

            $refund = 0;
            $refundCost = 0;
            foreach (array_values($lines) as $i => $line) {
                /** @var SaleItem $item */
                $item = $items[$line['sale_item_id']];
                $qty = (int) $line['quantity'];
                $left = $item->quantity - $item->returned_quantity;
                if ($qty > $left) {
                    throw ValidationException::withMessages([
                        "items.{$i}.quantity" => $left === 0 ? "{$item->medicine_name} has already been returned in full." : "Only {$left} of {$item->medicine_name} can still be returned.",
                    ]);
                }

                $gross = Money::toPaisa($item->unit_price) * $qty;
                $amount = $gross - ($subtotal > 0 ? (int) round($gross * $discount / $subtotal) : 0);

                $return->items()->create(['sale_item_id' => $item->getKey(), 'quantity' => $qty, 'amount' => Money::toTaka($amount)]);
                $item->update([
                    'returned_quantity' => $item->returned_quantity + $qty,
                    'returned_amount' => Money::toTaka(Money::toPaisa($item->returned_amount) + $gross),
                ]);

                if ($restock && $item->stock_batch_id && ($batch = StockBatch::find($item->stock_batch_id))) {
                    StockLedger::move($batch, StockMovementType::Return, $qty, $return, reason: $reason, note: $note);
                }

                $refund += $amount;
                $refundCost += Money::toPaisa($item->unit_cost) * $qty;
            }

            // When this return empties the bill, settle rounding so the refunds add up to exactly what was paid.
            $fullyReturned = $items->every(fn (SaleItem $i) => $i->returned_quantity >= $i->quantity);
            if ($fullyReturned) {
                $refund = Money::toPaisa($locked->total) - Money::toPaisa($locked->refunded);
            }

            $return->update(['amount' => Money::toTaka($refund)]);
            $locked->update([
                'refunded' => Money::toTaka(Money::toPaisa($locked->refunded) + $refund),
                'refunded_cost' => Money::toTaka(Money::toPaisa($locked->refunded_cost) + $refundCost),
            ]);

            return $return;
        });
    }
}
