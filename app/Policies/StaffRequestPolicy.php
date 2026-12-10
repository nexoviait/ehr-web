<?php

namespace App\Policies;

use App\Enums\Role;
use App\Models\StaffRequest;
use App\Models\User;

class StaffRequestPolicy
{
    public function review(User $user, StaffRequest $request): bool
    {
        return $user->hasRole(Role::Admin);
    }
}
