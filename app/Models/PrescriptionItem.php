<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One medicine line on a prescription. */
class PrescriptionItem extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = ['position', 'medication', 'dosage', 'duration', 'instructions'];

    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }
}
