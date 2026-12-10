<?php

namespace Tests\Feature\Api;

use App\Models\AccessLog;
use App\Models\CareAssignment;
use App\Models\MedicalRecord;
use App\Models\Prescription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class ClinicalTest extends TestCase
{
    use RefreshDatabase;

    private User $doctor;

    private User $patient;

    private User $stranger;

    protected function setUp(): void
    {
        parent::setUp();
        $this->doctor = User::factory()->doctor()->create();
        $this->patient = User::factory()->patient()->create();
        $this->stranger = User::factory()->patient()->create();
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
    }

    public function test_doctor_sees_only_assigned_patients(): void
    {
        $this->actingAs($this->doctor)->getJson('/api/v1/patients')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $this->patient->id);
    }

    public function test_patient_list_supports_search_and_page_size(): void
    {
        $other = User::factory()->patient()->create(['name' => 'Zahid Searchable']);
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $other->id]);

        $this->actingAs($this->doctor)->getJson('/api/v1/patients?search=Searchable')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $other->id);

        $this->actingAs($this->doctor)->getJson('/api/v1/patients?per_page=1')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.total', 2)->assertJsonPath('meta.last_page', 2);
    }

    public function test_patient_cannot_list_patients(): void
    {
        $this->actingAs($this->patient)->getJson('/api/v1/patients')->assertForbidden();
    }

    public function test_doctor_views_assigned_patient_360(): void
    {
        MedicalRecord::factory()->create(['patient_id' => $this->patient->id, 'author_id' => $this->doctor->id]);

        $this->actingAs($this->doctor)->getJson("/api/v1/patients/{$this->patient->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $this->patient->id)
            ->assertJsonCount(1, 'data.records')
            ->assertJsonStructure(['data' => ['profile', 'records', 'prescriptions', 'vaccinations', 'appointments']]);
    }

    public function test_doctor_cannot_view_unassigned_patient_360(): void
    {
        $this->actingAs($this->doctor)->getJson("/api/v1/patients/{$this->stranger->id}")->assertForbidden();
    }

    public function test_doctor_cannot_list_unassigned_patient_records(): void
    {
        $this->actingAs($this->doctor)->getJson("/api/v1/patients/{$this->stranger->id}/records")->assertForbidden();
    }

    public function test_doctor_adds_record_and_audit_log_written(): void
    {
        $id = $this->actingAs($this->doctor)->postJson("/api/v1/patients/{$this->patient->id}/records", [
            'title' => 'Pneumonia ruled out', 'kind' => 'Diagnosis', 'content' => 'Clear lungs.',
        ])
            ->assertCreated()
            ->assertJsonPath('data.kind', 'Diagnosis')
            ->assertJsonPath('data.author.id', $this->doctor->id)
            ->json('data.id');

        $this->assertDatabaseHas('access_logs', [
            'actor_id' => $this->doctor->id, 'action' => 'INSERT', 'entity' => 'medical_records',
            'entity_id' => $id, 'patient_id' => $this->patient->id,
        ]);
    }

    public function test_doctor_cannot_add_record_for_unassigned_patient(): void
    {
        $this->actingAs($this->doctor)->postJson("/api/v1/patients/{$this->stranger->id}/records", [
            'title' => 'X', 'kind' => 'Diagnosis', 'content' => 'Y',
        ])->assertForbidden();
    }

    public function test_pharmacist_cannot_add_record(): void
    {
        $this->actingAs(User::factory()->pharmacist()->create())
            ->postJson("/api/v1/patients/{$this->patient->id}/records", ['title' => 'X', 'kind' => 'Diagnosis', 'content' => 'Y'])
            ->assertForbidden();
    }

    public function test_record_kind_must_be_valid_enum(): void
    {
        $this->actingAs($this->doctor)->postJson("/api/v1/patients/{$this->patient->id}/records", [
            'title' => 'X', 'kind' => 'Gossip', 'content' => 'Y',
        ])->assertUnprocessable()->assertJsonValidationErrors('kind');
    }

    public function test_patient_sees_own_records_and_prescriptions(): void
    {
        MedicalRecord::factory()->create(['patient_id' => $this->patient->id, 'author_id' => $this->doctor->id]);
        Prescription::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        Prescription::factory()->create(['patient_id' => $this->stranger->id]);

        $this->actingAs($this->patient)->getJson("/api/v1/patients/{$this->patient->id}/records")
            ->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($this->patient)->getJson('/api/v1/prescriptions')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.patient.id', $this->patient->id);
    }

    public function test_vaccination_date_returned_unshifted(): void
    {
        $this->actingAs($this->doctor)->postJson("/api/v1/patients/{$this->patient->id}/vaccinations", [
            'vaccine' => 'Hepatitis B', 'administered_on' => '2026-03-01', 'provider' => 'City Clinic',
        ])->assertCreated()->assertJsonPath('data.administered_on', '2026-03-01');

        $this->actingAs($this->patient)->getJson("/api/v1/patients/{$this->patient->id}/vaccinations")
            ->assertOk()->assertJsonPath('data.0.administered_on', '2026-03-01');
    }

    public function test_vaccination_today_is_the_clinic_date_not_utc(): void
    {
        // 02:00 on 2 March in Dhaka is still 1 March in UTC.
        Carbon::setTestNow(Carbon::parse('2026-03-01 20:00:00', 'UTC'));

        $this->actingAs($this->doctor)->postJson("/api/v1/patients/{$this->patient->id}/vaccinations", [
            'vaccine' => 'BCG', 'administered_on' => '2026-03-02',
        ])->assertCreated();

        $this->actingAs($this->doctor)->postJson("/api/v1/patients/{$this->patient->id}/vaccinations", [
            'vaccine' => 'BCG', 'administered_on' => '2026-03-03',
        ])->assertUnprocessable()->assertJsonValidationErrors('administered_on');
    }

    public function test_doctor_issues_prescription_for_assigned_patient(): void
    {
        $this->actingAs($this->doctor)->postJson('/api/v1/prescriptions', [
            'patient_id' => $this->patient->id,
            'items' => [['medication' => 'Amoxicillin 500mg', 'dosage' => '1 capsule x3', 'duration' => '5 days', 'instructions' => 'After food']],
        ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'issued')
            ->assertJsonPath('data.doctor.id', $this->doctor->id)
            ->assertJsonPath('data.dispensed_by', null);

        $this->assertSame(1, AccessLog::where('entity', 'prescriptions')->where('action', 'INSERT')->count());
    }

    public function test_doctor_cannot_prescribe_for_unassigned_patient(): void
    {
        $this->actingAs($this->doctor)->postJson('/api/v1/prescriptions', [
            'patient_id' => $this->stranger->id, 'items' => [['medication' => 'X', 'dosage' => 'X', 'duration' => 'X']],
        ])->assertForbidden();
    }
}
