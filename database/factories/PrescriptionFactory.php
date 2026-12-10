<?php

namespace Database\Factories;

use App\Enums\PrescriptionStatus;
use App\Models\Prescription;
use App\Models\PrescriptionItem;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Prescription>
 */
class PrescriptionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_id' => User::factory()->patient(),
            'doctor_id' => User::factory()->doctor(),
            'status' => PrescriptionStatus::Issued,
        ];
    }

    /** Every prescription has at least one medicine; add a default one unless the test chose them. */
    public function configure(): static
    {
        return $this->afterCreating(function (Prescription $prescription): void {
            if ($prescription->items()->doesntExist()) {
                PrescriptionItem::factory()->for($prescription)->create();
            }
            $prescription->load('items');
        });
    }

    /** Adds a medicine line; call repeatedly for several. */
    public function withMedicine(string $medication, array $attributes = []): static
    {
        return $this->has(PrescriptionItem::factory()->state([...$attributes, 'medication' => $medication]), 'items');
    }

    public function dispensed(?User $by = null): static
    {
        return $this->state(fn () => [
            'status' => PrescriptionStatus::Dispensed,
            'dispensed_by' => $by?->getKey() ?? User::factory()->pharmacist(),
            'dispensed_at' => now(),
        ]);
    }
}
