<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Stock received from a supplier; each line becomes a batch. */
class Purchase extends Model
{
    use HasUuids;

    protected $fillable = ['supplier_id', 'invoice_no', 'purchased_on', 'total_cost', 'notes', 'created_by'];

    protected function casts(): array
    {
        return ['purchased_on' => 'date:Y-m-d', 'total_cost' => 'decimal:2'];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function batches(): HasMany
    {
        return $this->hasMany(StockBatch::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
