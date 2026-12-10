<?php

namespace Tests\Feature\Api;

use App\Models\Medicine;
use App\Models\Prescription;
use App\Models\StockBatch;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** The pharmacy dashboard numbers, alerts and the sales / stock reports. */
class PharmacyReportTest extends TestCase
{
    use RefreshDatabase;

    private User $pharmacist;

    private Medicine $napa;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pharmacist = User::factory()->pharmacist()->create();
        $this->napa = Medicine::factory()->create(['name' => 'Napa', 'strength' => '500mg', 'reorder_level' => 20, 'sale_price' => '2.00']);
        StockBatch::factory()->for($this->napa)->quantity(100)->create(['unit_cost' => '1.50', 'sale_price' => '2.00']);
    }

    private function sell(int $qty, string $payment = 'cash', string $discount = '0')
    {
        return $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/sales', [
            'items' => [['medicine_id' => $this->napa->id, 'quantity' => $qty]], 'payment_method' => $payment, 'discount' => $discount,
        ])->assertCreated();
    }

    public function test_overview_brings_sales_queue_and_stock_alerts_together(): void
    {
        $this->sell(10);                                   // ৳20 today
        $gone = Medicine::factory()->create(['name' => 'Gone', 'reorder_level' => 5]); // sold out
        StockBatch::factory()->for($gone)->quantity(0)->create();
        Medicine::factory()->create(['name' => 'Never stocked']); // catalogue only: no alert
        $soon = Medicine::factory()->create(['name' => 'Soon', 'strength' => '20mg', 'reorder_level' => 1]);
        StockBatch::factory()->for($soon)->quantity(8)->create(['expires_on' => now()->addDays(20)->toDateString(), 'unit_cost' => '1.00', 'sale_price' => '3.00']);
        $old = Medicine::factory()->create(['name' => 'Old', 'reorder_level' => 1]);
        StockBatch::factory()->for($old)->quantity(4)->create(['expires_on' => now()->subDays(3)->toDateString()]);
        Prescription::factory()->create();                // waiting at the counter

        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/overview')
            ->assertOk()
            ->assertJsonPath('data.sales_today.count', 1)
            ->assertJsonPath('data.sales_today.total', '20.00')
            ->assertJsonPath('data.awaiting_dispensing', 1)
            ->assertJsonPath('data.stock.out_of_stock', 2)          // Gone and Old (expired doesn't count)
            ->assertJsonPath('data.stock.expiring_30', 1)
            ->assertJsonPath('data.stock.expired_batches', 1)
            ->assertJsonPath('data.stock.value_cost', '143.00')     // sellable only: 90 × 1.50 + 8 × 1.00 (expired stock is a loss, not an asset)
            ->assertJsonPath('data.alerts.expiring.0.medicine', 'Soon 20mg Tablet')
            ->assertJsonPath('data.alerts.expiring.0.days_left', 20)
            ->assertJsonPath('data.alerts.expired.0.quantity', 4)
            ->assertJsonCount(7, 'data.sales_last_7_days')
            ->assertJsonPath('data.top_medicines.0.quantity', 10);
    }

    public function test_sales_report_totals_profit_payments_and_exports(): void
    {
        Carbon::setTestNow(now()->subDays(2));
        $this->sell(10, 'cash');                 // 20.00, cost 15.00
        Carbon::setTestNow();
        $this->sell(5, 'bkash', '1.00');         // 10.00 − 1.00 = 9.00, cost 7.50
        $from = now(config('app.clinic_timezone'))->subDays(6)->toDateString();
        $to = now(config('app.clinic_timezone'))->toDateString();

        $this->actingAs($this->pharmacist)->getJson("/api/v1/pharmacy/reports/sales?from={$from}&to={$to}")
            ->assertOk()
            ->assertJsonPath('data.totals.count', 2)
            ->assertJsonPath('data.totals.total', '29.00')
            ->assertJsonPath('data.totals.discount', '1.00')
            ->assertJsonPath('data.totals.cost', '22.50')
            ->assertJsonPath('data.totals.profit', '6.50')
            ->assertJsonPath('data.totals.units', 15)
            ->assertJsonCount(7, 'data.by_day')
            ->assertJsonPath('data.by_payment.0.method', 'cash')
            ->assertJsonPath('data.top_medicines.0.quantity', 15);

        $csv = $this->actingAs($this->pharmacist)->get("/api/v1/pharmacy/reports/sales?from={$from}&to={$to}&format=csv")->assertOk();
        $this->assertStringContainsString('text/csv', $csv->headers->get('Content-Type'));
        $this->assertStringContainsString('Date,Bills,"Sales (BDT)"', $csv->streamedContent());
        $this->assertStringContainsString('Total,2,29.00,22.50,6.50', $csv->streamedContent());

        $pdf = $this->actingAs($this->pharmacist)->get("/api/v1/pharmacy/reports/sales?from={$from}&to={$to}&format=pdf")->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());

        $this->actingAs($this->pharmacist)->getJson("/api/v1/pharmacy/reports/sales?from={$to}&to={$from}")
            ->assertUnprocessable()->assertJsonValidationErrors('to');
    }

    public function test_stock_report_and_csv(): void
    {
        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/reports/stock')
            ->assertOk()
            ->assertJsonPath('data.totals.value_cost', '150.00')
            ->assertJsonPath('data.totals.value_retail', '200.00')
            ->assertJsonPath('data.items.0.name', 'Napa 500mg Tablet')
            ->assertJsonPath('data.items.0.on_hand', 100);

        $csv = $this->actingAs($this->pharmacist)->get('/api/v1/pharmacy/reports/stock?format=csv')->assertOk();
        $this->assertStringContainsString('Napa 500mg Tablet', $csv->streamedContent());
    }

    public function test_reports_are_for_pharmacy_staff(): void
    {
        $this->actingAs(User::factory()->patient()->create())->getJson('/api/v1/pharmacy/overview')->assertForbidden();
        $this->actingAs(User::factory()->doctor()->create())->getJson('/api/v1/pharmacy/reports/sales')->assertForbidden();
    }
}
