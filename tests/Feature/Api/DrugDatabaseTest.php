<?php

namespace Tests\Feature\Api;

use App\Models\DrugProduct;
use App\Models\Medicine;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** The Bangladesh drug database (reference list) and its import. */
class DrugDatabaseTest extends TestCase
{
    use RefreshDatabase;

    private string $fixture;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fixture = base_path('tests/Fixtures/drugs-sample.csv');
    }

    private function import(array $options = []): int
    {
        return $this->artisan('drugs:import', ['--file' => $this->fixture, ...$options])->run();
    }

    public function test_import_cleans_maps_and_skips_duplicates_and_incomplete_rows(): void
    {
        $this->artisan('drugs:import', ['--file' => $this->fixture])
            ->expectsOutputToContain('8 imported, 0 updated, 2 skipped')
            ->assertSuccessful();

        $this->assertSame(8, DrugProduct::count());

        $ace = DrugProduct::where('brand_name', 'Ace')->firstOrFail();
        $this->assertSame('Square Pharmaceuticals Ltd.', $ace->manufacturer); // whitespace collapsed
        $this->assertSame('syrup', $ace->form->value);
        $this->assertSame('Syrup', $ace->dosage_form);

        $form = fn (string $brand) => DrugProduct::where('brand_name', $brand)->firstOrFail()->form->value;
        $this->assertSame('capsule', $form('Sergel'));
        $this->assertSame('injection', $form('Ceftron'));
        $this->assertSame('drops', $form('Opsochlor'));
        $this->assertSame('ointment', $form('Zinox'));
        $this->assertSame('inhaler', $form('Azmasol'));
        $this->assertSame('sachet', $form('Orsaline-N'));
        $this->assertNull(DrugProduct::where('brand_name', 'Zinox')->value('strength'));
    }

    public function test_import_is_idempotent(): void
    {
        $this->import();
        $this->artisan('drugs:import', ['--file' => $this->fixture])
            ->expectsOutputToContain('0 imported, 8 updated, 2 skipped')
            ->assertSuccessful();

        $this->assertSame(8, DrugProduct::count());
    }

    public function test_download_with_a_wrong_checksum_imports_nothing(): void
    {
        Http::fake(['*' => Http::response(file_get_contents($this->fixture))]);

        $this->artisan('drugs:import', ['--fresh-download' => true])
            ->expectsOutputToContain('Checksum mismatch')
            ->assertFailed();

        $this->assertSame(0, DrugProduct::count());
    }

    public function test_staff_search_by_brand_or_generic_with_brand_matches_first(): void
    {
        $this->import();
        $doctor = User::factory()->doctor()->create();

        $this->actingAs($doctor)->getJson('/api/v1/drug-products?search=nap')
            ->assertOk()
            ->assertJsonPath('data.0.brand_name', 'Napa')
            ->assertJsonPath('data.0.display_name', 'Napa 500 mg Tablet')
            ->assertJsonPath('data.0.generic_name', 'Paracetamol');

        $byGeneric = collect($this->actingAs($doctor)->getJson('/api/v1/drug-products?search=paracetamol')->json('data'))->pluck('brand_name')->sort()->values()->all();
        $this->assertSame(['Ace', 'Napa'], $byGeneric);

        $this->actingAs($doctor)->getJson('/api/v1/drug-products?search=n')->assertUnprocessable()->assertJsonValidationErrors('search');
    }

    public function test_search_says_which_products_the_pharmacy_already_stocks(): void
    {
        $this->import();
        $napa = Medicine::factory()->create(['name' => 'Napa', 'strength' => '500 mg', 'form' => 'tablet']);

        $this->actingAs(User::factory()->pharmacist()->create())->getJson('/api/v1/drug-products?search=napa')
            ->assertJsonPath('data.0.in_catalogue', $napa->id);
        $this->actingAs(User::factory()->pharmacist()->create())->getJson('/api/v1/drug-products?search=ace')
            ->assertJsonPath('data.0.in_catalogue', null);
    }

    public function test_patients_cannot_browse_the_drug_database(): void
    {
        $this->actingAs(User::factory()->patient()->create())->getJson('/api/v1/drug-products?search=napa')->assertForbidden();
    }
}
