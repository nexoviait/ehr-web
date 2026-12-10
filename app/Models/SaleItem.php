<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One line of a bill, taken from one batch. Name, batch and prices are snapshots. */
class SaleItem extends Model
{
    use HasUuids;

    protected $fillable = [
        'sale_id', 'medicine_id', 'stock_batch_id', 'prescription_item_id', 'medicine_name', 'batch_no', 'expires_on',
        'quantity', 'unit_price', 'unit_cost', 'line_total', 'returned_quantity', 'returned_amount',
    ];

    protected function casts(): array
    {
        return [
            'expires_on' => 'date:Y-m-d',
            'quantity' => 'integer',
            'unit_price' => 'decimal:2',
            'unit_cost' => 'decimal:2',
            'line_total' => 'decimal:2',
            'returned_quantity' => 'integer',
            'returned_amount' => 'decimal:2',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class);
    }
}
