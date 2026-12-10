<?php

namespace App\Http\Resources\Pharmacy;

use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin StockMovement */
class StockMovementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $ref = $this->relationLoaded('reference') ? $this->reference : null;

        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'quantity' => $this->quantity,
            'balance_after' => $this->balance_after,
            'reason' => $this->reason,
            'note' => $this->note,
            'medicine' => $this->whenLoaded('medicine', fn () => ['id' => $this->medicine->id, 'display_name' => $this->medicine->displayName()]),
            'batch' => $this->whenLoaded('batch', fn () => $this->batch ? ['id' => $this->batch->id, 'batch_no' => $this->batch->batch_no, 'expires_on' => $this->batch->expires_on?->format('Y-m-d')] : null),
            'user' => $this->whenLoaded('user', fn () => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null),
            // What caused it, in words a person recognises: an invoice or purchase number.
            'reference' => match (true) {
                $ref instanceof Sale => ['type' => 'sale', 'id' => $ref->id, 'label' => $ref->invoice_no],
                $ref instanceof Purchase => ['type' => 'purchase', 'id' => $ref->id, 'label' => $ref->invoice_no ?: 'Purchase'],
                $ref instanceof SaleReturn => ['type' => 'return', 'id' => $ref->id, 'label' => $ref->return_no],
                default => null,
            },
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
