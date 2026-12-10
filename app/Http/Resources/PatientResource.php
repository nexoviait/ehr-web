<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A patient's shared record ("Patient 360°"). Collections are included only when loaded.
 *
 * @mixin User
 */
class PatientResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'profile' => new ProfileResource($this->whenLoaded('profile')),
            'records' => MedicalRecordResource::collection($this->whenLoaded('medicalRecords')),
            'prescriptions' => PrescriptionResource::collection($this->whenLoaded('prescriptions')),
            'vaccinations' => VaccinationResource::collection($this->whenLoaded('vaccinations')),
            'test_reports' => TestReportResource::collection($this->whenLoaded('testReports')),
            'appointments' => AppointmentResource::collection($this->whenLoaded('appointments')),
        ];
    }
}
