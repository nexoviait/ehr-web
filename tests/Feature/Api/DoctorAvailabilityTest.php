<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class DoctorAvailabilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_lists_taken_slots_in_clinic_time_without_patient_details(): void
    {
        $doctor = User::factory()->doctor()->create();
        $other = User::factory()->doctor()->create();
        $book = fn (string $utc, AppointmentStatus $s = AppointmentStatus::Requested, ?User $d = null) => Appointment::factory()->status($s)
            ->create(['doctor_id' => ($d ?? $doctor)->id, 'scheduled_at' => Carbon::parse($utc, 'UTC')]);

        $book('2030-03-10 04:00:00');                                    // 10:00 Dhaka
        $book('2030-03-10 05:30:00', AppointmentStatus::Confirmed);      // 11:30 Dhaka
        $book('2030-03-10 06:00:00', AppointmentStatus::Cancelled);      // frees the slot
        $book('2030-03-09 19:00:00');                                    // 01:00 on 10 Mar Dhaka
        $book('2030-03-10 19:00:00');                                    // 01:00 on 11 Mar Dhaka: other day
        $book('2030-03-10 08:00:00', AppointmentStatus::Requested, $other); // other doctor

        $this->actingAs(User::factory()->patient()->create())
            ->getJson("/api/v1/directory/doctors/{$doctor->id}/availability?date=2030-03-10")
            ->assertOk()
            ->assertJsonPath('data.date', '2030-03-10')
            ->assertJsonPath('data.timezone', 'Asia/Dhaka')
            ->assertJsonPath('data.taken', ['01:00', '10:00', '11:30'])
            ->assertJsonMissingPath('data.patient')
            ->assertDontSee('patient_id');
    }

    public function test_rejects_non_doctor_and_bad_date(): void
    {
        $patient = User::factory()->patient()->create();

        $this->actingAs($patient)->getJson("/api/v1/directory/doctors/{$patient->id}/availability?date=2030-03-10")->assertNotFound();
        $doctor = User::factory()->doctor()->create();
        $this->actingAs($patient)->getJson("/api/v1/directory/doctors/{$doctor->id}/availability?date=10-03-2030")
            ->assertUnprocessable()->assertJsonValidationErrors('date');
    }
}
