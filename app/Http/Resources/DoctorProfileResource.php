<?php

namespace App\Http\Resources;

use App\Models\DoctorProfile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A doctor's own professional profile (includes the registration number, which the
 * public directory leaves out).
 *
 * @mixin DoctorProfile
 */
class DoctorProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'department' => $this->department ? new DepartmentResource($this->department) : null,
            'specialization' => $this->specialization,
            'qualifications' => $this->qualifications,
            'designation' => $this->designation,
            'workplace' => $this->workplace,
            'experience_years' => $this->experience_years,
            'bmdc_number' => $this->bmdc_number,
            'bio' => $this->bio,
        ];
    }
}
