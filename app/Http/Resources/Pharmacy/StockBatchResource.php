<?php

namespace App\Http\Resources\Pharmacy;

use App\Models\StockBatch;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin StockBatch */
class StockBatchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'medicine_id' => $this->medicine_id,
            'medicine' => $this->whenLoaded('medicine', fn () => ['id' => $this->medicine->id, 'display_name' => $this->medicine->displayName()]),
            'batch_no' => $this->batch_no,
            'expires_on' => $this->expires_on?->format('Y-m-d'),
            'is_expired' => $this->isExpired(),
            'quantity_received' => $this->quantity_received,
            'quantity_on_hand' => $this->quantity_on_hand,
            'unit_cost' => $this->unit_cost,
            'sale_price' => $this->sale_price,
            'received_on' => $this->received_on?->format('Y-m-d'),
        ];
    }
}
