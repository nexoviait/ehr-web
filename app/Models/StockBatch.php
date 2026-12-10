<?php

namespace App\Models;

use App\Support\ClinicCalendar;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One delivery of one medicine: its batch number, expiry, cost, price and what is left. */
class StockBatch extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'medicine_id', 'purchase_id', 'batch_no', 'expires_on', 'quantity_received', 'quantity_on_hand',
        'unit_cost', 'sale_price', 'received_on',
    ];

    protected function casts(): array
    {
        return [
            'expires_on' => 'date:Y-m-d',
            'received_on' => 'date:Y-m-d',
            'quantity_received' => 'integer',
            'quantity_on_hand' => 'integer',
            'unit_cost' => 'decimal:2',
            'sale_price' => 'decimal:2',
        ];
    }

    public function isExpired(): bool
    {
        return $this->expires_on !== null && $this->expires_on->format('Y-m-d') < ClinicCalendar::today();
    }

    /** In stock and not expired (no expiry recorded counts as sellable). */
    public function scopeSellable(Builder $query): Builder
    {
        return $query->where('quantity_on_hand', '>', 0)
            ->where(fn (Builder $q) => $q->whereNull('expires_on')->orWhere('expires_on', '>=', ClinicCalendar::today()));
    }

    /** First expiry first out; batches without an expiry go last. */
    public function scopeFefo(Builder $query): Builder
    {
        return $query->orderByRaw('case when expires_on is null then 1 else 0 end')->orderBy('expires_on')->orderBy('id');
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class);
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class);
    }
}
