<?php

use App\Support\PrescriptionBackfill;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Every prescription must have a pharmacy code and an expiry date. Fill any gaps
 * (from an earlier, cursor-based backfill), then enforce it in the schema so a
 * missing value fails loudly instead of producing an undispensable prescription.
 */
return new class extends Migration
{
    public function up(): void
    {
        PrescriptionBackfill::run();

        Schema::table('prescriptions', function (Blueprint $table) {
            $table->string('code', 12)->nullable(false)->change();
            $table->dateTime('expires_at')->nullable(false)->change();
        });
    }

    public function down(): void
    {
        Schema::table('prescriptions', function (Blueprint $table) {
            $table->string('code', 12)->nullable()->change();
            $table->dateTime('expires_at')->nullable()->change();
        });
    }
};
