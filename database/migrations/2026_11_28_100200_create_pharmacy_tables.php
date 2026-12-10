<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Pharmacy management: a medicine catalogue, stock held in batches (FEFO), suppliers and
 * purchases (stock in), sales (prescription dispensing and walk-in POS) and a ledger of every
 * stock change. The old flat inventory list is carried over as one batch per item.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('medicines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name', 200);            // brand, e.g. Napa
            $table->string('generic_name', 200)->nullable(); // e.g. Paracetamol
            $table->string('strength', 60)->nullable();      // e.g. 500mg
            $table->string('form', 30)->default('tablet');
            $table->string('manufacturer', 150)->nullable();
            $table->string('barcode', 64)->nullable()->unique();
            $table->decimal('sale_price', 12, 2)->default(0); // MRP per unit
            $table->unsignedInteger('reorder_level')->default(10);
            $table->boolean('is_otc')->default(false);        // may be sold without a prescription
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('name');
            $table->index('generic_name');
        });

        Schema::create('suppliers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name', 200);
            $table->string('contact_person', 150)->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('address', 500)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('name');
        });

        Schema::create('purchases', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('supplier_id')->nullable()->constrained()->nullOnDelete();
            $table->string('invoice_no', 60)->nullable();
            $table->date('purchased_on');
            $table->decimal('total_cost', 12, 2)->default(0);
            $table->text('notes')->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('purchased_on');
        });

        Schema::create('stock_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('medicine_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('purchase_id')->nullable()->constrained()->nullOnDelete();
            $table->string('batch_no', 60);
            $table->date('expires_on')->nullable();
            $table->unsignedInteger('quantity_received');
            // Unsigned: a bug or a race can never take stock below zero.
            $table->unsignedInteger('quantity_on_hand');
            $table->decimal('unit_cost', 12, 2)->default(0);
            $table->decimal('sale_price', 12, 2)->default(0);
            $table->date('received_on');
            $table->timestamps();

            $table->index(['medicine_id', 'expires_on']);
        });

        Schema::create('sales', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('invoice_no', 20)->unique();
            $table->foreignUuid('prescription_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('patient_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('customer_name', 150)->nullable();
            $table->string('customer_phone', 40)->nullable();
            $table->decimal('subtotal', 12, 2);
            $table->decimal('discount', 12, 2)->default(0);
            $table->decimal('total', 12, 2);
            $table->decimal('cost', 12, 2)->default(0); // purchase cost of what was sold, for profit
            $table->string('payment_method', 20);
            $table->foreignUuid('sold_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('created_at');
        });

        Schema::create('sale_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('sale_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('medicine_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('stock_batch_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('prescription_item_id')->nullable()->constrained()->nullOnDelete();
            // Snapshots, so receipts stay correct if the catalogue changes later.
            $table->string('medicine_name', 300);
            $table->string('batch_no', 60)->nullable();
            $table->date('expires_on')->nullable();
            $table->unsignedInteger('quantity');
            $table->decimal('unit_price', 12, 2);
            $table->decimal('unit_cost', 12, 2)->default(0);
            $table->decimal('line_total', 12, 2);
            $table->timestamps();
        });

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('medicine_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('stock_batch_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 20);           // purchase | sale | dispense | adjustment
            $table->integer('quantity');           // signed: + in, - out
            $table->unsignedInteger('balance_after'); // medicine's total on hand after this change
            $table->string('reason', 30)->nullable();
            $table->string('note', 500)->nullable();
            $table->nullableUuidMorphs('reference'); // the purchase or sale behind it
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();

            $table->index(['medicine_id', 'created_at']);
            $table->index(['type', 'created_at']);
        });

        $this->carryOverInventory();
    }

    /** Each old inventory row becomes a medicine with one opening batch. */
    private function carryOverInventory(): void
    {
        if (! Schema::hasTable('inventory_items')) {
            return;
        }

        $now = now();
        DB::table('inventory_items')->orderBy('name')->get()->each(function ($item) use ($now): void {
            $medicineId = (string) Str::uuid7();
            DB::table('medicines')->insert([
                'id' => $medicineId, 'name' => Str::limit($item->name, 200, ''), 'form' => 'tablet',
                'sale_price' => 0, 'reorder_level' => $item->reorder_level, 'is_otc' => false, 'is_active' => true,
                'created_at' => $item->created_at ?? $now, 'updated_at' => $now,
            ]);
            if ($item->quantity > 0) {
                DB::table('stock_batches')->insert([
                    'id' => (string) Str::uuid7(), 'medicine_id' => $medicineId, 'batch_no' => 'OPENING',
                    'expires_on' => $item->expires_on, 'quantity_received' => $item->quantity, 'quantity_on_hand' => $item->quantity,
                    'unit_cost' => 0, 'sale_price' => 0, 'received_on' => $now->toDateString(),
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }
        });

        Schema::drop('inventory_items');
    }

    public function down(): void
    {
        Schema::create('inventory_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name', 500);
            $table->unsignedInteger('quantity')->default(0);
            $table->unsignedInteger('reorder_level')->default(10);
            $table->date('expires_on')->nullable();
            $table->timestamps();
            $table->index('name');
        });

        foreach (['stock_movements', 'sale_items', 'sales', 'stock_batches', 'purchases', 'suppliers', 'medicines'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
