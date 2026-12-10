<?php

namespace App\Http\Resources\Pharmacy;

use App\Models\Medicine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Medicine */
class MedicineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // `on_hand` comes from Medicine::withStock(); otherwise count the loaded, unexpired batches.
        $onHand = (int) ($this->resource->getAttribute('on_hand')
            ?? ($this->relationLoaded('batches') ? $this->batches->reject(fn ($b) => $b->isExpired())->sum('quantity_on_hand') : 0));

        return [
            'id' => $this->id,
            'name' => $this->name,
            'generic_name' => $this->generic_name,
            'strength' => $this->strength,
            'form' => $this->form->value,
            'display_name' => $this->displayName(),
            'manufacturer' => $this->manufacturer,
            'barcode' => $this->barcode,
            'sale_price' => $this->sale_price,
            'reorder_level' => $this->reorder_level,
            'is_otc' => $this->is_otc,
            'is_active' => $this->is_active,
            'on_hand' => $onHand,
            'stock_status' => $this->stockStatus($onHand),
            'nearest_expiry' => $this->resource->getAttribute('nearest_expiry'),
            'batches' => StockBatchResource::collection($this->whenLoaded('batches')),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
