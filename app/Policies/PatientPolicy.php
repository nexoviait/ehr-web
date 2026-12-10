<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\User;

/**
 * Access to a patient's medical data. The policy's subject is the patient (a User).
 */
class PatientPolicy
{
    /** Doctors list their care panel; administrators list everyone. */
    public function viewAny(User $user): bool
    {
        return $user->hasRole(Role::Doctor) || $user->hasRole(Role::Admin);
    }

    public function view(User $user, User $patient): bool
    {
        return $user->canAccessPatient($patient);
    }

    /**
     * Test reports come from the lab (any patient, since tests are ordered from anywhere), from
     * administrators, or from the patient's own doctors. Reports are only ever filed on patients.
     */
    public function writeTestReport(User $user, User $patient): bool
    {
        if (! $patient->hasRole(Role::Patient)) {
            return false;
        }

        return $user->hasRole(Role::Lab) || $user->hasRole(Role::Admin) || $this->writeClinical($user, $patient);
    }

    /** Doctors caring for the patient, administrators, and the patient themself (their entries are marked self-reported). */
    public function addVaccination(User $user, User $patient): bool
    {
        return $this->writeClinical($user, $patient) || ($user->is($patient) && $patient->hasRole(Role::Patient));
    }

    /**
     * Clinical writes (records, vaccinations, prescriptions): the patient's doctors, and
     * administrators for any patient account (recorded under the administrator's own name).
     */
    public function writeClinical(User $user, User $patient): bool
    {
        if ($user->hasRole(Role::Admin)) {
            return $patient->hasRole(Role::Patient);
        }

        return $user->hasRole(Role::Doctor) && $user->canAccessPatient($patient);
    }
}
