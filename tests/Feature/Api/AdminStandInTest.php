<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * An administrator can work every desk: the doctor's (clinic-wide), the pharmacy's, the lab's and a
 * patient's (on their behalf). Whatever they write is recorded under their own name.
 */
class AdminStandInTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $patient;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
        $this->patient = User::factory()->patient()->create();
        $this->doctor = User::factory()->doctor()->create();
    }

    private function expiredPrescription(): Prescription
    {
        CareAssignment::create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        Carbon::setTestNow(now()->subMonths(4));
        $rx = Prescription::factory()->withMedicine('Cetirizine 10mg')->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        Carbon::setTestNow();

        return $rx;
    }

    // ---------------------------------------------------------------- doctor desk

    public function test_admin_sees_a_clinic_wide_doctor_overview(): void
    {
        Carbon::setTestNow('2026-11-28 06:00:00'); // 12:00 in Dhaka
        $other = User::factory()->doctor()->create();
        foreach ([$this->doctor, $other] as $doctor) {
            Appointment::factory()->status(AppointmentStatus::Confirmed)->create([
                'doctor_id' => $doctor->id,
                'patient_id' => $this->patient->id,
                'scheduled_at' => CarbonImmutable::parse('2026-11-28 15:00', config('app.clinic_timezone')),
            ]);
        }

        $this->actingAs($this->admin)->getJson('/api/v1/doctor/overview')
            ->assertOk()
            ->assertJsonPath('data.today.total', 2);
        // A doctor still sees only their own day.
        $this->actingAs($this->doctor)->getJson('/api/v1/doctor/overview')->assertJsonPath('data.today.total', 1);
        Carbon::setTestNow();
    }

    public function test_admin_writes_a_clinical_note_for_any_patient(): void
    {
        $this->actingAs($this->admin)->postJson("/api/v1/patients/{$this->patient->id}/records", [
            'title' => 'Follow-up call', 'kind' => 'Diagnosis', 'content' => 'Feeling better.',
        ])->assertCreated()->assertJsonPath('data.author.id', $this->admin->id);
    }

    public function test_admin_cannot_write_clinical_data_for_an_account_that_is_not_a_patient(): void
    {
        $pharmacist = User::factory()->pharmacist()->create();

        $this->actingAs($this->admin)->postJson("/api/v1/patients/{$pharmacist->id}/records", [
            'title' => 'X', 'kind' => 'Diagnosis', 'content' => 'X',
        ])->assertForbidden();
    }

    public function test_admin_issues_a_prescription_in_their_own_name(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/prescriptions', [
            'patient_id' => $this->patient->id,
            'items' => [['medication' => 'Paracetamol 500mg', 'dosage' => '1+0+1', 'duration' => '5 days']],
        ])
            ->assertCreated()
            ->assertJsonPath('data.doctor.id', $this->admin->id)
            ->assertJsonPath('data.code', fn ($code) => is_string($code) && $code !== '');
    }

    public function test_admin_sees_the_pharmacy_code_of_any_prescription(): void
    {
        $rx = Prescription::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs($this->admin)->getJson("/api/v1/patients/{$this->patient->id}")
            ->assertOk()
            ->assertJsonPath('data.prescriptions.0.code', $rx->code);
    }

    public function test_admin_adds_and_removes_a_vaccination(): void
    {
        $id = $this->actingAs($this->admin)->postJson("/api/v1/patients/{$this->patient->id}/vaccinations", [
            'vaccine' => 'BCG', 'administered_on' => '2026-01-01',
        ])->assertCreated()->json('data.id');

        // Including one the patient reported themselves.
        $own = $this->actingAs($this->patient)->postJson("/api/v1/patients/{$this->patient->id}/vaccinations", [
            'vaccine' => 'Typo', 'administered_on' => '2026-01-02',
        ])->json('data.id');

        $this->actingAs($this->admin)->deleteJson("/api/v1/patients/{$this->patient->id}/vaccinations/{$id}")->assertNoContent();
        $this->actingAs($this->admin)->deleteJson("/api/v1/patients/{$this->patient->id}/vaccinations/{$own}")->assertNoContent();
    }

    public function test_admin_decides_a_renewal_and_the_new_prescription_is_in_the_admins_name(): void
    {
        $renewal = $this->actingAs($this->patient)
            ->postJson("/api/v1/prescriptions/{$this->expiredPrescription()->id}/renewals", ['note' => 'Allergy is back'])
            ->assertCreated()->json('data.id');

        $this->actingAs($this->admin)->postJson("/api/v1/prescription-renewals/{$renewal}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.new_prescription.doctor.id', $this->admin->id);
    }

    // ---------------------------------------------------------------- pharmacy desk

    public function test_admin_looks_up_and_dispenses_a_prescription(): void
    {
        $rx = Prescription::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs($this->admin)->getJson('/api/v1/prescriptions/lookup?code='.$rx->code)->assertOk();
        $this->actingAs($this->admin)->postJson('/api/v1/prescriptions/dispense', ['code' => $rx->code])
            ->assertOk()
            ->assertJsonPath('data.dispensed_by.id', $this->admin->id);
    }

    // ---------------------------------------------------------------- on a patient's behalf

    public function test_admin_books_an_appointment_for_a_patient(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/appointments', [
            'patient_id' => $this->patient->id,
            'doctor_id' => $this->doctor->id,
            'scheduled_at' => $this->clinicSlot(3, '10:00')->toIso8601String(),
            'reason' => 'Booked at the front desk',
        ])
            ->assertCreated()
            ->assertJsonPath('data.patient.id', $this->patient->id);
    }

    public function test_booking_for_someone_needs_a_patient_account(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/appointments', [
            'patient_id' => $this->doctor->id,
            'doctor_id' => $this->doctor->id,
            'scheduled_at' => $this->clinicSlot(3, '10:00')->toIso8601String(),
        ])->assertUnprocessable()->assertJsonValidationErrors('patient_id');
    }

    public function test_a_patient_cannot_book_for_someone_else(): void
    {
        $other = User::factory()->patient()->create();

        $this->actingAs($this->patient)->postJson('/api/v1/appointments', [
            'patient_id' => $other->id,
            'doctor_id' => $this->doctor->id,
            'scheduled_at' => $this->clinicSlot(3, '10:00')->toIso8601String(),
        ])->assertForbidden();
        $this->assertDatabaseCount('appointments', 0);
    }

    public function test_appointments_can_be_narrowed_to_one_patient(): void
    {
        $other = User::factory()->patient()->create();
        Appointment::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        Appointment::factory()->count(2)->create(['patient_id' => $other->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs($this->admin)->getJson("/api/v1/appointments?patient_id={$this->patient->id}")
            ->assertOk()->assertJsonPath('meta.total', 1);
        // The filter narrows; it never widens what someone may see.
        $this->actingAs($this->patient)->getJson("/api/v1/appointments?patient_id={$other->id}")
            ->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_admin_requests_a_renewal_for_a_patient(): void
    {
        $this->actingAs($this->admin)
            ->postJson("/api/v1/prescriptions/{$this->expiredPrescription()->id}/renewals", ['note' => 'Asked at the desk'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending');
    }
}
