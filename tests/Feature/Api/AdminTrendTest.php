<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AdminTrendTest extends TestCase
{
    use RefreshDatabase;

    public function test_completed_daily_covers_last_30_clinic_days(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-11-26 12:00:00', 'UTC')); // 18:00 in Dhaka
        $doctor = User::factory()->doctor()->create();
        $make = fn (string $utc, AppointmentStatus $s = AppointmentStatus::Completed) => Appointment::factory()->status($s)
            ->create(['doctor_id' => $doctor->id, 'scheduled_at' => Carbon::parse($utc, 'UTC')]);

        $make('2026-11-26 04:00:00');                       // today (Dhaka)
        $make('2026-11-25 19:30:00');                       // 01:30 on 26 Nov in Dhaka → today, not yesterday
        $make('2026-11-20 06:00:00');
        $make('2026-11-20 07:00:00', AppointmentStatus::Cancelled); // not completed
        $make('2026-10-20 06:00:00');                       // older than 30 days

        $daily = $this->actingAs(User::factory()->admin()->create())
            ->getJson('/api/v1/admin/stats')->assertOk()->json('data.completed_daily');

        $this->assertCount(30, $daily);
        $this->assertSame(['date' => '2026-10-28', 'count' => 0], $daily[0]);
        $this->assertSame(['date' => '2026-11-26', 'count' => 2], $daily[29]);
        $this->assertSame(1, collect($daily)->firstWhere('date', '2026-11-20')['count']);
        $this->assertSame(3, collect($daily)->sum('count'));
    }
}
