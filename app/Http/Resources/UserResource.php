<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'avatar_url' => $this->avatarUrl(),
            'roles' => $this->roleNames(),
            'home' => $this->homePath(),
            'profile' => new ProfileResource($this->whenLoaded('profile')),
            'doctor_profile' => new DoctorProfileResource($this->whenLoaded('doctorProfile')),
            'is_active' => $this->disabled_at === null,
            'disabled_at' => $this->disabled_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
