<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Enums\Role;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AppointmentTest extends TestCase
{
    use RefreshDatabase;

    private User $patient;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->patient = User::factory()->patient()->create();
        $this->doctor = User::factory()->doctor()->create();
    }

    private function book(array $overrides = [], ?User $as = null)
    {
        return $this->actingAs($as ?? $this->patient)->postJson('/api/v1/appointments', array_merge([
            'doctor_id' => $this->doctor->id,
            'scheduled_at' => $this->clinicSlot(3, '10:00')->toIso8601String(),
            'reason' => 'Persistent cough',
        ], $overrides));
    }

    public function test_patient_books_future_appointment(): void
    {
        $this->book()
            ->assertCreated()
            ->assertJsonPath('data.status', 'requested')
            ->assertJsonPath('data.doctor.id', $this->doctor->id)
            ->assertJsonPath('data.patient.id', $this->patient->id)
            ->assertJsonPath('data.can_cancel', true);
    }

    public function test_past_time_rejected(): void
    {
        $this->book(['scheduled_at' => now()->subHour()->toIso8601String()])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('scheduled_at');
    }

    public function test_non_doctor_target_rejected(): void
    {
        $other = User::factory()->patient()->create();

        $this->book(['doctor_id' => $other->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('doctor_id');
    }

    public function test_pharmacist_cannot_book(): void
    {
        $this->book([], User::factory()->pharmacist()->create())->assertForbidden();
    }

    public function test_double_booking_same_slot_rejected(): void
    {
        $slot = $this->clinicSlot(5, '11:00')->toIso8601String();
        $this->book(['scheduled_at' => $slot])->assertCreated();

        $this->book(['scheduled_at' => $slot], User::factory()->patient()->create())
            ->assertUnprocessable()
            ->assertJsonPath('errors.scheduled_at.0', 'This time slot is already booked.');
    }

    public function test_cancelled_slot_can_be_rebooked(): void
    {
        $slot = $this->clinicSlot(5, '11:00');
        Appointment::factory()->status(AppointmentStatus::Cancelled)->create([
            'doctor_id' => $this->doctor->id, 'scheduled_at' => $slot,
        ]);

        $this->book(['scheduled_at' => $slot->toIso8601String()])->assertCreated();
    }

    public function test_patient_can_cancel_but_not_confirm(): void
    {
        $appointment = Appointment::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs($this->patient)->patchJson("/api/v1/appointments/{$appointment->id}/status", ['status' => 'confirmed'])
            ->assertForbidden();

        $this->actingAs($this->patient)->patchJson("/api/v1/appointments/{$appointment->id}/status", ['status' => 'cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled')
            ->assertJsonPath('data.can_cancel', false);
    }

    public function test_doctor_confirm_creates_care_assignment(): void
    {
        $appointment = Appointment::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$appointment->id}/status", ['status' => 'confirmed'])
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertTrue(CareAssignment::where(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id])->exists());
    }

    public function test_closed_appointment_cannot_change(): void
    {
        $appointment = Appointment::factory()->status(AppointmentStatus::Completed)
            ->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs($this->doctor)->patchJson("/api/v1/appointments/{$appointment->id}/status", ['status' => 'cancelled'])
            ->assertStatus(409)
            ->assertJsonPath('message', 'This appointment is closed.');
    }

    public function test_other_patient_cannot_update(): void
    {
        $appointment = Appointment::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);

        $this->actingAs(User::factory()->patient()->create())
            ->patchJson("/api/v1/appointments/{$appointment->id}/status", ['status' => 'cancelled'])
            ->assertForbidden();
    }

    public function test_upcoming_lists_only_future_visits_soonest_first_and_past_the_rest(): void
    {
        $mine = ['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id, 'status' => AppointmentStatus::Confirmed];
        $yesterday = Appointment::factory()->create([...$mine, 'scheduled_at' => now()->subDay()]);
        $nextWeek = Appointment::factory()->create([...$mine, 'scheduled_at' => now()->addWeek()]);
        $tomorrow = Appointment::factory()->create([...$mine, 'scheduled_at' => now()->addDay()->addHour()]);

        $this->actingAs($this->patient)->getJson('/api/v1/appointments?when=upcoming')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $tomorrow->id)
            ->assertJsonPath('data.1.id', $nextWeek->id);

        $this->actingAs($this->patient)->getJson('/api/v1/appointments?when=past')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $yesterday->id);

        $this->actingAs($this->patient)->getJson('/api/v1/appointments?when=someday')->assertUnprocessable()->assertJsonValidationErrors('when');
    }

    public function test_patient_index_only_shows_own(): void
    {
        Appointment::factory()->create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        Appointment::factory()->create();

        $this->actingAs($this->patient)->getJson('/api/v1/appointments')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.patient.id', $this->patient->id)
            ->assertJsonStructure(['data', 'links', 'meta']);
    }

    public function test_doctor_index_filters_by_status(): void
    {
        Appointment::factory()->create(['doctor_id' => $this->doctor->id]);
        Appointment::factory()->status(AppointmentStatus::Completed)->create(['doctor_id' => $this->doctor->id]);

        $this->actingAs($this->doctor)->getJson('/api/v1/appointments?status=completed')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.status', 'completed');
    }

    public function test_as_doctor_returns_only_appointments_where_user_is_the_doctor(): void
    {
        // An administrator who is also a doctor would otherwise receive every appointment.
        $this->doctor->assignRole(Role::Admin);
        Appointment::factory()->create(['doctor_id' => $this->doctor->id]);
        Appointment::factory()->count(2)->create();

        $this->actingAs($this->doctor)->getJson('/api/v1/appointments?as=doctor')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.doctor.id', $this->doctor->id)
            ->assertJsonPath('meta.total', 1);
    }

    public function test_as_patient_returns_only_own_bookings(): void
    {
        Appointment::factory()->create(['patient_id' => $this->patient->id]);
        Appointment::factory()->create(['doctor_id' => $this->doctor->id]);

        $this->actingAs($this->patient)->getJson('/api/v1/appointments?as=patient')
            ->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_scheduled_at_round_trips_as_utc_iso8601(): void
    {
        Carbon::setTestNow('2029-12-01 00:00:00');

        $returned = $this->book(['scheduled_at' => '2030-01-15T09:30:00Z'])->assertCreated()->json('data.scheduled_at');

        $this->assertTrue(Carbon::parse($returned)->equalTo(Carbon::parse('2030-01-15T09:30:00Z')));
    }
}
