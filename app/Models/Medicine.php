<?php

namespace App\Models;

use App\Enums\MedicineForm;
use App\Support\ClinicCalendar;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Query\Builder as QueryBuilder;

/** A product the pharmacy stocks. Quantities live on its batches. */
class Medicine extends Model
{
    use HasFactory, HasUuids;

    /** Batches expiring within this many days count as "expiring soon". */
    public const EXPIRING_DAYS = 90;

    protected $fillable = [
        'drug_product_id', 'name', 'generic_name', 'strength', 'form', 'manufacturer', 'barcode',
        'sale_price', 'reorder_level', 'is_otc', 'is_active',
    ];

    protected $attributes = ['form' => 'tablet', 'reorder_level' => 10, 'is_otc' => false, 'is_active' => true];

    protected function casts(): array
    {
        return [
            'form' => MedicineForm::class,
            'sale_price' => 'decimal:2',
            'reorder_level' => 'integer',
            'is_otc' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    /** "Napa 500mg Tablet" */
    public function displayName(): string
    {
        return trim(implode(' ', array_filter([$this->name, $this->strength, $this->form?->label()])));
    }

    public function batches(): HasMany
    {
        return $this->hasMany(StockBatch::class);
    }

    /** Sellable quantity: what is on the shelf and not yet expired. */
    public static function onHandSubquery(): QueryBuilder
    {
        return StockBatch::query()->sellable()
            ->selectRaw('coalesce(sum(quantity_on_hand), 0)')
            ->whereColumn('stock_batches.medicine_id', 'medicines.id')
            ->toBase();
    }

    /** Adds `on_hand` (sellable) and `nearest_expiry` columns to each row. */
    public function scopeWithStock(Builder $query): Builder
    {
        $nearest = StockBatch::query()->sellable()->selectRaw('min(expires_on)')->whereColumn('stock_batches.medicine_id', 'medicines.id')->toBase();

        return $query->select('medicines.*')
            ->selectSub(self::onHandSubquery(), 'on_hand')
            ->selectSub($nearest, 'nearest_expiry');
    }

    /**
     * Products the pharmacy has actually stocked at some point (has a batch). A catalogue copied
     * from the national list holds thousands of products never bought; those are not "out of
     * stock" and must not raise alerts.
     */
    public function scopeStocked(Builder $query): Builder
    {
        return $query->whereHas('batches');
    }

    /** At or below the reorder level (including out of stock). */
    public function scopeLowStock(Builder $query): Builder
    {
        $sub = self::onHandSubquery();

        return $query->whereRaw('('.$sub->toSql().') <= medicines.reorder_level', $sub->getBindings());
    }

    public function scopeOutOfStock(Builder $query): Builder
    {
        $sub = self::onHandSubquery();

        return $query->whereRaw('('.$sub->toSql().') = 0', $sub->getBindings());
    }

    /** Has stock on the shelf that expires within EXPIRING_DAYS. */
    public function scopeExpiringSoon(Builder $query, int $days = self::EXPIRING_DAYS): Builder
    {
        $today = ClinicCalendar::today();

        return $query->whereHas('batches', fn (Builder $b) => $b->where('quantity_on_hand', '>', 0)
            ->whereBetween('expires_on', [$today, now(config('app.clinic_timezone'))->addDays($days)->toDateString()]));
    }

    public function scopeSearch(Builder $query, string $term): Builder
    {
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';

        return $query->where(fn (Builder $q) => $q->where('name', 'like', $like)
            ->orWhere('generic_name', 'like', $like)
            ->orWhere('barcode', $term)
            ->orWhere('manufacturer', 'like', $like));
    }

    public function stockStatus(int $onHand): string
    {
        return $onHand <= 0 ? 'out' : ($onHand <= $this->reorder_level ? 'low' : 'ok');
    }
}
