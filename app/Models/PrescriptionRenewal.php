<?php

namespace App\Models;

use App\Enums\RenewalStatus;
use App\Observers\AuditObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A patient's request that the issuing doctor renew an expired or used-up prescription. */
#[ObservedBy(AuditObserver::class)]
class PrescriptionRenewal extends Model
{
    use HasUuids;

    protected $fillable = [
        'prescription_id', 'patient_id', 'doctor_id', 'status',
        'patient_note', 'doctor_note', 'new_prescription_id', 'decided_at',
    ];

    protected $attributes = ['status' => 'pending'];

    /** What an API response about a renewal needs loaded. */
    public const RESPONSE_RELATIONS = [
        'prescription.doctor:id,name',
        'prescription.patient:id,name',
        'patient:id,name',
        'doctor:id,name',
        // Who issued the renewed prescription (the doctor, or an administrator standing in).
        'newPrescription.doctor:id,name',
    ];

    protected function casts(): array
    {
        return [
            'status' => RenewalStatus::class,
            'decided_at' => 'immutable_datetime',
        ];
    }

    public function isPending(): bool
    {
        return $this->status === RenewalStatus::Pending;
    }

    public function scopePending(Builder $query): Builder
    {
        return $query->where('status', RenewalStatus::Pending);
    }

    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }

    public function newPrescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class, 'new_prescription_id');
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }
}
