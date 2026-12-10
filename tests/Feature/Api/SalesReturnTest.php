<?php

namespace Tests\Feature\Api;

use App\Models\Medicine;
use App\Models\Sale;
use App\Models\StockBatch;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Sales returns (refund + restock) and the sales summary the counter works from. */
class SalesReturnTest extends TestCase
{
    use RefreshDatabase;

    private User $pharmacist;

    private Medicine $napa;

    private Medicine $fexo;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pharmacist = User::factory()->pharmacist()->create();
        $this->napa = Medicine::factory()->create(['name' => 'Napa', 'strength' => '500mg', 'is_otc' => true]);
        $this->fexo = Medicine::factory()->create(['name' => 'Fexo', 'strength' => '120mg', 'is_otc' => true]);
        StockBatch::factory()->for($this->napa)->quantity(100)->create(['sale_price' => '2.00', 'unit_cost' => '1.50']);
        StockBatch::factory()->for($this->fexo)->quantity(50)->create(['sale_price' => '8.00', 'unit_cost' => '6.00']);
    }

    /** 10 Napa (20.00) + 5 Fexo (40.00) = 60.00, less 6.00 discount = 54.00 (10% off). */
    private function sell(string $payment = 'cash', string $discount = '6.00'): Sale
    {
        $id = $this->actingAs($this->pharmacist)->postJson('/api/v1/pharmacy/sales', [
            'items' => [['medicine_id' => $this->napa->id, 'quantity' => 10], ['medicine_id' => $this->fexo->id, 'quantity' => 5]],
            'payment_method' => $payment, 'discount' => $discount,
        ])->assertCreated()->json('data.id');

        return Sale::with('items')->findOrFail($id);
    }

    private function returnItems(Sale $sale, array $items, string $reason = 'changed_mind')
    {
        return $this->actingAs($this->pharmacist)->postJson("/api/v1/pharmacy/sales/{$sale->id}/returns", ['items' => $items, 'reason' => $reason, 'note' => 'Customer brought it back']);
    }

    public function test_partial_return_refunds_net_of_discount_and_puts_stock_back(): void
    {
        $sale = $this->sell();
        $napaLine = $sale->items->firstWhere('medicine_id', $this->napa->id);

        $this->returnItems($sale, [['sale_item_id' => $napaLine->id, 'quantity' => 4]])
            ->assertCreated()
            ->assertJsonPath('data.status', 'partially_returned')
            ->assertJsonPath('data.refunded', '7.20')        // 4 × 2.00 = 8.00, less the 10% discount share
            ->assertJsonPath('data.net_total', '46.80')
            ->assertJsonPath('data.returns.0.reason', 'changed_mind')
            ->assertJsonPath('data.returns.0.amount', '7.20')
            ->assertJsonPath('data.items.0.returned_quantity', 4);

        $this->assertSame(94, StockBatch::where('medicine_id', $this->napa->id)->value('quantity_on_hand'));
        $this->assertSame(4, StockMovement::where('type', 'return')->value('quantity'));
    }

    public function test_returning_everything_marks_the_sale_returned_and_cannot_go_over(): void
    {
        $sale = $this->sell();
        $lines = $sale->items->map(fn ($i) => ['sale_item_id' => $i->id, 'quantity' => $i->quantity])->all();

        $this->returnItems($sale, $lines)->assertCreated()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.refunded', '54.00')
            ->assertJsonPath('data.net_total', '0.00');

        $this->returnItems($sale, [['sale_item_id' => $lines[0]['sale_item_id'], 'quantity' => 1]])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
    }

    public function test_damaged_or_reacted_goods_are_refunded_but_not_restocked(): void
    {
        $sale = $this->sell();
        $fexoLine = $sale->items->firstWhere('medicine_id', $this->fexo->id);

        $this->returnItems($sale, [['sale_item_id' => $fexoLine->id, 'quantity' => 2]], 'damaged')->assertCreated();

        $this->assertSame(45, StockBatch::where('medicine_id', $this->fexo->id)->value('quantity_on_hand'));
        $this->assertSame(0, StockMovement::where('type', 'return')->count());
    }

    public function test_return_validation(): void
    {
        $sale = $this->sell();
        $other = $this->sell();

        $this->returnItems($sale, [['sale_item_id' => $other->items[0]->id, 'quantity' => 1]])
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.sale_item_id');
        $this->returnItems($sale, [])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->actingAs($this->pharmacist)->postJson("/api/v1/pharmacy/sales/{$sale->id}/returns", ['items' => [['sale_item_id' => $sale->items[0]->id, 'quantity' => 1]]])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
    }

    public function test_sales_list_carries_a_summary_with_payment_split_and_previous_period(): void
    {
        Carbon::setTestNow(now()->subDay());
        $this->sell('cash', '0');                     // yesterday: 60.00
        Carbon::setTestNow();
        $a = $this->sell('cash', '6.00');             // today: 54.00
        $this->sell('bkash', '0');                    // today: 60.00
        $this->returnItems($a, [['sale_item_id' => $a->items[0]->id, 'quantity' => 4]]); // −7.20

        $today = now(config('app.clinic_timezone'))->toDateString();
        $this->actingAs($this->pharmacist)->getJson("/api/v1/pharmacy/sales?from={$today}&to={$today}")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('summary.count', 2)
            ->assertJsonPath('summary.gross', '114.00')
            ->assertJsonPath('summary.refunded', '7.20')
            ->assertJsonPath('summary.net', '106.80')
            ->assertJsonPath('summary.average_bill', '53.40')
            ->assertJsonPath('summary.discount', '6.00')
            ->assertJsonPath('summary.by_payment.0.method', 'bkash')
            ->assertJsonPath('summary.by_payment.1.total', '46.80')
            ->assertJsonPath('summary.previous.net', '60.00');
    }

    public function test_reports_and_overview_are_net_of_returns(): void
    {
        $sale = $this->sell();                         // 54.00, cost 45.00
        $this->returnItems($sale, [['sale_item_id' => $sale->items->firstWhere('medicine_id', $this->napa->id)->id, 'quantity' => 10]]); // −18.00, cost −15.00

        $this->actingAs($this->pharmacist)->getJson('/api/v1/pharmacy/overview')->assertJsonPath('data.sales_today.total', '36.00');
        $today = now(config('app.clinic_timezone'))->toDateString();
        $this->actingAs($this->pharmacist)->getJson("/api/v1/pharmacy/reports/sales?from={$today}&to={$today}")
            ->assertJsonPath('data.totals.total', '36.00')
            ->assertJsonPath('data.totals.cost', '30.00')
            ->assertJsonPath('data.totals.profit', '6.00')
            ->assertJsonPath('data.totals.units', 5);
    }

    public function test_sales_export_to_csv(): void
    {
        $this->sell();
        $csv = $this->actingAs($this->pharmacist)->get('/api/v1/pharmacy/sales?format=csv')->assertOk();

        $this->assertStringContainsString('text/csv', $csv->headers->get('Content-Type'));
        $this->assertStringContainsString('Invoice,Date,Customer', $csv->streamedContent());
    }
}
