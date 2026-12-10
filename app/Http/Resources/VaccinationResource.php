<?php

namespace App\Http\Resources;

use App\Models\Vaccination;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Vaccination */
class VaccinationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'patient_id' => $this->patient_id,
            'vaccine' => $this->vaccine,
            'dose' => $this->dose,
            'administered_on' => $this->administered_on->format('Y-m-d'),
            'next_due_on' => $this->next_due_on?->format('Y-m-d'),
            'provider' => $this->provider,
            // "self": entered by the patient; "clinic": recorded by a clinician.
            'source' => $this->self_reported ? 'self' : 'clinic',
            'recorded_by' => $this->self_reported ? null : new PersonResource($this->whenLoaded('recorder')),
            'can_delete' => (bool) $request->user()?->can('delete', $this->resource),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
