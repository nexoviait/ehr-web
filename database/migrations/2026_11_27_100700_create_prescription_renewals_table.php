<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prescription_renewals', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('prescription_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('patient_id')->constrained('users')->cascadeOnDelete();
            // The doctor who issued the original prescription decides the request.
            $table->foreignUuid('doctor_id')->constrained('users')->cascadeOnDelete();
            $table->string('status', 20)->default('pending');
            $table->text('patient_note')->nullable();
            $table->text('doctor_note')->nullable();
            $table->foreignUuid('new_prescription_id')->nullable()->constrained('prescriptions')->nullOnDelete();
            $table->dateTime('decided_at')->nullable();
            $table->timestamps();

            $table->index(['doctor_id', 'status']);
            $table->index(['prescription_id', 'status']);
            $table->index(['patient_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prescription_renewals');
    }
};
