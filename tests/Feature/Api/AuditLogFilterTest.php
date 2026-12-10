<?php

namespace Tests\Feature\Api;

use App\Models\AccessLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AuditLogFilterTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $doctor;

    private User $patient;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
        $this->doctor = User::factory()->doctor()->create(['name' => 'Dr Nusrat Filter']);
        $this->patient = User::factory()->patient()->create(['name' => 'Karim Searchable']);

        Carbon::setTestNow('2026-11-20 06:00:00');
        AccessLog::create(['actor_id' => $this->doctor->id, 'action' => 'INSERT', 'entity' => 'medical_records', 'patient_id' => $this->patient->id]);
        Carbon::setTestNow('2026-11-24 06:00:00');
        AccessLog::create(['actor_id' => $this->doctor->id, 'action' => 'VIEW', 'entity' => 'test_reports', 'patient_id' => $this->patient->id]);
        AccessLog::create(['actor_id' => null, 'action' => 'INSERT', 'entity' => 'prescriptions']);
        Carbon::setTestNow();
    }

    private function logs(string $query)
    {
        return $this->actingAs($this->admin)->getJson('/api/v1/admin/audit-logs?'.$query)->assertOk();
    }

    public function test_filter_by_action_and_record_type(): void
    {
        $this->logs('action=VIEW')->assertJsonCount(1, 'data')->assertJsonPath('data.0.entity', 'test_reports');
        $this->logs('entity=medical_records')->assertJsonCount(1, 'data')->assertJsonPath('data.0.action', 'INSERT');
    }

    public function test_search_matches_user_or_patient_name(): void
    {
        $this->logs('search=Nusrat')->assertJsonCount(2, 'data');
        $this->logs('search=Searchable')->assertJsonCount(2, 'data');
        $this->logs('search=nobody')->assertJsonCount(0, 'data');
    }

    public function test_date_range_uses_clinic_calendar_days(): void
    {
        $this->logs('from=2026-11-21&to=2026-11-24')->assertJsonCount(2, 'data');
        $this->logs('to=2026-11-20')->assertJsonCount(1, 'data');
    }

    public function test_per_page_and_invalid_filters(): void
    {
        $this->logs('per_page=1')->assertJsonCount(1, 'data')->assertJsonPath('meta.total', 3);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/audit-logs?action=HACK')->assertUnprocessable();
    }
}
