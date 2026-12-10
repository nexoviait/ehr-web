<?php

namespace App\Actions\Pharmacy;

use App\Enums\StockMovementType;
use App\Models\Medicine;
use App\Models\Purchase;
use App\Models\StockBatch;
use App\Models\User;
use App\Support\Money;
use App\Support\StockLedger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Books a supplier delivery: one batch per line, a ledger entry for each, and the total cost. */
class ReceivePurchase
{
    /**
     * @param  array{supplier_id?: ?string, invoice_no?: ?string, purchased_on: string, notes?: ?string, items: list<array<string, mixed>>}  $data
     */
    public function handle(User $user, array $data): Purchase
    {
        return DB::transaction(function () use ($user, $data): Purchase {
            $purchase = Purchase::create([
                'supplier_id' => $data['supplier_id'] ?? null,
                'invoice_no' => $data['invoice_no'] ?? null,
                'purchased_on' => $data['purchased_on'],
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->getKey(),
            ]);

            $medicines = Medicine::query()->findMany(collect($data['items'])->pluck('medicine_id'))->keyBy('id');
            $totalPaisa = 0;

            foreach (array_values($data['items']) as $i => $line) {
                $medicine = $medicines[$line['medicine_id']];

                // A product with no price yet (e.g. imported from the drug database) takes its MRP
                // from its first delivery; without one it would sell for nothing.
                $lineMrp = Money::toPaisa($line['sale_price'] ?? 0);
                if (Money::toPaisa($medicine->sale_price) === 0) {
                    if ($lineMrp === 0) {
                        throw ValidationException::withMessages([
                            "items.{$i}.sale_price" => "Set the MRP for {$medicine->displayName()}: it has no price yet.",
                        ]);
                    }
                    $medicine->update(['sale_price' => Money::toTaka($lineMrp)]);
                }
                $batch = StockBatch::create([
                    'medicine_id' => $medicine->getKey(),
                    'purchase_id' => $purchase->getKey(),
                    'batch_no' => trim($line['batch_no']),
                    'expires_on' => $line['expires_on'],
                    'quantity_received' => $line['quantity'],
                    'quantity_on_hand' => 0,
                    'unit_cost' => Money::toTaka(Money::toPaisa($line['unit_cost'])),
                    // No MRP on the line: the batch sells at the catalogue price.
                    'sale_price' => Money::toTaka(Money::toPaisa($line['sale_price'] ?? $medicine->sale_price)),
                    'received_on' => $data['purchased_on'],
                ]);
                StockLedger::move($batch, StockMovementType::Purchase, (int) $line['quantity'], $purchase);
                $totalPaisa += Money::toPaisa($line['unit_cost']) * (int) $line['quantity'];
            }

            $purchase->update(['total_cost' => Money::toTaka($totalPaisa)]);

            return $purchase->load(['supplier', 'creator:id,name', 'batches' => fn ($q) => $q->with('medicine')->orderBy('id')]);
        });
    }
}
