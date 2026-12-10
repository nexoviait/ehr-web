<?php

namespace Tests\Feature\Api;

use App\Enums\PrescriptionStatus;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** One prescription (one visit) carries several medicines under one pharmacy code. */
class PrescriptionItemsTest extends TestCase
{
    use RefreshDatabase;

    private User $patient;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->patient = User::factory()->patient()->create();
        $this->doctor = User::factory()->doctor()->create();
        CareAssignment::create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
    }

    private function issue(array $overrides = [])
    {
        return $this->actingAs($this->doctor)->postJson('/api/v1/prescriptions', [
            'patient_id' => $this->patient->id,
            'diagnosis' => 'Acute bronchitis',
            'advice' => 'Drink plenty of water. Come back in 7 days if the cough persists.',
            'items' => [
                ['medication' => 'Amoxicillin 500mg', 'dosage' => '1+1+1', 'duration' => '7 days', 'instructions' => 'After food'],
                ['medication' => 'Paracetamol 500mg', 'dosage' => '1+0+1', 'duration' => '5 days'],
                ['medication' => 'Montelukast 10mg', 'dosage' => '0+0+1', 'duration' => '14 days', 'instructions' => 'At night'],
            ],
            ...$overrides,
        ]);
    }

    public function test_doctor_issues_one_prescription_with_several_medicines(): void
    {
        $this->issue()
            ->assertCreated()
            ->assertJsonPath('data.diagnosis', 'Acute bronchitis')
            ->assertJsonPath('data.advice', 'Drink plenty of water. Come back in 7 days if the cough persists.')
            ->assertJsonCount(3, 'data.items')
            ->assertJsonPath('data.items.0.medication', 'Amoxicillin 500mg')
            ->assertJsonPath('data.items.0.instructions', 'After food')
            ->assertJsonPath('data.items.1.medication', 'Paracetamol 500mg')
            ->assertJsonPath('data.items.1.instructions', null)
            ->assertJsonPath('data.items.2.medication', 'Montelukast 10mg');

        $this->assertSame(1, Prescription::count());
        $this->assertNotNull(Prescription::first()->code);
    }

    public function test_at_least_one_complete_medicine_is_required(): void
    {
        $this->issue(['items' => []])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->issue(['items' => [['medication' => 'Amoxicillin 500mg', 'duration' => '7 days']]])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.dosage');
        $this->issue(['items' => array_fill(0, 21, ['medication' => 'A', 'dosage' => 'B', 'duration' => 'C'])])
            ->assertUnprocessable()->assertJsonValidationErrors('items');
    }

    public function test_diagnosis_and_advice_are_optional(): void
    {
        $this->issue(['diagnosis' => null, 'advice' => null])->assertCreated()->assertJsonPath('data.diagnosis', null);
    }

    public function test_lists_and_patient_view_include_every_medicine(): void
    {
        $this->issue();

        $this->actingAs($this->patient)->getJson('/api/v1/prescriptions')->assertJsonCount(3, 'data.0.items');
        $this->actingAs($this->patient)->getJson("/api/v1/patients/{$this->patient->id}")->assertJsonCount(3, 'data.prescriptions.0.items');
    }

    public function test_pharmacy_sees_all_medicines_and_dispenses_the_whole_prescription(): void
    {
        $code = $this->issue()->json('data.code');
        $pharmacist = User::factory()->pharmacist()->create();

        $this->actingAs($pharmacist)->getJson('/api/v1/prescriptions/lookup?code='.$code)->assertOk()->assertJsonCount(3, 'data.items');
        $this->actingAs($pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => $code])
            ->assertOk()->assertJsonPath('data.status', 'dispensed')->assertJsonCount(3, 'data.items');

        $this->assertSame(PrescriptionStatus::Dispensed, Prescription::first()->status);
    }
}
