<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Sales returns: medicines brought back after a sale, refunded net of the bill's discount and
 * (when still sellable) put back on the shelf. Sales and lines keep running totals of what was
 * returned so lists and reports can show net figures without re-adding every return.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->decimal('refunded', 12, 2)->default(0)->after('cost');
            $table->decimal('refunded_cost', 12, 2)->default(0)->after('refunded');
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->unsignedInteger('returned_quantity')->default(0)->after('line_total');
            $table->decimal('returned_amount', 12, 2)->default(0)->after('returned_quantity');
        });

        Schema::create('sale_returns', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('sale_id')->constrained()->cascadeOnDelete();
            $table->string('return_no', 20)->unique();
            $table->decimal('amount', 12, 2);
            $table->string('reason', 30);
            $table->string('note', 500)->nullable();
            $table->boolean('restocked');
            $table->string('refund_method', 20);
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('sale_return_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('sale_return_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('sale_item_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('quantity');
            $table->decimal('amount', 12, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_return_items');
        Schema::dropIfExists('sale_returns');
        Schema::table('sale_items', fn (Blueprint $t) => $t->dropColumn(['returned_quantity', 'returned_amount']));
        Schema::table('sales', fn (Blueprint $t) => $t->dropColumn(['refunded', 'refunded_cost']));
    }
};
