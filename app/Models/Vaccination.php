<?php

namespace App\Models;

use App\Observers\AuditObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[ObservedBy(AuditObserver::class)]
class Vaccination extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = ['patient_id', 'recorded_by', 'vaccine', 'dose', 'administered_on', 'next_due_on', 'provider', 'self_reported'];

    protected function casts(): array
    {
        return ['administered_on' => 'date:Y-m-d', 'next_due_on' => 'date:Y-m-d', 'self_reported' => 'boolean'];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
