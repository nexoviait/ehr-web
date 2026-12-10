<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * A prescription is one visit's slip: one pharmacy code, a diagnosis and advice, and any
 * number of medicines. Existing single-medicine prescriptions become one-item slips.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prescription_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('prescription_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('position')->default(0);
            $table->string('medication', 500);
            $table->string('dosage', 500);
            $table->string('duration', 500);
            $table->string('instructions', 1000)->nullable();
            $table->timestamps();

            $table->index(['prescription_id', 'position']);
        });

        Schema::table('prescriptions', function (Blueprint $table) {
            $table->string('diagnosis', 500)->nullable()->after('doctor_id');
            $table->text('advice')->nullable()->after('diagnosis');
        });

        DB::table('prescriptions')->orderBy('id')->chunkById(500, function ($rows): void {
            DB::table('prescription_items')->insert($rows->map(fn ($rx) => [
                'id' => (string) Str::uuid7(),
                'prescription_id' => $rx->id,
                'position' => 0,
                'medication' => $rx->medication,
                'dosage' => $rx->dosage,
                'duration' => $rx->duration,
                'instructions' => filled($rx->instructions) ? Str::limit($rx->instructions, 997) : null,
                'created_at' => $rx->created_at,
                'updated_at' => $rx->updated_at,
            ])->all());
        });

        Schema::table('prescriptions', function (Blueprint $table) {
            $table->dropColumn(['medication', 'dosage', 'duration', 'instructions']);
        });
    }

    public function down(): void
    {
        Schema::table('prescriptions', function (Blueprint $table) {
            $table->string('medication', 500)->default('');
            $table->string('dosage', 500)->default('');
            $table->string('duration', 500)->default('');
            $table->text('instructions')->nullable();
        });

        // Multi-medicine slips cannot be represented any more: keep the first medicine.
        DB::table('prescription_items')->where('position', 0)->orderBy('id')->each(function ($item): void {
            DB::table('prescriptions')->where('id', $item->prescription_id)->update([
                'medication' => $item->medication,
                'dosage' => $item->dosage,
                'duration' => $item->duration,
                'instructions' => $item->instructions,
            ]);
        });

        Schema::table('prescriptions', function (Blueprint $table) {
            $table->dropColumn(['diagnosis', 'advice']);
        });
        Schema::dropIfExists('prescription_items');
    }
};
