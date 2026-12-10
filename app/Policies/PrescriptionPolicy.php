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
        return $user->hasRole(Role::Pharmacy);
    }

    public function dispense(User $user): bool
    {
        return $user->hasRole(Role::Pharmacy);
    }

    /** Only the patient the prescription was written for can ask for it to be renewed. */
    public function requestRenewal(User $user, Prescription $prescription): bool
    {
        return $user->getKey() === $prescription->patient_id;
    }
}
