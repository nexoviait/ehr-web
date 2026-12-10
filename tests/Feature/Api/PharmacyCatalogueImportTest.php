<?php

namespace Tests\Feature\Api;

use App\Models\DrugProduct;
use App\Models\Medicine;
use App\Models\StockBatch;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The whole drug database copied into the pharmacy catalogue with zero stock; receiving a
 * purchase is what puts a product on the shelf.
 */
class PharmacyCatalogueImportTest extends TestCase
{
    use RefreshDatabase;

    private User $pharmacist;

    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('drugs:import', ['--file' => base_path('tests/Fixtures/drugs-sample.csv')])->assertSuccessful();
        $this->pharmacist = User::factory()->pharmacist()->create();
    }

    public function test_every_registered_product_lands_in_the_catalogue_with_no_stock_and_no_price(): void
    {
        $this->artisan('pharmacy:import-catalogue')
            ->expectsOutputToContain('8 added, 0 already in the catalogue')
            ->assertSuccessful();

        $this->assertSame(8, Medicine::count());
        $this->assertSame(0, StockBatch::count());

        $napa = Medicine::where('name', 'Napa')->firstOrFail();
        $this->assertSame('Paracetamol', $napa->generic_name);
        $this->assertSame('500 mg', $napa->strength);
        $this->assertSame('tablet', $napa->form->value);
        $this->assertSame('Beximco Pharmaceuticals Ltd.', $napa->manufacturer);
        $this->assertSame('0.00', $napa->sale_price);
        $this->assertSame(DrugProduct::where('brand_name', 'Napa')->value('id'), $napa->drug_product_id);
    }

    public function test_common_over_the_counter_medicines_are_marked_otc_and_the_rest_need_a_prescription(): void
    {
        $this->artisan('pharmacy:import-catalogue')->assertSuccessful();

        $this->assertTrue(Medicine::where('name', 'Napa')->first()->is_otc);        // paracetamol tablet
        $this->assertTrue(Medicine::where('name', 'Orsaline-N')->first()->is_otc);  // ORS
        $this->assertFalse(Medicine::where('name', 'Ceftron')->first()->is_otc);    // antibiotic injection
        $this->assertFalse(Medicine::where('name', 'Sergel')->first()->is_otc);
    }

    public function test_running_again_or_over_existing_items_adds_no_duplicates(): void
    {
        Medicine::factory()->create(['name' => 'Napa', 'strength' => '500mg', 'form' => 'tablet', 'manufacturer' => 'Beximco Pharmaceuticals Ltd.', 'sale_price' => '1.20']);

        $this->artisan('pharmacy:import-catalogue')->expectsOutputToContain('7 added, 1 already in the catalogue')->assertSuccessful();
        $this->artisan('pharmacy:import-catalogue')->expectsOutputToContain('0 added, 8 already in the catalogue')->assertSuccessful();

        $this->assertSame(1, Medicine::where('name', 'Napa')->count());
        $this->assertSame('1.20', Medicine::where('name', 'Napa')->value('sale_price')); // the pharmacy's own price is kept
    }

    public function test_products_never_stocked_do_not_raise_out_of_stock_alerts(): void
    {
        $this->artisan('pharmacy:import-catalogue')->assertSuccessful();
        $sold = Medicine::where('name', 'Napa')->firstOrFail();
        StockBatch::factory()->for($sold)->quantity(0)->create(); // was stocked, now sold out

        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/overview')
            ->assertOk()
            ->assertJsonPath('data.stock.out_of_stock', 1)
            ->assertJsonCount(1, 'data.alerts.low_stock');

        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/medicines?stock=out')->assertJsonCount(1, 'data');
        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/reports/stock')->assertJsonCount(1, 'data.items');
    }

    public function test_receiving_a_purchase_puts_an_imported_product_on_the_shelf_and_it_lists_first(): void
    {
        $this->artisan('pharmacy:import-catalogue')->assertSuccessful();
        $sergel = Medicine::where('name', 'Sergel')->firstOrFail();

        $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/purchases', [
            'supplier_id' => Supplier::factory()->create()->id,
            'purchased_on' => now()->toDateString(),
            'items' => [['medicine_id' => $sergel->id, 'batch_no' => 'SER-1', 'expires_on' => now()->addYear()->toDateString(), 'quantity' => 60, 'unit_cost' => '5.20', 'sale_price' => '7.00']],
        ])->assertCreated();

        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/medicines')
            ->assertJsonPath('data.0.name', 'Sergel')
            ->assertJsonPath('data.0.on_hand', 60);
    }

    public function test_same_brand_from_two_companies_can_both_be_in_the_catalogue(): void
    {
        $data = ['name' => 'Renova', 'strength' => '10 mg', 'form' => 'tablet', 'sale_price' => '2.00'];
        $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/medicines', [...$data, 'manufacturer' => 'Square Pharmaceuticals Ltd.'])->assertCreated();
        $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/medicines', [...$data, 'manufacturer' => 'Opsonin Pharma Ltd.'])->assertCreated();
        $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/medicines', [...$data, 'manufacturer' => 'Opsonin Pharma Ltd.'])
            ->assertUnprocessable()->assertJsonValidationErrors('name');
    }
}
