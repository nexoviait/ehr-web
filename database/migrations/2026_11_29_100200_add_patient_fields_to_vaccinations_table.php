<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Patients can record their own vaccinations; dose and next due date make the history useful. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vaccinations', function (Blueprint $table): void {
            $table->string('dose', 50)->nullable()->after('vaccine');
            $table->date('next_due_on')->nullable()->after('administered_on');
            $table->boolean('self_reported')->default(false)->after('provider');
        });
    }

    public function down(): void
    {
        Schema::table('vaccinations', function (Blueprint $table): void {
            $table->dropColumn(['dose', 'next_due_on', 'self_reported']);
        });
    }
};
