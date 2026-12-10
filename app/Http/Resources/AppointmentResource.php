<?php

namespace App\Http\Resources;

use App\Models\Appointment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Appointment */
class AppointmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'reason' => $this->reason,
            'scheduled_at' => $this->scheduled_at->toIso8601String(),
            'patient' => new PersonResource($this->whenLoaded('patient')),
            'doctor' => new PersonResource($this->whenLoaded('doctor')),
            'can_cancel' => ! $this->status->isClosed(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
