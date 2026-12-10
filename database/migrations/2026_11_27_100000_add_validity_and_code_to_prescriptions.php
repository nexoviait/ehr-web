<?php

use App\Support\PrescriptionBackfill;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('prescriptions', function (Blueprint $table) {
            $table->string('code', 12)->nullable()->after('id');
            $table->dateTime('expires_at')->nullable()->after('status');
        });

        // Backfill existing rows: validity from issue date, a fresh unique code each.
        PrescriptionBackfill::run();

        Schema::table('prescriptions', function (Blueprint $table) {
            $table->unique('code');
            $table->index('expires_at');
        });
    }

    public function down(): void
    {
        Schema::table('prescriptions', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropIndex(['expires_at']);
            $table->dropColumn(['code', 'expires_at']);
        });
    }
};
