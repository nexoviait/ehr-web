<?php

namespace App\Http\Resources;

use App\Enums\Role;
use App\Models\Prescription;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Prescription */
class PrescriptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            // The pharmacy code is shown only to the patient and the issuing doctor,
            // or when explicitly revealed (a pharmacist who typed/scanned it).
            'code' => $this->when($this->revealsCode($request), fn () => $this->code),
            'status' => $this->status->value,
            'expires_at' => $this->expires_at?->toIso8601String(),
            'is_expired' => $this->isExpired(),
            'diagnosis' => $this->diagnosis,
            'advice' => $this->advice,
            'items' => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'medication' => $item->medication,
                'dosage' => $item->dosage,
                'duration' => $item->duration,
                'instructions' => $item->instructions,
            ])->values(),
            'patient' => new PersonResource($this->whenLoaded('patient')),
            'doctor' => new PersonResource($this->whenLoaded('doctor')),
            'dispensed_by' => $this->dispensed_by ? new PersonResource($this->whenLoaded('dispenser')) : null,
            'dispensed_at' => $this->dispensed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            // The latest renewal request, so the patient's list can show "Renewal requested" etc.
            'renewal' => $this->whenLoaded('latestRenewal', fn () => $this->latestRenewal ? [
                'id' => $this->latestRenewal->id,
                'status' => $this->latestRenewal->status->value,
                'doctor_note' => $this->latestRenewal->doctor_note,
                'new_prescription_id' => $this->latestRenewal->new_prescription_id,
                'created_at' => $this->latestRenewal->created_at?->toIso8601String(),
                'decided_at' => $this->latestRenewal->decided_at?->toIso8601String(),
            ] : null),
        ];
    }

    private bool $revealCode = false;

    /** Include the code regardless of viewer (the caller already proved they hold it). */
    public function withCode(): static
    {
        $this->revealCode = true;

        return $this;
    }

    private function revealsCode(Request $request): bool
    {
        return $this->revealCode
            || in_array($request->user()?->getKey(), [$this->patient_id, $this->doctor_id], true)
            || (bool) $request->user()?->hasRole(Role::Admin);
    }
}
