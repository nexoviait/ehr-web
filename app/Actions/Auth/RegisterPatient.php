<?php

namespace App\Actions\Auth;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Public sign-up: every new account starts as a patient.
 * Staff roles are only granted through an approved staff request.
 */
class RegisterPatient
{
    /** @param array{name: string, email: string, password: string} $data */
    public function handle(array $data): User
    {
        return DB::transaction(function () use ($data): User {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
            ]);

            $user->profile()->create();
            $user->assignRole(Role::Patient);

            return $user->load('profile', 'roles');
        });
    }
}
