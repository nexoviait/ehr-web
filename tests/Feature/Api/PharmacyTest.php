<?php

namespace Tests\Feature\Api;

use App\Models\Prescription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class PharmacyTest extends TestCase
{
    use RefreshDatabase;

    private User $pharmacist;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pharmacist = User::factory()->pharmacist()->create();
    }

    public function test_pharmacist_dispenses_by_code(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => $rx->code])
            ->assertOk()
            ->assertJsonPath('data.status', 'dispensed')
            ->assertJsonPath('data.dispensed_by.id', $this->pharmacist->id);

        $this->assertNotNull($rx->fresh()->dispensed_at);
        $this->assertDatabaseHas('access_logs', [
            'actor_id' => $this->pharmacist->id, 'action' => 'UPDATE', 'entity' => 'prescriptions', 'entity_id' => $rx->id,
        ]);
    }

    public function test_second_dispense_returns_409(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => $rx->code])->assertOk();
        $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => $rx->code])
            ->assertStatus(409)
            ->assertJsonPath('message', 'Prescription is already dispensed.');
    }

    public function test_dispense_expired_returns_409(): void
    {
        Carbon::setTestNow(now()->subMonths(4));
        $rx = Prescription::factory()->create();
        Carbon::setTestNow();

        $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => $rx->code])
            ->assertStatus(409)
            ->assertJsonPath('message', 'Prescription expired on '.$rx->expires_at->setTimezone(config('app.clinic_timezone'))->format('j M Y').'.');
        $this->assertSame('issued', $rx->fresh()->status->value);
    }

    public function test_dispense_unknown_code_404(): void
    {
        $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => 'RX-ZZZZZZ'])
            ->assertNotFound();
    }

    public function test_doctor_cannot_dispense(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs(User::factory()->doctor()->create())->postJson('/api/v1/prescriptions/dispense', ['code' => $rx->code])
            ->assertForbidden();
    }

    public function test_old_id_based_dispense_route_is_gone(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs($this->pharmacist)->postJson("/api/v1/prescriptions/{$rx->id}/dispense")->assertNotFound();
        $this->assertSame('issued', $rx->fresh()->status->value);
    }

    public function test_lookup_by_code_is_case_insensitive_and_prefix_optional(): void
    {
        $rx = Prescription::factory()->create();
        $bare = strtolower(substr($rx->code, 3));

        $this->actingAs($this->pharmacist)->getJson("/api/v1/prescriptions/lookup?code={$bare}")
            ->assertOk()
            ->assertJsonPath('data.id', $rx->id)
            ->assertJsonPath('data.code', $rx->code)
            ->assertJsonPath('data.is_expired', false);
    }

    public function test_lookup_unknown_code_404(): void
    {
        $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions/lookup?code=RX-ZZZZZZ')->assertNotFound();
    }

    public function test_lookup_is_pharmacy_only(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs(User::find($rx->doctor_id))->getJson("/api/v1/prescriptions/lookup?code={$rx->code}")->assertForbidden();
    }

    public function test_lookup_writes_view_audit_without_the_code(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs($this->pharmacist)->getJson("/api/v1/prescriptions/lookup?code={$rx->code}")->assertOk();

        $this->assertDatabaseHas('access_logs', ['actor_id' => $this->pharmacist->id, 'action' => 'VIEW', 'entity_id' => $rx->id]);
        $admin = User::factory()->admin()->create();
        $this->assertStringNotContainsString($rx->code, $this->actingAs($admin)->getJson('/api/v1/admin/audit-logs')->getContent());
    }

    public function test_pharmacy_queue_never_contains_codes(): void
    {
        $rx = Prescription::factory()->create();

        $this->assertStringNotContainsString($rx->code, $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions')->getContent());
    }

    public function test_lookup_accepts_code_typed_without_hyphen_or_with_spaces(): void
    {
        $rx = Prescription::factory()->create();
        $bare = substr($rx->code, 3);

        foreach (['RX'.$bare, 'rx '.$bare, ' '.substr($bare, 0, 3).'-'.substr($bare, 3)] as $typed) {
            $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions/lookup?code='.urlencode($typed))
                ->assertOk()->assertJsonPath('data.id', $rx->id);
        }
    }

    public function test_failed_lookups_are_audited(): void
    {
        $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions/lookup?code=RX-ZZZZZZ')->assertNotFound();

        $this->assertDatabaseHas('access_logs', ['actor_id' => $this->pharmacist->id, 'action' => 'LOOKUP_FAILED', 'entity' => 'prescriptions']);
    }

    public function test_code_guessing_is_rate_limited(): void
    {
        for ($i = 0; $i < 20; $i++) {
            $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions/lookup?code=RX-ZZZZZ'.$i)->assertNotFound();
        }

        $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions/lookup?code=RX-ZZZZZZ')->assertStatus(429);
        $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', ['code' => 'RX-ZZZZZZ'])->assertStatus(429);
    }
}
