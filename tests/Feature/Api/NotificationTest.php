<?php

namespace Tests\Feature\Api;

use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\User;
use App\Models\Vaccination;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** In-app notifications: who hears about what, and each person only ever sees their own. */
class NotificationTest extends TestCase
{
    use RefreshDatabase;

    private User $patient;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->patient = User::factory()->patient()->create(['name' => 'Rahim']);
        $this->doctor = User::factory()->doctor()->create(['name' => 'Dr. Nusrat']);
    }

    private function feed(User $user): array
    {
        return $this->actingAs($user)->getJson('/api/v1/notifications')->assertOk()->json();
    }

    public function test_a_booking_notifies_the_doctor_and_their_answer_notifies_the_patient(): void
    {
        $appointment = $this->actingAs($this->patient)->postJson('/api/v1/appointments', [
            'doctor_id' => $this->doctor->id,
            'scheduled_at' => $this->clinicSlot(3, '10:00')->toIso8601String(),
            'reason' => 'Cough',
        ])->assertCreated()->json('data.id');

        $feed = $this->feed($this->doctor);
        $this->assertSame(1, $feed['meta']['unread']);
        $this->assertSame('appointment.requested', $feed['data'][0]['kind']);
        $this->assertStringContainsString('Rahim', $feed['data'][0]['title']);
        $this->assertSame('/doctor', $feed['data'][0]['url']);

        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$appointment}/status", ['status' => 'confirmed'])->assertOk();
        $feed = $this->feed($this->patient);
        $this->assertSame('appointment.confirmed', $feed['data'][0]['kind']);
        $this->assertSame('good', $feed['data'][0]['tone']);
        $this->assertSame('/patient/appointments', $feed['data'][0]['url']);

        // The patient cancelling tells the doctor.
        $this->actingAs($this->patient)->patchJson("/api/v1/appointments/{$appointment}/status", ['status' => 'cancelled'])->assertOk();
        $this->assertSame('appointment.cancelled', $this->feed($this->doctor)['data'][0]['kind']);
    }

    public function test_a_new_prescription_and_a_test_report_notify_the_patient_and_their_doctor(): void
    {
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);

        $this->actingAs($this->doctor)->postJson('/api/v1/prescriptions', [
            'patient_id' => $this->patient->id,
            'items' => [['medication' => 'Napa 500mg', 'dosage' => '1+0+1', 'duration' => '5 days']],
        ])->assertCreated();
        $this->assertSame('prescription.issued', $this->feed($this->patient)['data'][0]['kind']);

        $lab = User::factory()->lab()->create();
        $this->actingAs($lab)->postJson("/api/v1/patients/{$this->patient->id}/test-reports", [
            'test_name' => 'CBC', 'reported_on' => now()->toDateString(),
            'results' => [['parameter' => 'Haemoglobin', 'value' => '9', 'unit' => 'g/dL', 'reference_range' => '12-16']],
        ])->assertCreated();

        $this->assertSame('report.ready', $this->feed($this->patient)['data'][0]['kind']);
        $doctorNote = $this->feed($this->doctor)['data'][0];
        $this->assertSame('report.new', $doctorNote['kind']);
        $this->assertSame('bad', $doctorNote['tone']);
        $this->assertStringContainsString('1 abnormal', $doctorNote['body']);
        $this->assertSame("/doctor/patients?id={$this->patient->id}", $doctorNote['url']);
    }

    public function test_renewal_requests_and_decisions_are_notified(): void
    {
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
        $rx = Prescription::factory()->dispensed()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $renewal = $this->actingAs($this->patient)->postJson("/api/v1/prescriptions/{$rx->id}/renewals", ['note' => 'Finished'])->assertCreated()->json('data.id');
        $this->assertSame('renewal.requested', $this->feed($this->doctor)['data'][0]['kind']);

        $this->actingAs($this->doctor)->postJson("/api/v1/prescription-renewals/{$renewal}/decline", ['note' => 'Book a visit first'])->assertOk();
        $note = $this->feed($this->patient)['data'][0];
        $this->assertSame('renewal.declined', $note['kind']);
        $this->assertStringContainsString('Book a visit first', $note['body']);
    }

    public function test_staff_applications_notify_admins_and_the_decision_notifies_the_applicant(): void
    {
        $admin = User::factory()->admin()->create();
        $applicant = User::factory()->patient()->create(['name' => 'Farhana']);

        $request = $this->actingAs($applicant)->postJson('/api/v1/staff-requests', ['role' => 'doctor', 'credentials' => 'BMDC A-12345, Dhaka Medical'])->assertCreated()->json('data.id');
        $this->assertSame('staff.requested', $this->feed($admin)['data'][0]['kind']);
        $this->assertSame('/admin/staff', $this->feed($admin)['data'][0]['url']);

        $this->actingAs($admin)->postJson("/api/v1/staff-requests/{$request}/review", ['approve' => true])->assertOk();
        $note = $this->feed($applicant)['data'][0];
        $this->assertSame('staff.approved', $note['kind']);
        $this->assertSame('/doctor', $note['url']);
    }

    public function test_people_mark_their_own_notifications_read_and_nobody_elses(): void
    {
        Appointment::factory()->create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
        $this->actingAs($this->patient)->postJson('/api/v1/appointments', [
            'doctor_id' => $this->doctor->id, 'scheduled_at' => $this->clinicSlot(4, '11:00')->toIso8601String(), 'reason' => 'Follow-up',
        ])->assertCreated();
        $id = $this->feed($this->doctor)['data'][0]['id'];

        $this->actingAs($this->patient)->postJson("/api/v1/notifications/{$id}/read")->assertNotFound();

        $this->actingAs($this->doctor)->postJson("/api/v1/notifications/{$id}/read")->assertOk()->assertJsonPath('data.read_at', fn ($v) => $v !== null);
        $this->assertSame(0, $this->feed($this->doctor)['meta']['unread']);

        $this->actingAs($this->doctor)->getJson('/api/v1/notifications?unread=1')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($this->doctor)->postJson('/api/v1/notifications/read-all')->assertOk()->assertJsonPath('meta.unread', 0);
        $this->getJson('/api/v1/notifications')->assertOk(); // still signed in as the doctor
    }

    public function test_patients_are_reminded_once_when_a_vaccine_dose_is_due(): void
    {
        Vaccination::create(['patient_id' => $this->patient->id, 'vaccine' => 'Hepatitis B', 'dose' => 'Dose 2', 'administered_on' => now()->subMonths(5)->toDateString(), 'next_due_on' => now()->addDays(5)->toDateString(), 'provider' => '']);
        Vaccination::create(['patient_id' => $this->patient->id, 'vaccine' => 'Typhoid', 'administered_on' => now()->subYear()->toDateString(), 'next_due_on' => now()->addMonths(3)->toDateString(), 'provider' => '']);

        $this->artisan('notifications:vaccines-due')->assertSuccessful();
        $this->artisan('notifications:vaccines-due')->assertSuccessful();

        $feed = $this->feed($this->patient);
        $this->assertCount(1, $feed['data']);
        $this->assertSame('vaccine.due', $feed['data'][0]['kind']);
        $this->assertStringContainsString('Hepatitis B', $feed['data'][0]['title']);
    }

    public function test_notifications_need_sign_in(): void
    {
        $this->getJson('/api/v1/notifications')->assertUnauthorized();
    }
}
