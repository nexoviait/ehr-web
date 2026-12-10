<?php

namespace App\Policies;

use App\Models\PrescriptionRenewal;
use App\Models\User;

class PrescriptionRenewalPolicy
{
    /**
     * Only the doctor the request is addressed to decides it, and only while they still
     * care for the patient (an unassigned doctor can no longer prescribe for them).
     */
    public function decide(User $user, PrescriptionRenewal $renewal): bool
    {
        return $user->getKey() === $renewal->doctor_id
            && $user->canAccessPatient($renewal->patient_id);
    }
}
