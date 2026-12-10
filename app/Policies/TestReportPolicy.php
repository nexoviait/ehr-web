<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\TestReport;
use App\Models\User;

class TestReportPolicy
{
    /**
     * Anyone who may read the patient's record, plus the lab technician who entered this report
     * (the lab sees the reports it produced, not the rest of the patient's history).
     */
    public function view(User $user, TestReport $report): bool
    {
        $isUploader = $user->getKey() === $report->uploaded_by && ($user->hasRole(Role::Lab) || $user->hasRole(Role::Admin));

        return $isUploader || $user->canAccessPatient($report->patient_id);
    }
}
