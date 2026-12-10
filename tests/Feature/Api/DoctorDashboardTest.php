<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\PrescriptionRenewal;
use App\Models\TestReport;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class DoctorDashboardTest extends TestCase
{
    use RefreshDatabase;

    private User $doctor;

    private User $patient;

    protected function setUp(): void
    {
        parent::setUp();
        // 28 Nov 2026, 12:00 in Dhaka (06:00 UTC).
        Carbon::setTestNow('2026-11-28 06:00:00');
        $this->doctor = User::factory()->doctor()->create();
        $this->patient = User::factory()->patient()->create(['name' => 'Morad']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /** A visit for this doctor at a clinic-time wall clock, e.g. ('2026-11-28', '15:00'). */
    private function visit(string $date, string $time, AppointmentStatus $status, ?User $doctor = null): Appointment
    {
        return Appointment::factory()->status($status)->create([
            'doctor_id' => ($doctor ?? $this->doctor)->id,
            'patient_id' => $this->patient->id,
            'scheduled_at' => CarbonImmutable::parse("{$date} {$time}", config('app.clinic_timezone')),
        ]);
    }

    public function test_overview_summarises_the_doctors_day(): void
    {
        $this->visit('2026-11-28', '09:00', AppointmentStatus::Completed);
        $next = $this->visit('2026-11-28', '15:00', AppointmentStatus::Confirmed);
        $this->visit('2026-11-28', '16:00', AppointmentStatus::Requested);
        $this->visit('2026-11-28', '17:00', AppointmentStatus::Cancelled);
        $this->visit('2026-11-29', '10:00', AppointmentStatus::Confirmed);
        $this->visit('2026-11-30', '10:00', AppointmentStatus::Requested);
        $this->visit('2026-11-27', '15:30', AppointmentStatus::Confirmed);   // overdue: never closed
        $this->visit('2026-11-26', '11:00', AppointmentStatus::Requested);   // stale: never answered
        $this->visit('2026-11-28', '10:00', AppointmentStatus::Confirmed, User::factory()->doctor()->create());

        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
        Prescription::factory()->create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
        Prescription::factory()->create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id, 'created_at' => now()->subDays(3)]);
        $old = Prescription::factory()->create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id, 'created_at' => now()->subDays(20)]);
        PrescriptionRenewal::create(['prescription_id' => $old->id, 'patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $response = $this->actingAs($this->doctor)->getJson('/api/v1/doctor/overview')->assertOk();

        $response
            ->assertJsonPath('data.date', '2026-11-28')
            ->assertJsonPath('data.today.total', 3)          // cancelled visits don't count
            ->assertJsonPath('data.today.completed', 1)
            ->assertJsonPath('data.today.remaining', 2)
            ->assertJsonPath('data.today.next.id', $next->id)
            ->assertJsonCount(4, 'data.today.appointments')  // the list still shows the cancelled one
            ->assertJsonPath('data.today.appointments.0.status', 'completed')
            ->assertJsonPath('data.pending_requests', 2)     // today 16:00 + 30 Nov
            ->assertJsonPath('data.stale_requests', 1)
            ->assertJsonPath('data.overdue', 1)
            ->assertJsonPath('data.renewals_pending', 1)
            ->assertJsonPath('data.patients', 1)
            ->assertJsonPath('data.prescriptions.today', 1)
            ->assertJsonPath('data.prescriptions.last_7_days', 2)
            ->assertJsonCount(7, 'data.week')
            ->assertJsonPath('data.week.0', ['date' => '2026-11-28', 'confirmed' => 1, 'requested' => 1, 'completed' => 1])
            ->assertJsonPath('data.week.1', ['date' => '2026-11-29', 'confirmed' => 1, 'requested' => 0, 'completed' => 0]);
    }

    public function test_recent_lab_results_for_my_patients_flag_abnormal_values(): void
    {
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
        $report = TestReport::factory()->create(['patient_id' => $this->patient->id, 'test_name' => 'Complete Blood Count', 'reported_on' => '2026-11-27']);
        $report->saveResults([
            ['parameter' => 'Haemoglobin', 'value' => '9.1', 'unit' => 'g/dL', 'reference_range' => '12-16'],
            ['parameter' => 'WBC', 'value' => '7.5', 'unit' => '10^9/L', 'reference_range' => '4-11'],
        ]);
        TestReport::factory()->create(['reported_on' => '2026-11-27']);                                   // not my patient
        TestReport::factory()->create(['patient_id' => $this->patient->id, 'reported_on' => '2026-10-01']); // too old

        $this->actingAs($this->doctor)->getJson('/api/v1/doctor/overview')
            ->assertOk()
            ->assertJsonCount(1, 'data.lab_results')
            ->assertJsonPath('data.lab_results.0.id', $report->id)
            ->assertJsonPath('data.lab_results.0.test_name', 'Complete Blood Count')
            ->assertJsonPath('data.lab_results.0.patient.name', 'Morad')
            ->assertJsonPath('data.lab_results.0.abnormal', 1);
    }

    /** Doctors and administrators (clinic-wide, see AdminStandInTest) only. */
    public function test_patients_and_other_staff_do_not_see_the_overview(): void
    {
        $this->getJson('/api/v1/doctor/overview')->assertUnauthorized();
        $this->actingAs($this->patient)->getJson('/api/v1/doctor/overview')->assertForbidden();
        $this->actingAs(User::factory()->pharmacist()->create())->getJson('/api/v1/doctor/overview')->assertForbidden();
        $this->actingAs(User::factory()->lab()->create())->getJson('/api/v1/doctor/overview')->assertForbidden();
    }

    public function test_a_request_whose_time_has_passed_cannot_be_confirmed(): void
    {
        $stale = $this->visit('2026-11-27', '10:00', AppointmentStatus::Requested);

        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$stale->id}/status", ['status' => 'confirmed'])
            ->assertStatus(409)
            ->assertJsonPath('message', 'This appointment time has passed. Decline it and ask the patient to book again.');

        // Declining it is still allowed, so the request leaves the queue.
        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$stale->id}/status", ['status' => 'cancelled'])
            ->assertOk()->assertJsonPath('data.status', 'cancelled');
    }

    public function test_a_visit_on_a_later_day_cannot_be_completed_yet(): void
    {
        $tomorrow = $this->visit('2026-11-29', '10:00', AppointmentStatus::Confirmed);
        $laterToday = $this->visit('2026-11-28', '18:00', AppointmentStatus::Confirmed);

        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$tomorrow->id}/status", ['status' => 'completed'])
            ->assertStatus(409)
            ->assertJsonPath('message', 'This visit is on a later day. It can be completed on the day.');

        // A patient seen earlier than booked on the same day can be closed.
        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$laterToday->id}/status", ['status' => 'completed'])
            ->assertOk()->assertJsonPath('data.status', 'completed');
    }
}
