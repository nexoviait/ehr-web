<?php

namespace Tests\Feature\Api;

use App\Models\TestReport;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class LabDashboardTest extends TestCase
{
    use RefreshDatabase;

    private User $lab;

    protected function setUp(): void
    {
        parent::setUp();
        // 29 Nov 2026, 12:00 in Dhaka (06:00 UTC).
        Carbon::setTestNow('2026-11-29 06:00:00');
        $this->lab = User::factory()->lab()->create();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /** A report entered by $by at a clinic-time moment, with $abnormal flagged values out of three. */
    private function report(string $enteredAt, string $test, int $abnormal = 0, ?User $by = null, ?User $patient = null): TestReport
    {
        $report = TestReport::factory()->create([
            'uploaded_by' => ($by ?? $this->lab)->id,
            'patient_id' => ($patient ?? User::factory()->patient()->create())->id,
            'test_name' => $test,
            'reported_on' => substr($enteredAt, 0, 10),
            'created_at' => CarbonImmutable::parse($enteredAt, config('app.clinic_timezone')),
        ]);
        $report->saveResults(array_map(fn (int $i) => [
            'parameter' => "P{$i}", 'value' => $i < $abnormal ? '99' : '5', 'unit' => null, 'reference_range' => '1-10',
        ], range(0, 2)));

        return $report;
    }

    public function test_overview_counts_the_labs_own_work(): void
    {
        $patient = User::factory()->patient()->create(['name' => 'Rahim Uddin']);
        $flagged = $this->report('2026-11-29 09:00', 'Complete Blood Count', 2, patient: $patient);
        $this->report('2026-11-29 10:00', 'Lipid Profile', 0, patient: $patient);
        $this->report('2026-11-27 11:00', 'Complete Blood Count', 1);
        $this->report('2026-11-10 11:00', 'Thyroid Profile', 0);
        $this->report('2026-10-01 11:00', 'Old Test', 3);                                      // outside 30 days
        $this->report('2026-11-29 09:30', 'Someone else', 1, User::factory()->lab()->create()); // another technician

        $this->actingAs($this->lab)->getJson('/api/v1/lab/overview')
            ->assertOk()
            ->assertJsonPath('data.date', '2026-11-29')
            ->assertJsonPath('data.today', ['count' => 2, 'abnormal' => 1])
            ->assertJsonPath('data.week_total', 3)
            ->assertJsonPath('data.week_abnormal', 2)
            ->assertJsonPath('data.month_total', 4)
            ->assertJsonPath('data.patients_month', 3)
            ->assertJsonCount(7, 'data.daily')
            ->assertJsonPath('data.daily.6', ['date' => '2026-11-29', 'count' => 2, 'abnormal' => 1])
            ->assertJsonPath('data.daily.4', ['date' => '2026-11-27', 'count' => 1, 'abnormal' => 1])
            ->assertJsonCount(2, 'data.flagged')
            ->assertJsonPath('data.flagged.0.id', $flagged->id)
            ->assertJsonPath('data.flagged.0.patient.name', 'Rahim Uddin')
            ->assertJsonPath('data.flagged.0.abnormal', 2)
            ->assertJsonPath('data.top_tests.0', ['name' => 'Complete Blood Count', 'count' => 2]);
    }

    public function test_administrators_see_every_technicians_work(): void
    {
        $this->report('2026-11-29 09:00', 'CBC', 1);
        $this->report('2026-11-29 09:30', 'CBC', 0, User::factory()->lab()->create());

        $this->actingAs(User::factory()->admin()->create())->getJson('/api/v1/lab/overview')
            ->assertOk()->assertJsonPath('data.today.count', 2);
    }

    public function test_only_the_lab_desk_sees_the_overview(): void
    {
        $this->getJson('/api/v1/lab/overview')->assertUnauthorized();
        $this->actingAs(User::factory()->doctor()->create())->getJson('/api/v1/lab/overview')->assertForbidden();
    }
}
