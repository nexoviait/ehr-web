<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\Vaccination;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Vaccination>
 */
class VaccinationFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_id' => User::factory()->patient(),
            'vaccine' => fake()->randomElement(['BCG', 'Hepatitis B', 'COVID-19 (Pfizer)', 'Tetanus']),
            'administered_on' => fake()->date('Y-m-d'),
            'provider' => 'Demo Clinic',
        ];
    }
}
