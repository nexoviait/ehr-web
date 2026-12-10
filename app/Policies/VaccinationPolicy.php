<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\User;
use App\Models\Vaccination;

class VaccinationPolicy
{
    /** Patients may remove their own self-reported entries; whoever recorded an entry may remove it. */
    public function delete(User $user, Vaccination $vaccination): bool
    {
        if ($user->hasRole(Role::Admin)) {
            return true;
        }

        if ($vaccination->self_reported) {
            return $user->getKey() === $vaccination->patient_id;
        }

        return $vaccination->recorded_by !== null && $user->getKey() === $vaccination->recorded_by;
    }
}
