<?php

namespace Tests\Feature\Api;

use App\Enums\PrescriptionStatus;
use App\Models\Medicine;
use App\Models\Prescription;
use App\Models\StockBatch;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Smart dispensing against a prescription, walk-in (POS) sales, receipts and the sales list. */
class PharmacySalesTest extends TestCase
{
    use RefreshDatabase;

    private User $pharmacist;

    private Medicine $napa;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pharmacist = User::factory()->pharmacist()->create();
        $this->napa = Medicine::factory()->create(['name' => 'Napa', 'generic_name' => 'Paracetamol', 'strength' => '500mg', 'sale_price' => '1.20', 'is_otc' => true]);
    }

    private function rx(): Prescription
    {
        return Prescription::factory()
            ->withMedicine('Paracetamol 500mg', ['dosage' => '1+0+1', 'duration' => '5 days', 'position' => 0])
            ->withMedicine('Fexo 120mg', ['dosage' => '0+0+1', 'duration' => '7 days', 'position' => 1])
            ->create();
    }

    private function dispense(Prescription $rx, array $items, array $extra = [])
    {
        return $this->actingAs($this->pharmacist)->postJson('/api/v1/prescriptions/dispense', [
            'code' => $rx->code, 'items' => $items, 'payment_method' => 'cash', ...$extra,
        ]);
    }

    public function test_lookup_plans_each_prescribed_line_with_matches_and_a_suggested_quantity(): void
    {
        StockBatch::factory()->for($this->napa)->quantity(40)->create();
        $fexo = Medicine::factory()->create(['name' => 'Fexo', 'generic_name' => 'Fexofenadine', 'strength' => '120mg']);
        Medicine::factory()->create(['name' => 'Unrelated', 'generic_name' => 'Omeprazole', 'strength' => '20mg']);
        $rx = $this->rx();

        $response = $this->actingAs($this->pharmacist)->getJson('/api/v1/prescriptions/lookup?code='.$rx->code)->assertOk();

        $response->assertJsonCount(2, 'plan')
            ->assertJsonPath('plan.0.prescription_item_id', $rx->items[0]->id)
            ->assertJsonPath('plan.0.suggested_quantity', 10)
            ->assertJsonPath('plan.0.matches.0.id', $this->napa->id)
            ->assertJsonPath('plan.0.matches.0.on_hand', 40)
            ->assertJsonPath('plan.1.suggested_quantity', 7)
            ->assertJsonPath('plan.1.matches.0.id', $fexo->id)
            ->assertJsonCount(1, 'plan.1.matches');
    }

    public function test_dispensing_bills_at_mrp_and_takes_the_earliest_expiry_first(): void
    {
        $late = StockBatch::factory()->for($this->napa)->quantity(100)->create(['batch_no' => 'LATE', 'expires_on' => now()->addYear()->toDateString(), 'sale_price' => '1.20', 'unit_cost' => '0.80']);
        $soon = StockBatch::factory()->for($this->napa)->quantity(6)->create(['batch_no' => 'SOON', 'expires_on' => now()->addMonths(2)->toDateString(), 'sale_price' => '1.00', 'unit_cost' => '0.70']);
        $rx = $this->rx();

        $response = $this->dispense($rx, [['prescription_item_id' => $rx->items[0]->id, 'medicine_id' => $this->napa->id, 'quantity' => 10]], ['discount' => '0.80'])
            ->assertOk()
            ->assertJsonPath('data.status', 'dispensed')
            ->assertJsonPath('sale.subtotal', '10.80')   // 6 × 1.00 + 4 × 1.20
            ->assertJsonPath('sale.discount', '0.80')
            ->assertJsonPath('sale.total', '10.00')
            ->assertJsonPath('sale.cost', '7.40')        // 6 × 0.70 + 4 × 0.80
            ->assertJsonPath('sale.payment_method', 'cash')
            ->assertJsonCount(2, 'sale.items')
            ->assertJsonPath('sale.items.0.batch_no', 'SOON');

        $this->assertMatchesRegularExpression('/^INV-\d{6}-[A-Z0-9]{5}$/', $response->json('sale.invoice_no'));
        $this->assertSame(0, $soon->fresh()->quantity_on_hand);
        $this->assertSame(96, $late->fresh()->quantity_on_hand);
        $this->assertSame(2, StockMovement::where('type', 'dispense')->count());
    }

    public function test_expired_stock_is_never_sold_and_a_short_line_changes_nothing(): void
    {
        StockBatch::factory()->for($this->napa)->quantity(50)->create(['expires_on' => now()->subDay()->toDateString()]);
        StockBatch::factory()->for($this->napa)->quantity(5)->create();
        $rx = $this->rx();

        $this->dispense($rx, [['prescription_item_id' => $rx->items[0]->id, 'medicine_id' => $this->napa->id, 'quantity' => 8]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.quantity' => 'Only 5 of Napa 500mg Tablet in stock.']);

        $this->assertSame(PrescriptionStatus::Issued, $rx->fresh()->status);
        $this->assertSame(0, StockMovement::count());
    }

    public function test_dispensing_rejects_a_bad_bill(): void
    {
        StockBatch::factory()->for($this->napa)->quantity(50)->create();
        $rx = $this->rx();
        $other = $this->rx();

        $this->dispense($rx, [['prescription_item_id' => $rx->items[0]->id, 'medicine_id' => $this->napa->id, 'quantity' => 2]], ['discount' => '99'])
            ->assertUnprocessable()->assertJsonValidationErrors('discount');
        $this->dispense($rx, [['prescription_item_id' => $other->items[0]->id, 'medicine_id' => $this->napa->id, 'quantity' => 2]])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.prescription_item_id');
        $this->dispense($rx, [['medicine_id' => $this->napa->id, 'quantity' => 2]], ['payment_method' => 'cheque'])
            ->assertUnprocessable()->assertJsonValidationErrors('payment_method');
    }

    public function test_walk_in_sale_of_otc_medicine(): void
    {
        StockBatch::factory()->for($this->napa)->quantity(30)->create(['sale_price' => '1.20']);

        $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/sales', [
            'customer_name' => 'Walk-in Karim', 'customer_phone' => '01700000000',
            'items' => [['medicine_id' => $this->napa->id, 'quantity' => 10]],
            'payment_method' => 'bkash',
        ])
            ->assertCreated()
            ->assertJsonPath('data.total', '12.00')
            ->assertJsonPath('data.type', 'walk_in')
            ->assertJsonPath('data.payment_method', 'bkash')
            ->assertJsonPath('data.items.0.medicine_name', 'Napa 500mg Tablet');

        $this->assertSame(20, StockBatch::first()->quantity_on_hand);
        $this->assertSame('sale', StockMovement::first()->type->value);
    }

    public function test_prescription_only_medicine_cannot_be_sold_walk_in(): void
    {
        $antibiotic = Medicine::factory()->prescriptionOnly()->create(['name' => 'Moxacil']);
        StockBatch::factory()->for($antibiotic)->quantity(30)->create();

        $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/sales', [
            'items' => [['medicine_id' => $antibiotic->id, 'quantity' => 2]], 'payment_method' => 'cash',
        ])->assertUnprocessable()->assertJsonValidationErrors('items.0.medicine_id');
    }

    public function test_receipt_and_sales_list(): void
    {
        StockBatch::factory()->for($this->napa)->quantity(30)->create();
        $saleId = $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/sales', [
            'items' => [['medicine_id' => $this->napa->id, 'quantity' => 2]], 'payment_method' => 'cash',
        ])->json('data.id');
        $rx = $this->rx();
        $this->dispense($rx, [['prescription_item_id' => $rx->items[0]->id, 'medicine_id' => $this->napa->id, 'quantity' => 4]]);

        $pdf = $this->actingAs($this->pharmacist)->get("/api/v1/pharmacy/sales/{$saleId}/receipt")->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());

        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/sales')->assertOk()->assertJsonCount(2, 'data');
        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/sales?type=dispense')
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.type', 'dispense');
        $this->actingAs(User::factory()->patient()->create())->getJson('/api/v1/pharmacy/sales')->assertForbidden();
    }
}
