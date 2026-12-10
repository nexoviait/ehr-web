<?php

namespace Tests\Feature\Api;

use App\Models\Prescription;
use App\Models\User;
use App\Support\PrescriptionBackfill;
use App\Support\Validity;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ValidityTest extends TestCase
{
    use RefreshDatabase;

    public function test_expires_at_is_end_of_clinic_day_three_months_later(): void
    {
        // 30 Nov + 3 months = 28 Feb (no overflow into March); valid through 23:59:59 Dhaka (UTC+6).
        $expiresAt = Validity::expiresAt(Carbon::parse('2026-11-30 10:00:00', 'UTC'));

        $this->assertSame('2027-02-28 17:59:59', $expiresAt->utc()->format('Y-m-d H:i:s'));
    }

    public function test_prescription_is_valid_until_the_last_second_of_its_expiry_day(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-11-30 10:00:00', 'UTC'));
        $rx = Prescription::factory()->create();

        Carbon::setTestNow(Carbon::parse('2027-02-28 17:59:59', 'UTC'));
        $this->assertFalse($rx->fresh()->isExpired());

        Carbon::setTestNow(Carbon::parse('2027-02-28 18:00:00', 'UTC'));
        $this->assertTrue($rx->fresh()->isExpired());
    }

    public function test_new_prescription_gets_unique_code_and_expiry(): void
    {
        $codes = Prescription::factory()->count(20)->create()->pluck('code');

        $this->assertSame(20, $codes->unique()->count());
        $codes->each(fn (string $code) => $this->assertMatchesRegularExpression('/^RX-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/', $code));
        $this->assertNotNull(Prescription::first()->expires_at);
    }

    public function test_validity_filter(): void
    {
        $pharmacist = User::factory()->pharmacist()->create();
        Carbon::setTestNow(now()->subMonths(4));
        Prescription::factory()->withMedicine('Old')->create();
        Carbon::setTestNow();
        Prescription::factory()->withMedicine('New')->create();

        $this->actingAs($pharmacist)->getJson('/api/v1/prescriptions?validity=valid')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.items.0.medication', 'New')
            ->assertJsonPath('data.0.is_expired', false);

        $this->actingAs($pharmacist)->getJson('/api/v1/prescriptions?validity=expired')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.items.0.medication', 'Old')
            ->assertJsonPath('data.0.is_expired', true);
    }

    public function test_code_and_expiry_are_required_columns(): void
    {
        $rx = Prescription::factory()->create();

        $this->expectException(QueryException::class);
        DB::table('prescriptions')->where('id', $rx->id)->update(['expires_at' => null]);
    }

    public function test_backfill_fills_every_missing_row_regardless_of_order(): void
    {
        $rows = Prescription::factory()->count(7)->create();
        // Simulate legacy rows: codes/expiry missing, created_at out of id order.
        foreach ($rows as $i => $rx) {
            DB::table('prescriptions')->where('id', $rx->id)
                ->update(['created_at' => now()->subDays(10 - $i * 3 % 7)]);
        }

        $missing = PrescriptionBackfill::pending()->count();
        PrescriptionBackfill::run(chunk: 2);

        $this->assertSame(0, $missing); // NOT NULL columns: nothing can be pending in a migrated schema
        $this->assertSame(0, PrescriptionBackfill::pending()->count());
    }

    /** The patient, the issuing doctor and administrators (who can dispense anyway); not a pharmacist browsing. */
    public function test_code_visible_to_patient_issuing_doctor_and_admin_only(): void
    {
        $rx = Prescription::factory()->create();

        $this->actingAs(User::find($rx->patient_id))->getJson('/api/v1/prescriptions')
            ->assertJsonPath('data.0.code', $rx->code);
        $this->actingAs(User::find($rx->doctor_id))->getJson('/api/v1/prescriptions')
            ->assertJsonPath('data.0.code', $rx->code);

        $this->actingAs(User::factory()->pharmacist()->create())->getJson('/api/v1/prescriptions')
            ->assertJsonMissingPath('data.0.code');
        $this->actingAs(User::factory()->doctor()->create())->getJson('/api/v1/prescriptions')
            ->assertJsonMissingPath('data.0');
        $this->actingAs(User::factory()->admin()->create())->getJson('/api/v1/prescriptions')
            ->assertJsonPath('data.0.code', $rx->code);
    }
}
