<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Enums\StaffRequestStatus;
use App\Models\StaffRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StaffRequest>
 */
class StaffRequestFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory()->patient(),
            'role' => Role::Doctor,
            'credentials' => 'BMDC Reg. '.fake()->numerify('A-#####'),
            'status' => StaffRequestStatus::Pending,
        ];
    }
}
