<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Support\Money;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A pharmacy bill: medicines handed over against a prescription, or sold over the counter. */
class Sale extends Model
{
    use HasUuids;

    private const NO_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    /** What an API response or receipt about a sale needs loaded. */
    public const RESPONSE_RELATIONS = ['items', 'seller:id,name', 'patient:id,name', 'returns.creator:id,name'];

    protected $fillable = [
        'invoice_no', 'prescription_id', 'patient_id', 'customer_name', 'customer_phone',
        'subtotal', 'discount', 'total', 'cost', 'refunded', 'refunded_cost', 'payment_method', 'sold_by',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
            'cost' => 'decimal:2',
            'refunded' => 'decimal:2',
            'refunded_cost' => 'decimal:2',
            'payment_method' => PaymentMethod::class,
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Sale $sale): void {
            $sale->invoice_no ??= self::generateInvoiceNo();
        });
    }

    /** "INV-261128-7K3P9" */
    public static function generateInvoiceNo(): string
    {
        do {
            $suffix = '';
            for ($i = 0; $i < 5; $i++) {
                $suffix .= self::NO_ALPHABET[random_int(0, strlen(self::NO_ALPHABET) - 1)];
            }
            $no = 'INV-'.now()->format('ymd').'-'.$suffix;
        } while (self::query()->where('invoice_no', $no)->exists());

        return $no;
    }

    /** completed, partially_returned or returned */
    public function status(): string
    {
        $refunded = Money::toPaisa($this->refunded);

        return $refunded === 0 ? 'completed' : ($refunded >= Money::toPaisa($this->total) ? 'returned' : 'partially_returned');
    }

    /** What the customer finally paid: the bill less any refunds. */
    public function netTotal(): string
    {
        return Money::toTaka(Money::toPaisa($this->total) - Money::toPaisa($this->refunded));
    }

    public function netCost(): string
    {
        return Money::toTaka(Money::toPaisa($this->cost) - Money::toPaisa($this->refunded_cost));
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SaleReturn::class)->latest('id');
    }

    public function isDispensing(): bool
    {
        return $this->prescription_id !== null;
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sold_by');
    }
}
