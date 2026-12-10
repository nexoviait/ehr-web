<?php

namespace App\Policies;

use App\Enums\AppointmentStatus;
use App\Enums\Role;
use App\Models\Appointment;
use App\Models\User;

class AppointmentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(Role::Patient) || $user->hasRole(Role::Doctor) || $user->hasRole(Role::Admin);
    }

    public function view(User $user, Appointment $appointment): bool
    {
        return $this->isParticipant($user, $appointment) || $user->hasRole(Role::Admin);
    }

    /** Patients book for themselves. */
    public function create(User $user): bool
    {
        return $user->hasRole(Role::Patient);
    }

    /** Administrators book on a patient's behalf (e.g. at the front desk). */
    public function createFor(User $user): bool
    {
        return $user->hasRole(Role::Admin);
    }

    /** Patients may only cancel; the doctor and administrators manage the rest. */
    public function updateStatus(User $user, Appointment $appointment, AppointmentStatus $to): bool
    {
        if ($user->hasRole(Role::Admin) || $user->getKey() === $appointment->doctor_id) {
            return true;
        }

        return $user->getKey() === $appointment->patient_id && $to === AppointmentStatus::Cancelled;
    }

    private function isParticipant(User $user, Appointment $appointment): bool
    {
        return in_array($user->getKey(), [$appointment->patient_id, $appointment->doctor_id], true);
    }
}
