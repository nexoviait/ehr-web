<?php

namespace App\Http\Resources;

use App\Models\Profile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Profile */
class ProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'phone' => $this->phone,
            'date_of_birth' => $this->date_of_birth?->format('Y-m-d'),
            'gender' => $this->gender,
            'blood_group' => $this->blood_group,
            'allergies' => $this->allergies ?? '',
            'address' => $this->address ?? '',
            'nid_number' => $this->nid_number,
            'emergency_contact_name' => $this->emergency_contact_name,
            'emergency_contact_phone' => $this->emergency_contact_phone,
            'height_cm' => $this->height_cm,
            'weight_kg' => $this->weight_kg,
            'occupation' => $this->occupation,
            'marital_status' => $this->marital_status,
            'chronic_conditions' => $this->chronic_conditions ?? '',
            'current_medications' => $this->current_medications ?? '',
        ];
    }
}
