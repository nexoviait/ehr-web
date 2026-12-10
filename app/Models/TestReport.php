<?php

namespace App\Models;

use App\Enums\BodyPart;
use App\Observers\AuditObserver;
use App\Support\Validity;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[ObservedBy(AuditObserver::class)]
class TestReport extends Model
{
    use HasFactory, HasUuids;

    /** Files live on the private disk and are only streamed through an authorised endpoint. */
    public const DISK = 'local';

    protected $fillable = [
        'patient_id', 'uploaded_by', 'referred_by', 'test_name', 'specimen', 'reported_on', 'body_part', 'result_text', 'notes',
        'file_path', 'file_name', 'mime_type', 'file_size',
    ];

    /** Unambiguous characters for report numbers (no 0/O, 1/I). */
    private const NO_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    protected $hidden = ['file_path'];

    /** What an API response about a report needs loaded. */
    public const RESPONSE_RELATIONS = ['uploader:id,name', 'referrer:id,name', 'results'];

    protected function casts(): array
    {
        return [
            'reported_on' => 'date:Y-m-d',
            'body_part' => BodyPart::class,
            'file_size' => 'integer',
            'expires_at' => 'immutable_datetime',
        ];
    }

    protected static function booted(): void
    {
        // Validity runs from the test date, so a late upload doesn't extend it.
        static::creating(function (TestReport $report): void {
            $report->report_no ??= self::generateReportNo();
        });

        static::saving(function (TestReport $report): void {
            if ($report->isDirty('reported_on') || $report->expires_at === null) {
                $report->expires_at = Validity::expiresAtForDate($report->reported_on->format('Y-m-d'));
            }
        });
    }

    /** "TR-261128-7K3P9": the date it was entered, then a short random suffix. */
    public static function generateReportNo(): string
    {
        do {
            $suffix = '';
            for ($i = 0; $i < 5; $i++) {
                $suffix .= self::NO_ALPHABET[random_int(0, strlen(self::NO_ALPHABET) - 1)];
            }
            $no = 'TR-'.now()->format('ymd').'-'.$suffix;
        } while (self::query()->where('report_no', $no)->exists());

        return $no;
    }

    /**
     * Writes the measured values in the order given; flags are derived on save.
     *
     * @param  list<array{parameter: string, value: string, unit?: ?string, reference_range?: ?string}>  $rows
     */
    public function saveResults(array $rows): void
    {
        $this->results()->createMany(array_map(fn (array $row, int $i) => [
            'position' => $i,
            'parameter' => trim($row['parameter']),
            'value' => trim($row['value']),
            'unit' => filled($row['unit'] ?? null) ? trim($row['unit']) : null,
            'reference_range' => filled($row['reference_range'] ?? null) ? trim($row['reference_range']) : null,
        ], array_values($rows), array_keys(array_values($rows))));
    }

    public function hasFile(): bool
    {
        return $this->file_path !== null;
    }

    public function isExpired(): bool
    {
        return $this->expires_at->isPast();
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    /** The doctor who ordered the test, if any. */
    public function referrer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'referred_by');
    }

    public function results(): HasMany
    {
        return $this->hasMany(TestReportResult::class)->orderBy('position');
    }
}
