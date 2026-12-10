<?php

namespace App\Models;

use App\Enums\StockMovementType;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** One line of the stock ledger. Written only by App\Support\StockLedger; never edited. */
class StockMovement extends Model
{
    use HasUuids;

    /** Why stock was adjusted by hand. */
    public const REASONS = ['damaged', 'expired', 'count', 'return', 'other'];

    protected $fillable = [
        'medicine_id', 'stock_batch_id', 'type', 'quantity', 'balance_after', 'reason', 'note',
        'reference_type', 'reference_id', 'user_id',
    ];

    protected function casts(): array
    {
        return ['type' => StockMovementType::class, 'quantity' => 'integer', 'balance_after' => 'integer'];
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class);
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(StockBatch::class, 'stock_batch_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reference(): MorphTo
    {
        return $this->morphTo();
    }
}
