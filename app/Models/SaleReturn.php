<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Medicines brought back after a sale, and the refund given for them. */
class SaleReturn extends Model
{
    use HasUuids;

    /** Why it came back. Only goods still fit to sell go back on the shelf. */
    public const REASONS = [
        'changed_mind' => ['Customer changed mind', true],
        'wrong_item' => ['Wrong item given', true],
        'damaged' => ['Damaged / opened', false],
        'expired' => ['Expired or near expiry', false],
        'adverse_reaction' => ['Adverse reaction', false],
        'other' => ['Other', true],
    ];

    private const NO_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    protected $fillable = ['sale_id', 'return_no', 'amount', 'reason', 'note', 'restocked', 'refund_method', 'created_by'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'restocked' => 'boolean', 'refund_method' => PaymentMethod::class];
    }

    protected static function booted(): void
    {
        static::creating(function (SaleReturn $return): void {
            do {
                $suffix = '';
                for ($i = 0; $i < 5; $i++) {
                    $suffix .= self::NO_ALPHABET[random_int(0, strlen(self::NO_ALPHABET) - 1)];
                }
                $no = 'RET-'.now()->format('ymd').'-'.$suffix;
            } while (self::query()->where('return_no', $no)->exists());
            $return->return_no ??= $no;
        });
    }

    public static function restocks(string $reason): bool
    {
        return self::REASONS[$reason][1] ?? false;
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleReturnItem::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
