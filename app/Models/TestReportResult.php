<?php

namespace App\Models;

use App\Support\ReferenceRange;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One measured value on a lab report, e.g. Haemoglobin 10.2 g/dL (13 - 17), flagged low. */
class TestReportResult extends Model
{
    use HasUuids;

    protected $fillable = ['position', 'parameter', 'value', 'unit', 'reference_range'];

    protected static function booted(): void
    {
        // The flag is always derived, never typed, so it can't disagree with the numbers.
        static::saving(function (TestReportResult $result): void {
            $result->flag = ReferenceRange::flag($result->value, $result->reference_range);
        });
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(TestReport::class, 'test_report_id');
    }
}
