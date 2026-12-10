<?php

namespace Tests\Feature\Api;

use App\Models\Medicine;
use App\Models\StockBatch;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Catalogue, batch stock, suppliers, purchases, adjustments and the stock ledger. */
class PharmacyStockTest extends TestCase
{
    use RefreshDatabase;

    private User $pharmacist;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pharmacist = User::factory()->pharmacist()->create();
    }

    private function as(?User $user = null): static
    {
        return $this->actingAs($user ?? $this->pharmacist);
    }

    private function napa(array $overrides = []): array
    {
        return [
            'name' => 'Napa', 'generic_name' => 'Paracetamol', 'strength' => '500mg', 'form' => 'tablet',
            'manufacturer' => 'Beximco', 'barcode' => '8941100500012', 'sale_price' => '1.20', 'reorder_level' => 50, 'is_otc' => true,
            ...$overrides,
        ];
    }

    private function purchase(Medicine $medicine, array $line = [], array $body = [])
    {
        return $this->as()->postJson('/api/v1/pharmacy/purchases', [
            'supplier_id' => Supplier::factory()->create()->id,
            'invoice_no' => 'SUP-1001',
            'purchased_on' => now()->toDateString(),
            'items' => [[
                'medicine_id' => $medicine->id, 'batch_no' => 'B-01', 'expires_on' => now()->addYear()->toDateString(),
                'quantity' => 100, 'unit_cost' => '0.80', 'sale_price' => '1.20', ...$line,
            ]],
            ...$body,
        ]);
    }

    public function test_pharmacist_adds_a_medicine_and_finds_it_by_generic_name(): void
    {
        $this->as()->postJson('/api/v1/pharmacy/medicines', $this->napa())
            ->assertCreated()
            ->assertJsonPath('data.name', 'Napa')
            ->assertJsonPath('data.display_name', 'Napa 500mg Tablet')
            ->assertJsonPath('data.sale_price', '1.20')
            ->assertJsonPath('data.on_hand', 0)
            ->assertJsonPath('data.stock_status', 'out');

        $this->as()->getJson('/api/v1/pharmacy/medicines?search=paracet')->assertOk()->assertJsonCount(1, 'data');
        $this->as()->getJson('/api/v1/pharmacy/medicines?search=8941100500012')->assertJsonCount(1, 'data');
    }

    public function test_medicine_validation(): void
    {
        $this->as()->postJson('/api/v1/pharmacy/medicines', $this->napa());

        $this->as()->postJson('/api/v1/pharmacy/medicines', $this->napa(['barcode' => null]))
            ->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->as()->postJson('/api/v1/pharmacy/medicines', $this->napa(['name' => 'Ace', 'barcode' => '8941100500012']))
            ->assertUnprocessable()->assertJsonValidationErrors('barcode');
        $this->as()->postJson('/api/v1/pharmacy/medicines', $this->napa(['name' => 'Ace', 'barcode' => null, 'sale_price' => '-1', 'form' => 'potion']))
            ->assertUnprocessable()->assertJsonValidationErrors(['sale_price', 'form']);
    }

    public function test_purchase_adds_batches_and_writes_the_ledger(): void
    {
        $napa = Medicine::factory()->create(['sale_price' => '1.20']);

        $this->purchase($napa, [], ['items' => [
            ['medicine_id' => $napa->id, 'batch_no' => 'B-01', 'expires_on' => now()->addMonths(6)->toDateString(), 'quantity' => 100, 'unit_cost' => '0.80', 'sale_price' => '1.20'],
            ['medicine_id' => $napa->id, 'batch_no' => 'B-02', 'expires_on' => now()->addYear()->toDateString(), 'quantity' => 50, 'unit_cost' => '0.85'],
        ]])
            ->assertCreated()
            ->assertJsonPath('data.total_cost', '122.50')
            ->assertJsonCount(2, 'data.items');

        $this->as()->getJson("/api/v1/pharmacy/medicines/{$napa->id}")
            ->assertOk()
            ->assertJsonPath('data.on_hand', 150)
            ->assertJsonCount(2, 'data.batches')
            ->assertJsonPath('data.batches.0.batch_no', 'B-01');

        // A batch without its own MRP sells at the catalogue price.
        $this->assertSame('1.20', StockBatch::where('batch_no', 'B-02')->first()->sale_price);

        $this->as()->getJson("/api/v1/pharmacy/stock-movements?medicine_id={$napa->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.type', 'purchase')
            ->assertJsonPath('data.0.balance_after', 150);
    }

    public function test_an_unpriced_item_needs_an_mrp_on_its_first_delivery_which_becomes_its_price(): void
    {
        $imported = Medicine::factory()->create(['sale_price' => '0.00']);

        $this->purchase($imported, ['sale_price' => null])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.sale_price');
        $this->purchase($imported, ['sale_price' => '0'])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.sale_price');

        $this->purchase($imported, ['sale_price' => '7.50'])->assertCreated();
        $this->assertSame('7.50', $imported->fresh()->sale_price);

        // Later deliveries may leave MRP blank: they sell at the catalogue price.
        $this->purchase($imported, ['sale_price' => null, 'batch_no' => 'B-02'])->assertCreated();
        $this->assertSame('7.50', StockBatch::where('batch_no', 'B-02')->value('sale_price'));
    }

    public function test_purchase_rejects_expired_stock_and_bad_quantities(): void
    {
        $napa = Medicine::factory()->create();

        $this->purchase($napa, ['expires_on' => now()->subDay()->toDateString()])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.expires_on');
        $this->purchase($napa, ['quantity' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
        $this->purchase($napa, [], ['items' => []])
            ->assertUnprocessable()->assertJsonValidationErrors('items');
    }

    public function test_adjustment_takes_stock_out_but_never_below_zero(): void
    {
        $napa = Medicine::factory()->create();
        $this->purchase($napa, ['quantity' => 20]);
        $batch = StockBatch::firstOrFail();

        $this->as()->postJson('/api/v1/pharmacy/stock-adjustments', ['stock_batch_id' => $batch->id, 'quantity' => -5, 'reason' => 'damaged', 'note' => 'Strip torn'])
            ->assertCreated()
            ->assertJsonPath('data.type', 'adjustment')
            ->assertJsonPath('data.quantity', -5)
            ->assertJsonPath('data.balance_after', 15);

        $this->as()->postJson('/api/v1/pharmacy/stock-adjustments', ['stock_batch_id' => $batch->id, 'quantity' => -16, 'reason' => 'damaged'])
            ->assertUnprocessable()->assertJsonValidationErrors('quantity');
        $this->as()->postJson('/api/v1/pharmacy/stock-adjustments', ['stock_batch_id' => $batch->id, 'quantity' => 0, 'reason' => 'count'])
            ->assertUnprocessable()->assertJsonValidationErrors('quantity');

        $this->assertSame(15, $batch->fresh()->quantity_on_hand);
    }

    public function test_stock_filters_find_low_out_and_expiring_medicines(): void
    {
        $low = Medicine::factory()->create(['name' => 'Low', 'reorder_level' => 50]);
        $out = Medicine::factory()->create(['name' => 'Out']);
        StockBatch::factory()->for($out)->quantity(0)->create(); // stocked before, now sold out
        $soon = Medicine::factory()->create(['name' => 'Soon', 'reorder_level' => 5]);
        $this->purchase($low, ['quantity' => 10]);
        $this->purchase($soon, ['quantity' => 40, 'expires_on' => now()->addDays(20)->toDateString()]);

        $names = fn (string $q) => collect($this->as()->getJson('/api/v1/pharmacy/medicines?'.$q)->json('data'))->pluck('name')->all();

        $this->assertSame(['Low', 'Out'], $names('stock=low'));
        $this->assertSame(['Out'], $names('stock=out'));
        $this->assertSame(['Soon'], $names('stock=expiring'));
        $this->assertSame('low', collect($this->as()->getJson('/api/v1/pharmacy/medicines')->json('data'))->firstWhere('name', 'Low')['stock_status']);
        $this->assertNotNull($out);
    }

    public function test_suppliers_can_be_managed(): void
    {
        $id = $this->as()->postJson('/api/v1/pharmacy/suppliers', ['name' => 'Square Pharma Depot', 'phone' => '01711000000', 'contact_person' => 'Karim'])
            ->assertCreated()->json('data.id');

        $this->as()->patchJson("/api/v1/pharmacy/suppliers/{$id}", ['phone' => '01811000000'])->assertOk()->assertJsonPath('data.phone', '01811000000');
        $this->as()->getJson('/api/v1/pharmacy/suppliers')->assertOk()->assertJsonCount(1, 'data');
        $this->as()->postJson('/api/v1/pharmacy/suppliers', [])->assertUnprocessable()->assertJsonValidationErrors('name');
    }

    public function test_only_pharmacy_staff_and_admins_manage_stock(): void
    {
        $this->as(User::factory()->patient()->create())->getJson('/api/v1/pharmacy/medicines')->assertForbidden();
        $this->as(User::factory()->doctor()->create())->postJson('/api/v1/pharmacy/medicines', $this->napa())->assertForbidden();
        $this->as(User::factory()->admin()->create())->getJson('/api/v1/pharmacy/medicines')->assertOk();
    }
}
