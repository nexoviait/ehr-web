<?php

namespace App\Http\Resources;

use App\Models\AccessLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin AccessLog */
class AccessLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'action' => $this->action,
            'entity' => $this->entity,
            'entity_id' => $this->entity_id,
            'actor' => $this->actor ? new PersonResource($this->actor) : null,
            'patient' => $this->patient ? new PersonResource($this->patient) : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
