<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - scheduled_at becomes DATETIME: on MariaDB the first NOT NULL TIMESTAMP column is silently
 *   given ON UPDATE CURRENT_TIMESTAMP (rewriting the visit time on every status change), and
 *   TIMESTAMP cannot store dates after 2038.
 * - active_slot + unique(doctor_id, active_slot) makes the database itself refuse two active
 *   (requested/confirmed) bookings for the same doctor and time. NULLs never collide, so
 *   completed and cancelled visits free the slot (the original app used a partial unique index).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            $table->dateTime('scheduled_at')->change();
        });

        Schema::table('appointments', function (Blueprint $table) {
            $table->dateTime('active_slot')->nullable()
                ->virtualAs("case when status in ('requested', 'confirmed') then scheduled_at else null end");
            $table->unique(['doctor_id', 'active_slot'], 'appointments_doctor_active_slot_unique');
        });
    }

    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            $table->dropUnique('appointments_doctor_active_slot_unique');
            $table->dropColumn('active_slot');
        });

        Schema::table('appointments', function (Blueprint $table) {
            $table->timestamp('scheduled_at')->change();
        });
    }
};
