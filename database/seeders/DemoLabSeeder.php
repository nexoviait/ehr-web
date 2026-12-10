<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\TestReport;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * A demo lab technician (lab@example.test / password) and one table-format CBC report for the
 * demo patient. Safe to run again: it adds nothing that is already there.
 */
class DemoLabSeeder extends Seeder
{
    public function run(): void
    {
        $lab = User::where('email', 'lab@example.test')->first();
        if (! $lab) {
            $lab = User::factory()->create(['name' => 'Demo Lab Technologist Mitu Akter', 'email' => 'lab@example.test']);
            $lab->profile()->create(['phone' => '+8801000000077']);
            $lab->assignRole(Role::Lab);
        }

        $patient = User::where('email', 'patient@example.test')->first();
        $doctor = User::where('email', 'doctor@example.test')->first();
        if (! $patient || TestReport::where('patient_id', $patient->id)->where('uploaded_by', $lab->id)->exists()) {
            return;
        }

        $report = TestReport::create([
            'patient_id' => $patient->id,
            'uploaded_by' => $lab->id,
            'referred_by' => $doctor?->id,
            'test_name' => 'Complete Blood Count (CBC) (demo)',
            'specimen' => 'Blood (EDTA)',
            'reported_on' => now()->subDay()->toDateString(),
            'body_part' => 'heart',
            'notes' => 'Fictional demo report. Mild anaemia; correlate clinically.',
        ]);
        $report->saveResults([
            ['parameter' => 'Haemoglobin', 'value' => '11.2', 'unit' => 'g/dL', 'reference_range' => '13 - 17'],
            ['parameter' => 'Total WBC count', 'value' => '8,200', 'unit' => '/cumm', 'reference_range' => '4000 - 11000'],
            ['parameter' => 'Neutrophils', 'value' => '64', 'unit' => '%', 'reference_range' => '40 - 75'],
            ['parameter' => 'Lymphocytes', 'value' => '28', 'unit' => '%', 'reference_range' => '20 - 45'],
            ['parameter' => 'Platelet count', 'value' => '265000', 'unit' => '/cumm', 'reference_range' => '150000 - 450000'],
            ['parameter' => 'ESR', 'value' => '24', 'unit' => 'mm/1st hr', 'reference_range' => '0 - 15'],
        ]);
    }
}
