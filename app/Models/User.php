<?php

namespace App\Models;

use App\Enums\Role;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasUuids, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
    ];

    protected $hidden = [
        'avatar_path',
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'disabled_at' => 'datetime',
            'deleted_at' => 'datetime',
        ];
    }

    // ---------------------------------------------------------------- Relations

    public function profile(): HasOne
    {
        return $this->hasOne(Profile::class);
    }

    /** Professional details (doctors only). */
    public function doctorProfile(): HasOne
    {
        return $this->hasOne(DoctorProfile::class);
    }

    /** Weekly consultation pattern (doctors only). */
    public function schedules(): HasMany
    {
        return $this->hasMany(DoctorSchedule::class, 'doctor_id');
    }

    public function timeOff(): HasMany
    {
        return $this->hasMany(DoctorTimeOff::class, 'doctor_id');
    }

    public function roles(): HasMany
    {
        return $this->hasMany(UserRole::class);
    }

    /** Patients under this doctor's care. */
    public function assignedPatients(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'care_assignments', 'doctor_id', 'patient_id')->withTimestamps();
    }

    /** Doctors caring for this patient. */
    public function assignedDoctors(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'care_assignments', 'patient_id', 'doctor_id')->withTimestamps();
    }

    public function staffRequests(): HasMany
    {
        return $this->hasMany(StaffRequest::class);
    }

    // ------------------------------------------------- Patient-side medical data

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class, 'patient_id');
    }

    public function medicalRecords(): HasMany
    {
        return $this->hasMany(MedicalRecord::class, 'patient_id');
    }

    public function prescriptions(): HasMany
    {
        return $this->hasMany(Prescription::class, 'patient_id');
    }

    public function vaccinations(): HasMany
    {
        return $this->hasMany(Vaccination::class, 'patient_id');
    }

    public function testReports(): HasMany
    {
        return $this->hasMany(TestReport::class, 'patient_id');
    }

    // ---------------------------------------------------------------- Roles

    public function hasRole(Role $role): bool
    {
        return in_array($role->value, $this->roleNames(), true);
    }

    /** @return list<string> */
    /** Role names in a fixed order (staff roles first), whatever order they were granted in. */
    public function roleNames(): array
    {
        $order = array_flip(['admin', 'doctor', 'pharmacy', 'lab', 'patient']);

        return $this->roles->pluck('role')->map(fn (Role $r) => $r->value)->sortBy(fn (string $r) => $order[$r] ?? 99)->values()->all();
    }

    public function isActive(): bool
    {
        return $this->disabled_at === null;
    }

    public function assignRole(Role $role): void
    {
        $this->roles()->firstOrCreate(['role' => $role]);
        $this->unsetRelation('roles');
    }

    /** Everything the user's own account view needs (doctors also get their professional profile). */
    public function loadAccount(): static
    {
        $this->load('profile', 'roles');
        if ($this->hasRole(Role::Doctor)) {
            $this->load('doctorProfile.department');
        }

        return $this;
    }

    /** Signed-in-only URL of the profile photo; changes whenever the photo changes. */
    public function avatarUrl(): ?string
    {
        return $this->avatar_path
            ? route('api.v1.users.avatar', ['user' => $this->getKey(), 'v' => substr(md5($this->avatar_path), 0, 10)])
            : null;
    }

    public function homePath(): string
    {
        return Role::homeFor($this->roleNames());
    }

    public function scopeWithRole(Builder $query, Role $role): Builder
    {
        return $query->whereHas('roles', fn (Builder $q) => $q->where('role', $role));
    }

    // ---------------------------------------------------------------- Access

    /**
     * Whether this user may read a patient's medical data:
     * the patient themself, an administrator, or a doctor with a care assignment.
     */
    public function canAccessPatient(User|string $patient): bool
    {
        $patientId = $patient instanceof User ? $patient->getKey() : $patient;

        if ($this->getKey() === $patientId || $this->hasRole(Role::Admin)) {
            return true;
        }

        return $this->hasRole(Role::Doctor)
            && CareAssignment::query()
                ->where('doctor_id', $this->getKey())
                ->where('patient_id', $patientId)
                ->exists();
    }
}
