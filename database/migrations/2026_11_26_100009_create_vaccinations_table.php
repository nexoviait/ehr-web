<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vaccinations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('patient_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('vaccine', 500);
            $table->date('administered_on');
            $table->string('provider', 500)->default('');
            $table->timestamps();

            $table->index(['patient_id', 'administered_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vaccinations');
    }
};
