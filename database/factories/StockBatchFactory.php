<?php

namespace Database\Factories;

use App\Models\Medicine;
use App\Models\StockBatch;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StockBatch>
 */
class StockBatchFactory extends Factory
{
    public function definition(): array
    {
        $qty = 100;

        return [
            'medicine_id' => Medicine::factory(),
            'batch_no' => fake()->bothify('B-###'),
            'expires_on' => now()->addYear()->toDateString(),
            'quantity_received' => $qty,
            'quantity_on_hand' => $qty,
            'unit_cost' => '1.00',
            'sale_price' => '2.00',
            'received_on' => now()->toDateString(),
        ];
    }

    public function quantity(int $qty): static
    {
        return $this->state(['quantity_received' => $qty, 'quantity_on_hand' => $qty]);
    }
}
