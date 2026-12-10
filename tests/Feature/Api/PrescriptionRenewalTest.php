<?php

namespace Tests\Feature\Api;

use App\Enums\PrescriptionStatus;
use App\Enums\Role;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class PrescriptionRenewalTest extends TestCase
{
    use RefreshDatabase;

    private User $patient;

    private User $doctor;

    private Prescription $expired;

    protected function setUp(): void
    {
        parent::setUp();
        $this->patient = User::factory()->patient()->create();
        $this->doctor = User::factory()->doctor()->create();
        CareAssignment::create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        Carbon::setTestNow(now()->subMonths(4));
        $this->expired = Prescription::factory()
            ->withMedicine('Cetirizine 10mg', ['dosage' => '1 tablet at night', 'duration' => '10 days', 'instructions' => 'After dinner', 'position' => 0])
            ->withMedicine('Montelukast 10mg', ['dosage' => '0+0+1', 'duration' => '14 days', 'position' => 1])
            ->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id, 'diagnosis' => 'Allergic rhinitis']);
        Carbon::setTestNow();
    }

    private function request(?Prescription $rx = null, ?User $as = null, array $body = ['note' => 'Allergy is back'])
    {
        $rx ??= $this->expired;

        return $this->actingAs($as ?? $this->patient)->postJson("/api/v1/prescriptions/{$rx->id}/renewals", $body);
    }

    public function test_patient_requests_renewal_of_expired_prescription(): void
    {
        $this->request()
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.patient_note', 'Allergy is back')
            ->assertJsonPath('data.prescription.items.0.medication', 'Cetirizine 10mg');

        $this->actingAs($this->patient)->getJson('/api/v1/prescriptions')
            ->assertJsonPath('data.0.renewal.status', 'pending');
        // The patient's records page reads prescriptions from the patient endpoint.
        $this->actingAs($this->patient)->getJson("/api/v1/patients/{$this->patient->id}")
            ->assertJsonPath('data.prescriptions.0.renewal.status', 'pending');
    }

    public function test_dispensed_prescription_can_be_renewed_but_active_cannot(): void
    {
        $dispensed = Prescription::factory()->dispensed()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        $active = Prescription::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->request($dispensed)->assertCreated();
        $this->request($active)->assertUnprocessable()->assertJsonValidationErrors('prescription');
    }

    public function test_only_one_pending_request_per_prescription(): void
    {
        $this->request()->assertCreated();
        $this->request()->assertStatus(409);
    }

    public function test_only_the_patient_can_request(): void
    {
        $this->request(as: User::factory()->patient()->create())->assertForbidden();
        $this->request(as: $this->doctor)->assertForbidden();
    }

    public function test_doctor_sees_requests_addressed_to_them(): void
    {
        $this->request();
        $other = User::factory()->doctor()->create();

        $this->actingAs($this->doctor)->getJson('/api/v1/prescription-renewals?status=pending')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.patient.id', $this->patient->id);
        $this->actingAs($other)->getJson('/api/v1/prescription-renewals')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_a_doctor_who_is_also_admin_can_limit_the_list_to_their_own_queue(): void
    {
        $this->request();
        $adminDoctor = User::factory()->doctor()->create();
        $adminDoctor->assignRole(Role::Admin);

        $this->actingAs($adminDoctor)->getJson('/api/v1/prescription-renewals')->assertJsonCount(1, 'data');
        $this->actingAs($adminDoctor)->getJson('/api/v1/prescription-renewals?as=doctor')->assertJsonCount(0, 'data');
        $this->actingAs($this->doctor)->getJson('/api/v1/prescription-renewals?as=doctor')->assertJsonCount(1, 'data');
    }

    public function test_doctor_approves_and_a_new_prescription_is_issued(): void
    {
        $id = $this->request()->json('data.id');

        $newId = $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->json('data.new_prescription.id');

        $new = Prescription::findOrFail($newId);
        $this->assertSame(['Cetirizine 10mg', 'Montelukast 10mg'], $new->items->pluck('medication')->all());
        $this->assertSame('1 tablet at night', $new->items[0]->dosage);
        $this->assertSame('After dinner', $new->items[0]->instructions);
        $this->assertSame('Allergic rhinitis', $new->diagnosis);
        $this->assertSame(PrescriptionStatus::Issued, $new->status);
        $this->assertFalse($new->isExpired());
        $this->assertNotSame($this->expired->code, $new->code);

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/approve")->assertStatus(409);
    }

    public function test_doctor_can_edit_the_medicines_when_renewing(): void
    {
        $id = $this->request()->json('data.id');

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/approve", ['items' => []])
            ->assertUnprocessable()->assertJsonValidationErrors('items');

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/approve", [
            'items' => [['medication' => 'Cetirizine 10mg', 'dosage' => '1 tablet at night', 'duration' => '30 days']],
        ])->assertOk()
            ->assertJsonCount(1, 'data.new_prescription.items')
            ->assertJsonPath('data.new_prescription.items.0.duration', '30 days');
    }

    public function test_doctor_declines_with_a_reason(): void
    {
        $id = $this->request()->json('data.id');

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/decline", [])
            ->assertUnprocessable()->assertJsonValidationErrors('note');

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/decline", ['note' => 'Please book a follow-up visit first'])
            ->assertOk()->assertJsonPath('data.status', 'declined')->assertJsonPath('data.doctor_note', 'Please book a follow-up visit first');

        // A declined request does not block asking again later.
        $this->request()->assertCreated();
    }

    public function test_a_renewed_prescription_cannot_be_renewed_again(): void
    {
        $id = $this->request()->json('data.id');
        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/approve")->assertOk();

        $this->request()->assertStatus(409);
        $this->actingAs($this->patient)->getJson('/api/v1/prescriptions')
            ->assertJsonPath('data.1.renewal.status', 'approved');
    }

    public function test_only_the_addressed_doctor_can_decide(): void
    {
        $id = $this->request()->json('data.id');

        $this->actingAs(User::factory()->doctor()->create())->postJson("/api/v1/prescription-renewals/{$id}/approve")->assertForbidden();
        $this->actingAs($this->patient)->postJson("/api/v1/prescription-renewals/{$id}/approve")->assertForbidden();
    }

    public function test_doctor_who_lost_access_cannot_approve(): void
    {
        $id = $this->request()->json('data.id');
        CareAssignment::query()->delete();

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$id}/approve")->assertForbidden();
    }
}
