<?php

namespace Tests\Feature\Api;

use App\Models\CareAssignment;
use App\Models\User;
use App\Models\Vaccination;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Patients keep their own vaccination history (marked self-reported); clinicians' entries stay authoritative. */
class PatientVaccinationTest extends TestCase
{
    use RefreshDatabase;

    private User $patient;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->patient = User::factory()->patient()->create();
        $this->doctor = User::factory()->doctor()->create(['name' => 'Dr. Nusrat']);
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
    }

    private function url(?User $patient = null): string
    {
        return '/api/v1/patients/'.($patient ?? $this->patient)->id.'/vaccinations';
    }

    public function test_a_patient_adds_their_own_vaccination_with_dose_and_next_due_date(): void
    {
        $this->actingAs($this->patient)->postJson($this->url(), [
            'vaccine' => 'Hepatitis B', 'dose' => 'Dose 2', 'administered_on' => '2026-10-01',
            'next_due_on' => '2027-04-01', 'provider' => 'Upazila Health Complex',
        ])
            ->assertCreated()
            ->assertJsonPath('data.vaccine', 'Hepatitis B')
            ->assertJsonPath('data.dose', 'Dose 2')
            ->assertJsonPath('data.next_due_on', '2027-04-01')
            ->assertJsonPath('data.source', 'self')
            ->assertJsonPath('data.can_delete', true);

        // Their doctor sees it, clearly marked as self-reported.
        $this->actingAs($this->doctor)->getJson($this->url())
            ->assertOk()->assertJsonPath('data.0.source', 'self')->assertJsonPath('data.0.can_delete', false);
    }

    public function test_a_doctors_entry_is_marked_as_recorded_by_the_clinic(): void
    {
        $this->actingAs($this->doctor)->postJson($this->url(), ['vaccine' => 'BCG', 'administered_on' => '2026-09-01'])
            ->assertCreated()->assertJsonPath('data.source', 'clinic')->assertJsonPath('data.recorded_by.name', 'Dr. Nusrat');

        $this->actingAs($this->patient)->getJson($this->url())->assertJsonPath('data.0.can_delete', false);
    }

    public function test_dates_are_checked(): void
    {
        $this->actingAs($this->patient)->postJson($this->url(), [
            'vaccine' => 'Td', 'administered_on' => now()->addDays(3)->toDateString(), 'next_due_on' => '2020-01-01',
        ])->assertUnprocessable()->assertJsonValidationErrors(['administered_on', 'next_due_on']);
    }

    public function test_a_patient_cannot_add_to_someone_elses_record(): void
    {
        $other = User::factory()->patient()->create();

        $this->actingAs($this->patient)->postJson($this->url($other), ['vaccine' => 'BCG', 'administered_on' => '2026-01-01'])->assertForbidden();
        $this->actingAs(User::factory()->pharmacist()->create())->postJson($this->url(), ['vaccine' => 'BCG', 'administered_on' => '2026-01-01'])->assertForbidden();
    }

    public function test_a_patient_deletes_only_their_own_self_reported_entries(): void
    {
        $mine = $this->actingAs($this->patient)->postJson($this->url(), ['vaccine' => 'Typo vaccine', 'administered_on' => '2026-01-01'])->json('data.id');
        $clinic = $this->actingAs($this->doctor)->postJson($this->url(), ['vaccine' => 'BCG', 'administered_on' => '2026-01-01'])->json('data.id');

        $this->actingAs($this->patient)->deleteJson($this->url()."/{$clinic}")->assertForbidden();
        $this->actingAs($this->patient)->deleteJson($this->url()."/{$mine}")->assertNoContent();
        $this->assertNull(Vaccination::find($mine));
        $this->assertNotNull(Vaccination::find($clinic));

        // The doctor who recorded an entry can remove it.
        $this->actingAs($this->doctor)->deleteJson($this->url()."/{$clinic}")->assertNoContent();
    }
}
