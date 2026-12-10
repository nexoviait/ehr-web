<?php

namespace App\Actions\Pharmacy;

use App\Enums\PaymentMethod;
use App\Enums\StockMovementType;
use App\Models\Medicine;
use App\Models\Prescription;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockBatch;
use App\Models\User;
use App\Support\Money;
use App\Support\StockLedger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Bills medicines and takes them off the shelf. Prices come from the batches (MRP), never from the
 * client. Each line is filled first-expiry-first-out and may span batches; expired stock is never
 * used. All or nothing: if any line can't be filled, nothing is sold.
 */
class CreateSale
{
    /**
     * @param  list<array{medicine_id: string, quantity: int, prescription_item_id?: ?string}>  $lines
     * @param  array{name?: ?string, phone?: ?string}  $customer
     */
    public function handle(
        User $seller,
        array $lines,
        PaymentMethod $payment,
        string|int|float|null $discount = 0,
        ?Prescription $prescription = null,
        array $customer = [],
    ): Sale {
        return DB::transaction(function () use ($seller, $lines, $payment, $discount, $prescription, $customer): Sale {
            $type = $prescription ? StockMovementType::Dispense : StockMovementType::Sale;
            $medicines = Medicine::query()->findMany(collect($lines)->pluck('medicine_id'))->keyBy('id');

            $sale = Sale::create([
                'prescription_id' => $prescription?->getKey(),
                'patient_id' => $prescription?->patient_id,
                'customer_name' => $customer['name'] ?? null,
                'customer_phone' => $customer['phone'] ?? null,
                'subtotal' => 0, 'discount' => 0, 'total' => 0, 'cost' => 0,
                'payment_method' => $payment,
                'sold_by' => $seller->getKey(),
            ]);

            $subtotal = 0;
            $cost = 0;
            foreach (array_values($lines) as $i => $line) {
                /** @var Medicine $medicine */
                $medicine = $medicines[$line['medicine_id']];
                $wanted = (int) $line['quantity'];

                if (! $prescription && ! $medicine->is_otc) {
                    throw ValidationException::withMessages([
                        "items.{$i}.medicine_id" => "{$medicine->displayName()} needs a prescription. Use Dispense with the patient's prescription code.",
                    ]);
                }

                $batches = StockBatch::query()->where('medicine_id', $medicine->getKey())->sellable()->fefo()->lockForUpdate()->get();
                $available = (int) $batches->sum('quantity_on_hand');
                if ($available < $wanted) {
                    throw ValidationException::withMessages([
                        "items.{$i}.quantity" => "Only {$available} of {$medicine->displayName()} in stock.",
                    ]);
                }

                foreach ($batches as $batch) {
                    if ($wanted === 0) {
                        break;
                    }
                    $take = min($wanted, $batch->quantity_on_hand);
                    $price = Money::toPaisa($batch->sale_price);
                    $unitCost = Money::toPaisa($batch->unit_cost);

                    SaleItem::create([
                        'sale_id' => $sale->getKey(),
                        'medicine_id' => $medicine->getKey(),
                        'stock_batch_id' => $batch->getKey(),
                        'prescription_item_id' => $line['prescription_item_id'] ?? null,
                        'medicine_name' => $medicine->displayName(),
                        'batch_no' => $batch->batch_no,
                        'expires_on' => $batch->expires_on,
                        'quantity' => $take,
                        'unit_price' => Money::toTaka($price),
                        'unit_cost' => Money::toTaka($unitCost),
                        'line_total' => Money::toTaka($price * $take),
                    ]);
                    StockLedger::move($batch, $type, -$take, $sale, errorField: "items.{$i}.quantity");

                    $subtotal += $price * $take;
                    $cost += $unitCost * $take;
                    $wanted -= $take;
                }
            }

            $off = Money::toPaisa($discount);
            if ($off > $subtotal) {
                throw ValidationException::withMessages(['discount' => 'The discount cannot be more than the bill (৳'.Money::toTaka($subtotal).').']);
            }

            $sale->update([
                'subtotal' => Money::toTaka($subtotal),
                'discount' => Money::toTaka($off),
                'total' => Money::toTaka($subtotal - $off),
                'cost' => Money::toTaka($cost),
            ]);

            return $sale->load(Sale::RESPONSE_RELATIONS);
        });
    }
}
