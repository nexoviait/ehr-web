<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Guards that must hold on MySQL/MariaDB as well as SQLite.
 */
class AppointmentIntegrityTest extends TestCase
{
    use RefreshDatabase;

    public function test_scheduled_at_is_a_datetime_column_not_an_auto_updating_timestamp(): void
    {
        // MariaDB gives the first NOT NULL TIMESTAMP column ON UPDATE CURRENT_TIMESTAMP.
        $column = collect(Schema::getColumns('appointments'))->firstWhere('name', 'scheduled_at');

        $this->assertSame('datetime', strtolower($column['type_name']));
    }

    public function test_status_change_preserves_scheduled_at(): void
    {
        $appointment = Appointment::factory()->create(['scheduled_at' => now()->addDays(4)->setTime(9, 30)]);
        $original = $appointment->scheduled_at;

        $this->actingAs(User::find($appointment->doctor_id))
            ->patchJson("/api/v1/appointments/{$appointment->id}/status", ['status' => 'confirmed'])
            ->assertOk();

        $this->assertTrue($appointment->fresh()->scheduled_at->equalTo($original));
    }

    public function test_database_rejects_two_active_appointments_in_one_slot(): void
    {
        $first = Appointment::factory()->create();

        $this->expectException(UniqueConstraintViolationException::class);

        Appointment::factory()->create(['doctor_id' => $first->doctor_id, 'scheduled_at' => $first->scheduled_at]);
    }

    public function test_database_allows_active_appointment_in_a_cancelled_slot(): void
    {
        $cancelled = Appointment::factory()->status(AppointmentStatus::Cancelled)->create();

        Appointment::factory()->create(['doctor_id' => $cancelled->doctor_id, 'scheduled_at' => $cancelled->scheduled_at]);

        $this->assertSame(2, Appointment::count());
    }

    public function test_concurrent_booking_of_the_same_slot_returns_422_not_500(): void
    {
        $doctor = User::factory()->doctor()->create();
        $patient = User::factory()->patient()->create();
        $slot = $this->clinicSlot(6, '14:00');

        // Simulate another request committing the same slot between our check and our insert.
        Appointment::creating(function (Appointment $appointment) use ($doctor, $slot): void {
            if ($appointment->reason === 'Mine' && ! Appointment::where('reason', 'Theirs')->exists()) {
                Appointment::withoutEvents(fn () => Appointment::factory()->create([
                    'doctor_id' => $doctor->id, 'scheduled_at' => $slot, 'reason' => 'Theirs',
                ]));
            }
        });

        $this->actingAs($patient)->postJson('/api/v1/appointments', [
            'doctor_id' => $doctor->id, 'scheduled_at' => $slot->toIso8601String(), 'reason' => 'Mine',
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.scheduled_at.0', 'This time slot is already booked.');
    }
}
