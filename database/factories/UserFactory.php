<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\Profile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn () => ['email_verified_at' => null]);
    }

    /** Creates the user's profile and grants the given role. */
    public function withRole(Role $role): static
    {
        return $this->afterCreating(function (User $user) use ($role): void {
            if (! $user->profile()->exists()) {
                Profile::factory()->for($user)->create();
            }
            $user->assignRole($role);
        });
    }

    public function patient(): static
    {
        return $this->withRole(Role::Patient);
    }

    public function doctor(): static
    {
        return $this->withRole(Role::Doctor);
    }

    public function pharmacist(): static
    {
        return $this->withRole(Role::Pharmacy);
    }

    public function lab(): static
    {
        return $this->withRole(Role::Lab);
    }

    public function admin(): static
    {
        return $this->withRole(Role::Admin);
    }
}
