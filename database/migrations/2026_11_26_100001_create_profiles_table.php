<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('profiles', function (Blueprint $table) {
            $table->foreignUuid('user_id')->primary()->constrained('users')->cascadeOnDelete();
            $table->string('phone', 100)->default('');
            $table->date('date_of_birth')->nullable();
            $table->string('gender', 50)->default('');
            $table->string('blood_group', 20)->default('');
            $table->text('allergies')->nullable();
            $table->text('address')->nullable();
            $table->string('nid_number', 50)->default('');
            $table->string('emergency_contact_name', 200)->default('');
            $table->string('emergency_contact_phone', 100)->default('');
            $table->decimal('height_cm', 5, 2)->nullable();
            $table->decimal('weight_kg', 5, 2)->nullable();
            $table->string('occupation', 200)->default('');
            $table->string('marital_status', 50)->default('');
            $table->text('chronic_conditions')->nullable();
            $table->text('current_medications')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('profiles');
    }
};
