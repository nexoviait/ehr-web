<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A doctor as patients see them when booking: name, photo and professional details.
 * No contact details or registration number.
 *
 * @mixin User
 */
class DoctorCardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $p = $this->doctorProfile;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'avatar_url' => $this->avatarUrl(),
            'department' => $p?->department ? new DepartmentResource($p->department) : null,
            'specialization' => $p?->specialization,
            'qualifications' => $p?->qualifications,
            'designation' => $p?->designation,
            'workplace' => $p?->workplace,
            'experience_years' => $p?->experience_years,
            'bio' => $p?->bio,
        ];
    }
}
