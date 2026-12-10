<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('test_reports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('patient_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('test_name', 200);
            $table->date('reported_on');
            $table->string('body_part', 40)->nullable();
            $table->longText('result_text')->nullable();
            $table->text('notes')->nullable();
            // The file is optional: a doctor may type the results instead.
            $table->string('file_path', 500)->nullable();
            $table->string('file_name', 255)->nullable();
            $table->string('mime_type', 100)->nullable();
            $table->unsignedInteger('file_size')->nullable();
            $table->dateTime('expires_at');
            $table->timestamps();

            $table->index(['patient_id', 'reported_on']);
            $table->index(['patient_id', 'body_part']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('test_reports');
    }
};
