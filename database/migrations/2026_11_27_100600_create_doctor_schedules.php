<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Doctors' consultation hours: a weekly pattern (one row per working weekday, with an
 * optional break), appointment length, and dated time off (leave, holidays).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('doctor_profiles', function (Blueprint $table) {
            $table->unsignedSmallInteger('slot_minutes')->nullable()->after('bio');
            // False until the doctor/admin saves a schedule; until then clinic default hours apply.
            $table->boolean('schedule_custom')->default(false)->after('slot_minutes');
        });

        Schema::create('doctor_schedules', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('doctor_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedTinyInteger('weekday'); // 0 = Sunday … 6 = Saturday
            $table->time('start_time');
            $table->time('end_time');
            $table->time('break_start')->nullable();
            $table->time('break_end')->nullable();
            $table->timestamps();

            $table->unique(['doctor_id', 'weekday']);
        });

        Schema::create('doctor_time_off', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('doctor_id')->constrained('users')->cascadeOnDelete();
            $table->date('starts_on');
            $table->date('ends_on');
            $table->string('reason', 200)->nullable();
            $table->timestamps();

            $table->index(['doctor_id', 'ends_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doctor_time_off');
        Schema::dropIfExists('doctor_schedules');
        Schema::table('doctor_profiles', function (Blueprint $table) {
            $table->dropColumn(['slot_minutes', 'schedule_custom']);
        });
    }
};
