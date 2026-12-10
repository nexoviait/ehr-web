<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    /** Standard clinical departments (reference data, bilingual). */
    private const DEPARTMENTS = [
        ['medicine', 'Medicine', 'মেডিসিন'],
        ['cardiology', 'Cardiology', 'হৃদরোগ'],
        ['paediatrics', 'Paediatrics', 'শিশুরোগ'],
        ['gynaecology', 'Gynaecology & Obstetrics', 'স্ত্রীরোগ ও প্রসূতি'],
        ['orthopaedics', 'Orthopaedics', 'হাড় ও জোড়া (অর্থোপেডিক্স)'],
        ['neurology', 'Neurology', 'স্নায়ুরোগ'],
        ['dermatology', 'Dermatology', 'চর্মরোগ'],
        ['ent', 'ENT (Ear, Nose & Throat)', 'নাক-কান-গলা'],
        ['ophthalmology', 'Ophthalmology (Eye)', 'চক্ষুরোগ'],
        ['psychiatry', 'Psychiatry', 'মানসিক রোগ'],
        ['gastroenterology', 'Gastroenterology', 'পরিপাকতন্ত্র ও লিভার'],
        ['nephrology', 'Nephrology (Kidney)', 'কিডনি রোগ'],
        ['urology', 'Urology', 'মূত্রতন্ত্র'],
        ['oncology', 'Oncology (Cancer)', 'ক্যান্সার'],
        ['pulmonology', 'Pulmonology (Chest)', 'বক্ষব্যাধি'],
        ['endocrinology', 'Endocrinology & Diabetes', 'ডায়াবেটিস ও হরমোন'],
        ['general-surgery', 'General Surgery', 'জেনারেল সার্জারি'],
        ['dentistry', 'Dentistry', 'দন্তরোগ'],
    ];

    public function up(): void
    {
        Schema::create('departments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('slug', 60)->unique();
            $table->string('name', 120);
            $table->string('name_bn', 120);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('doctor_profiles', function (Blueprint $table) {
            $table->foreignUuid('user_id')->primary()->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->string('specialization', 200)->nullable();
            $table->string('qualifications', 300)->nullable();
            $table->string('designation', 150)->nullable();
            $table->string('workplace', 200)->nullable();
            $table->unsignedTinyInteger('experience_years')->nullable();
            $table->string('bmdc_number', 50)->nullable();
            $table->text('bio')->nullable();
            $table->timestamps();

            $table->index('department_id');
        });

        $now = now();
        DB::table('departments')->insert(array_map(fn (array $d, int $i) => [
            'id' => (string) Str::uuid7(), 'slug' => $d[0], 'name' => $d[1], 'name_bn' => $d[2],
            'sort_order' => $i, 'created_at' => $now, 'updated_at' => $now,
        ], self::DEPARTMENTS, array_keys(self::DEPARTMENTS)));
    }

    public function down(): void
    {
        Schema::dropIfExists('doctor_profiles');
        Schema::dropIfExists('departments');
    }
};
