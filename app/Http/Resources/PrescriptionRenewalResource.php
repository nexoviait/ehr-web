<?php

namespace App\Http\Resources;

use App\Models\PrescriptionRenewal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PrescriptionRenewal */
class PrescriptionRenewalResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'patient_note' => $this->patient_note,
            'doctor_note' => $this->doctor_note,
            'decided_at' => $this->decided_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'prescription' => new PrescriptionResource($this->whenLoaded('prescription')),
            'new_prescription' => new PrescriptionResource($this->whenLoaded('newPrescription')),
            'patient' => new PersonResource($this->whenLoaded('patient')),
            'doctor' => new PersonResource($this->whenLoaded('doctor')),
        ];
    }
}
