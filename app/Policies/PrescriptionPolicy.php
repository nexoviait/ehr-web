<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\Prescription;
use App\Models\User;

class PrescriptionPolicy
{
    /** Finding a prescription by the code the patient presents. */
    public function lookup(User $user): bool
    {
        return $user->hasRole(Role::Pharmacy) || $user->hasRole(Role::Admin);
    }

    public function dispense(User $user): bool
    {
        return $user->hasRole(Role::Pharmacy) || $user->hasRole(Role::Admin);
    }

    /** The patient the prescription was written for asks for a renewal, or an administrator on their behalf. */
    public function requestRenewal(User $user, Prescription $prescription): bool
    {
        return $user->getKey() === $prescription->patient_id || $user->hasRole(Role::Admin);
    }
}
