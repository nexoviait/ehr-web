<?php

namespace App\Http\Resources\Pharmacy;

use App\Models\Sale;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Sale */
class SaleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'invoice_no' => $this->invoice_no,
            'type' => $this->isDispensing() ? 'dispense' : 'walk_in',
            'prescription_id' => $this->prescription_id,
            'patient' => $this->whenLoaded('patient', fn () => $this->patient ? ['id' => $this->patient->id, 'name' => $this->patient->name] : null),
            'customer_name' => $this->customer_name,
            'customer_phone' => $this->customer_phone,
            'subtotal' => $this->subtotal,
            'discount' => $this->discount,
            'total' => $this->total,
            'cost' => $this->cost,
            'refunded' => $this->refunded,
            'net_total' => $this->netTotal(),
            'status' => $this->status(),
            // Profit on what the customer kept.
            'profit' => Money::toTaka(Money::toPaisa($this->netTotal()) - Money::toPaisa($this->netCost())),
            'payment_method' => $this->payment_method->value,
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'medicine_id' => $item->medicine_id,
                'prescription_item_id' => $item->prescription_item_id,
                'medicine_name' => $item->medicine_name,
                'batch_no' => $item->batch_no,
                'expires_on' => $item->expires_on?->format('Y-m-d'),
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'line_total' => $item->line_total,
                'returned_quantity' => $item->returned_quantity,
            ])->values()),
            'returns' => $this->whenLoaded('returns', fn () => $this->returns->map(fn ($r) => [
                'id' => $r->id,
                'return_no' => $r->return_no,
                'amount' => $r->amount,
                'reason' => $r->reason,
                'note' => $r->note,
                'restocked' => $r->restocked,
                'refund_method' => $r->refund_method->value,
                'by' => $r->creator?->name,
                'created_at' => $r->created_at?->toIso8601String(),
            ])->values()),
            'items_count' => $this->whenCounted('items'),
            'sold_by' => $this->whenLoaded('seller', fn () => $this->seller ? ['id' => $this->seller->id, 'name' => $this->seller->name] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
