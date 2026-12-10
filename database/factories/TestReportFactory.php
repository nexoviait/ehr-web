<?php

namespace Database\Factories;

use App\Models\TestReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TestReport>
 */
class TestReportFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_id' => User::factory()->patient(),
            'uploaded_by' => User::factory()->doctor(),
            'test_name' => fake()->randomElement(['Complete Blood Count', 'Chest X-ray', 'Lipid Profile', 'Ultrasound Abdomen']),
            'reported_on' => now()->subDays(fake()->numberBetween(0, 30))->toDateString(),
            'result_text' => 'Within normal limits.',
        ];
    }
}
