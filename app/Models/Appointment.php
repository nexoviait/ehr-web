<?php

namespace App\Models;

use App\Enums\AppointmentStatus;
use App\Enums\Role;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Appointment extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = ['patient_id', 'doctor_id', 'scheduled_at', 'reason', 'status'];

    protected $attributes = ['status' => 'requested'];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'immutable_datetime',
            'status' => AppointmentStatus::class,
        ];
    }

    /**
     * Always store the instant in UTC. A Carbon value carrying another time zone (e.g.
     * clinic time) would otherwise be saved by its wall-clock digits and shift the visit.
     */
    protected function scheduledAt(): Attribute
    {
        return Attribute::make(
            set: fn ($value) => $value === null ? null : $this->fromDateTime(CarbonImmutable::parse($value)->utc()),
        );
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'doctor_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->whereIn('status', AppointmentStatus::active());
    }

    /** Appointments visible to the given user (participant or admin). */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if ($user->hasRole(Role::Admin)) {
            return $query;
        }

        return $query->where(fn (Builder $q) => $q
            ->where('patient_id', $user->getKey())
            ->orWhere('doctor_id', $user->getKey()));
    }
}
