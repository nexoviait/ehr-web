<?php

namespace App\Http\Resources\Pharmacy;

use App\Models\Purchase;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Purchase */
class PurchaseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'supplier' => $this->whenLoaded('supplier', fn () => $this->supplier ? ['id' => $this->supplier->id, 'name' => $this->supplier->name] : null),
            'invoice_no' => $this->invoice_no,
            'purchased_on' => $this->purchased_on->format('Y-m-d'),
            'total_cost' => $this->total_cost,
            'notes' => $this->notes,
            'items' => StockBatchResource::collection($this->whenLoaded('batches')),
            'items_count' => $this->whenCounted('batches'),
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator ? ['id' => $this->creator->id, 'name' => $this->creator->name] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
