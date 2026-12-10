<?php

namespace Tests\Feature\Api;

use App\Models\Appointment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Dates below are in 2030. 2030-03-10 is a Sunday, 2030-03-15 a Friday.
 * Times in requests/responses are clinic time (Asia/Dhaka, UTC+6).
 */
class DoctorScheduleTest extends TestCase
{
    use RefreshDatabase;

    private User $doctor;

    private User $patient;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2030-03-01 00:00:00', 'UTC'));
        $this->doctor = User::factory()->doctor()->create();
        $this->patient = User::factory()->patient()->create();
    }

    private function availability(string $date)
    {
        return $this->actingAs($this->patient)->getJson("/api/v1/directory/doctors/{$this->doctor->id}/availability?date={$date}")->assertOk();
    }

    private function openTimes(string $date): array
    {
        return collect($this->availability($date)->json('data.slots'))->where('available', true)->pluck('time')->values()->all();
    }

    private function saveSchedule(array $body, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->doctor)->putJson("/api/v1/doctors/{$this->doctor->id}/schedule", $body);
    }

    private function book(string $date, string $time)
    {
        return $this->actingAs($this->patient)->postJson('/api/v1/appointments', [
            'doctor_id' => $this->doctor->id,
            'scheduled_at' => Carbon::parse("{$date} {$time}", 'Asia/Dhaka')->utc()->toIso8601String(),
            'reason' => 'Check-up',
        ]);
    }

    public function test_default_schedule_is_sat_to_thu_nine_to_five_in_half_hours(): void
    {
        $this->assertCount(16, $this->openTimes('2030-03-10'));
        $this->assertSame(['09:00', '09:30'], array_slice($this->openTimes('2030-03-10'), 0, 2));
        $this->availability('2030-03-15')->assertJsonPath('data.open', false)->assertJsonPath('data.slots', []);
    }

    public function test_weekly_schedule_with_slot_length_and_break(): void
    {
        $this->saveSchedule([
            'slot_minutes' => 30,
            'days' => [
                ['weekday' => 0, 'start' => '09:00', 'end' => '13:00', 'break_start' => '11:00', 'break_end' => '12:00'],
                ['weekday' => 1, 'start' => '16:00', 'end' => '18:00'],
            ],
        ])->assertOk()->assertJsonPath('data.custom', true)->assertJsonCount(2, 'data.days');

        $this->assertSame(['09:00', '09:30', '10:00', '10:30', '12:00', '12:30'], $this->openTimes('2030-03-10'));
        $this->assertSame(['16:00', '16:30', '17:00', '17:30'], $this->openTimes('2030-03-11'));
        $this->availability('2030-03-12')->assertJsonPath('data.open', false); // Tuesday not listed
    }

    public function test_slot_length_changes_the_grid(): void
    {
        $this->saveSchedule(['slot_minutes' => 20, 'days' => [['weekday' => 0, 'start' => '10:00', 'end' => '11:00']]])->assertOk();

        $this->assertSame(['10:00', '10:20', '10:40'], $this->openTimes('2030-03-10'));
    }

    public function test_taken_slots_are_marked_unavailable(): void
    {
        Appointment::factory()->create(['doctor_id' => $this->doctor->id, 'scheduled_at' => Carbon::parse('2030-03-10 09:30', 'Asia/Dhaka')]);

        $slots = collect($this->availability('2030-03-10')->json('data.slots'));
        $this->assertFalse($slots->firstWhere('time', '09:30')['available']);
        $this->assertTrue($slots->firstWhere('time', '10:00')['available']);
    }

    public function test_time_off_closes_the_days_with_reason(): void
    {
        $this->actingAs($this->doctor)->postJson("/api/v1/doctors/{$this->doctor->id}/time-off", [
            'starts_on' => '2030-03-10', 'ends_on' => '2030-03-11', 'reason' => 'Conference',
        ])->assertCreated();

        $this->availability('2030-03-10')->assertJsonPath('data.open', false)->assertJsonPath('data.reason', 'Conference');
        $this->availability('2030-03-12')->assertJsonPath('data.open', true);

        $this->actingAs($this->patient)->getJson("/api/v1/directory/doctors/{$this->doctor->id}/schedule")
            ->assertOk()
            ->assertJsonPath('data.working_weekdays', [0, 1, 2, 3, 4, 6])
            ->assertJsonPath('data.time_off.0.starts_on', '2030-03-10');
    }

    public function test_booking_must_fit_the_schedule(): void
    {
        $this->book('2030-03-15', '10:00')->assertUnprocessable()->assertJsonValidationErrors('scheduled_at'); // Friday
        $this->book('2030-03-10', '08:00')->assertUnprocessable()->assertJsonValidationErrors('scheduled_at'); // before hours
        $this->book('2030-03-10', '09:15')->assertUnprocessable()->assertJsonValidationErrors('scheduled_at'); // off the grid
        $this->book('2030-03-10', '09:30')->assertCreated();
    }

    public function test_booking_on_time_off_is_refused(): void
    {
        $this->actingAs($this->doctor)->postJson("/api/v1/doctors/{$this->doctor->id}/time-off", ['starts_on' => '2030-03-10', 'ends_on' => '2030-03-10']);

        $this->book('2030-03-10', '10:00')->assertUnprocessable()->assertJsonPath('errors.scheduled_at.0', 'The doctor is not available on this day.');
    }

    public function test_only_admin_or_the_doctor_manage_the_schedule(): void
    {
        $body = ['slot_minutes' => 30, 'days' => [['weekday' => 0, 'start' => '09:00', 'end' => '12:00']]];

        $this->saveSchedule($body, User::factory()->doctor()->create())->assertForbidden();
        $this->saveSchedule($body, $this->patient)->assertForbidden();
        $this->saveSchedule($body, User::factory()->admin()->create())->assertOk();
        $this->actingAs($this->patient)->postJson("/api/v1/doctors/{$this->doctor->id}/time-off", ['starts_on' => '2030-03-10', 'ends_on' => '2030-03-10'])->assertForbidden();
    }

    public function test_schedule_validation(): void
    {
        $this->saveSchedule(['slot_minutes' => 25, 'days' => []])->assertUnprocessable()->assertJsonValidationErrors('slot_minutes');
        $this->saveSchedule(['slot_minutes' => 30, 'days' => [['weekday' => 0, 'start' => '12:00', 'end' => '09:00']]])
            ->assertUnprocessable()->assertJsonValidationErrors('days.0.end');
        $this->saveSchedule(['slot_minutes' => 30, 'days' => [['weekday' => 0, 'start' => '09:00', 'end' => '12:00', 'break_start' => '13:00', 'break_end' => '14:00']]])
            ->assertUnprocessable()->assertJsonValidationErrors('days.0.break_start');
        $this->saveSchedule(['slot_minutes' => 30, 'days' => [['weekday' => 0, 'start' => '09:00', 'end' => '10:00'], ['weekday' => 0, 'start' => '11:00', 'end' => '12:00']]])
            ->assertUnprocessable()->assertJsonValidationErrors('days.1.weekday');
    }

    public function test_time_off_can_be_removed(): void
    {
        $id = $this->actingAs($this->doctor)->postJson("/api/v1/doctors/{$this->doctor->id}/time-off", ['starts_on' => '2030-03-10', 'ends_on' => '2030-03-10'])->json('data.id');

        $this->actingAs($this->doctor)->deleteJson("/api/v1/doctors/{$this->doctor->id}/time-off/{$id}")->assertNoContent();
        $this->availability('2030-03-10')->assertJsonPath('data.open', true);
    }

    public function test_admin_doctor_list_includes_schedule_summary(): void
    {
        $this->actingAs(User::factory()->admin()->create())->getJson('/api/v1/admin/doctors')
            ->assertOk()
            ->assertJsonPath('data.0.id', $this->doctor->id)
            ->assertJsonPath('data.0.schedule.custom', false)
            ->assertJsonPath('data.0.schedule.slot_minutes', 30);
    }
}
