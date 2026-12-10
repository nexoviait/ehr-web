<?php

namespace App\Models;

use App\Enums\MedicineForm;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/**
 * A medicine registered in Bangladesh, from the national reference dataset. Read-only in the
 * app; refreshed by `php artisan drugs:import`.
 */
class DrugProduct extends Model
{
    use HasUuids;

    /** CC BY 4.0 requires credit wherever the data is shown. */
    public const ATTRIBUTION = 'Drug data: Rahman & Khan (2024), "Medicinal Products in Bangladesh", Mendeley Data, doi:10.17632/zhtvkny53n.1, CC BY 4.0 (normalised).';

    protected $fillable = ['brand_name', 'generic_name', 'strength', 'dosage_form', 'form', 'manufacturer', 'source', 'fingerprint'];

    protected function casts(): array
    {
        return ['form' => MedicineForm::class];
    }

    /** "Napa 500 mg Tablet" */
    public function displayName(): string
    {
        return trim(implode(' ', array_filter([$this->brand_name, $this->strength, $this->dosage_form])));
    }

    public static function fingerprint(string $brand, string $dosageForm, ?string $strength, string $maker): string
    {
        $norm = fn (?string $s) => preg_replace('/\s+/', '', mb_strtolower((string) $s));

        return sha1(implode('|', [$norm($brand), $norm($dosageForm), $norm($strength), $norm($maker)]));
    }
}
