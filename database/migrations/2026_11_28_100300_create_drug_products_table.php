<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Reference list of medicines registered in Bangladesh (brand, generic, strength, form, maker),
 * loaded by `php artisan drugs:import`. It is not stock: the pharmacy's own catalogue is
 * `medicines`. This list feeds search and autocomplete for doctors and the pharmacy.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('drug_products', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('brand_name', 120);
            $table->string('generic_name', 255);
            $table->string('strength', 120)->nullable();
            $table->string('dosage_form', 80);   // as registered, e.g. "Capsule (Delayed Release)"
            $table->string('form', 30);          // counter-level form (MedicineForm)
            $table->string('manufacturer', 150);
            $table->string('source', 60);        // which dataset/version the row came from
            // Normalised brand|form|strength|maker: one row per product, re-imports update in place.
            $table->char('fingerprint', 40)->unique();
            $table->timestamps();

            $table->index('brand_name');
            $table->index('generic_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('drug_products');
    }
};
