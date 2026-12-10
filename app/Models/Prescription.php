<?php

namespace App\Models;

use App\Enums\PrescriptionStatus;
use App\Observers\AuditObserver;
use App\Support\Validity;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;

#[ObservedBy(AuditObserver::class)]
class Prescription extends Model
{
    use HasFactory, HasUuids;

    /** Unambiguous characters for pharmacy codes (no 0/O, 1/I). */
    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    private const CODE_PREFIX = 'RX-';

    protected $fillable = [
        'patient_id', 'doctor_id', 'diagnosis', 'advice',
        'status', 'dispensed_by', 'dispensed_at',
    ];

    /** The medicines are part of the prescription itself, so they always come with it. */
    protected $with = ['items'];

    /** The pharmacy code works like a token: it only leaves the API on purpose. */
    protected $hidden = ['code'];

    protected $attributes = ['status' => 'issued'];

    protected function casts(): array
    {
        return [
            'status' => PrescriptionStatus::class,
            'dispensed_at' => 'immutable_datetime',
            'expires_at' => 'immutable_datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Prescription $prescription): void {
            $prescription->code ??= self::generateCode();
            $prescription->expires_at ??= Validity::expiresAt(now());
        });
    }

    public static function generateCode(): string
    {
        do {
            $code = self::CODE_PREFIX;
            for ($i = 0; $i < 6; $i++) {
                $code .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
            }
        } while (self::query()->where('code', $code)->exists());

        return $code;
    }

    /**
     * Accepts how codes actually get typed or scanned: "RX-7K3P9Q", "rx-7k3p9q",
     * "RX7K3P9Q", "7K3P9Q", "7K3-P9Q", with stray spaces. Anything else matches nothing.
     */
    public static function findByCode(string $input): ?self
    {
        $chars = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $input));
        if (strlen($chars) === 8 && str_starts_with($chars, 'RX')) {
            $chars = substr($chars, 2);
        }

        if (strlen($chars) !== 6) {
            return null;
        }

        return self::query()->where('code', self::CODE_PREFIX.$chars)->first();
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function scopeValid(Builder $query): Builder
    {
        return $query->where('expires_at', '>=', now());
    }

    public function scopeExpired(Builder $query): Builder
    {
        return $query->where('expires_at', '<', now());
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    public function dispenser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dispensed_by');
    }

    /**
     * Writes a new prescription slip and its medicine lines together.
     *
     * @param  list<array{medication: string, dosage: string, duration: string, instructions?: ?string}>  $items
     */
    public static function issue(string $patientId, string $doctorId, array $items, ?string $diagnosis = null, ?string $advice = null): self
    {
        return DB::transaction(function () use ($patientId, $doctorId, $items, $diagnosis, $advice): self {
            $prescription = self::create([
                'patient_id' => $patientId,
                'doctor_id' => $doctorId,
                'diagnosis' => filled($diagnosis) ? $diagnosis : null,
                'advice' => filled($advice) ? $advice : null,
                'status' => PrescriptionStatus::Issued,
            ]);

            $prescription->items()->createMany(array_map(fn (array $item, int $i) => [
                'position' => $i,
                'medication' => $item['medication'],
                'dosage' => $item['dosage'],
                'duration' => $item['duration'],
                'instructions' => filled($item['instructions'] ?? null) ? $item['instructions'] : null,
            ], array_values($items), array_keys(array_values($items))));

            return $prescription->load('items');
        });
    }

    public function items(): HasMany
    {
        return $this->hasMany(PrescriptionItem::class)->orderBy('position');
    }

    /** The pharmacy bill for this prescription, once dispensed with billing. */
    public function sale(): HasOne
    {
        return $this->hasOne(Sale::class);
    }

    public function renewals(): HasMany
    {
        return $this->hasMany(PrescriptionRenewal::class);
    }

    /** The most recent renewal request (UUIDv7 keys sort by creation time). */
    public function latestRenewal(): HasOne
    {
        return $this->hasOne(PrescriptionRenewal::class)->latestOfMany();
    }

    /** Expired or already dispensed: the patient has nothing left to collect on it. */
    public function isRenewable(): bool
    {
        return $this->isExpired() || $this->status === PrescriptionStatus::Dispensed;
    }
}
