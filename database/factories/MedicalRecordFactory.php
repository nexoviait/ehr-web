<?php

namespace Database\Factories;

use App\Enums\RecordKind;
use App\Models\MedicalRecord;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<MedicalRecord>
 */
class MedicalRecordFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_id' => User::factory()->patient(),
            'author_id' => User::factory()->doctor(),
            'title' => fake()->sentence(4),
            'kind' => fake()->randomElement(RecordKind::cases()),
            'content' => fake()->paragraph(),
        ];
    }
}
