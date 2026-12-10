<?php

namespace Database\Factories;

use App\Models\Medicine;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Medicine>
 */
class MedicineFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->bothify('Med-####'),
            'generic_name' => fake()->randomElement(['Paracetamol', 'Omeprazole', 'Cetirizine', 'Metformin']),
            'strength' => fake()->randomElement(['10mg', '20mg', '500mg']),
            'form' => 'tablet',
            'sale_price' => '2.00',
            'reorder_level' => 10,
            'is_otc' => true,
        ];
    }

    public function prescriptionOnly(): static
    {
        return $this->state(['is_otc' => false]);
    }
}
