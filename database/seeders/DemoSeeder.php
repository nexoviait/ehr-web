<?php

namespace Database\Seeders;

use App\Enums\AppointmentStatus;
use App\Enums\RecordKind;
use App\Enums\Role;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\MedicalRecord;
use App\Models\Prescription;
use App\Models\StaffRequest;
use App\Models\User;
use App\Models\Vaccination;
use Illuminate\Database\Seeder;

/**
 * Clearly fictional demo data. Every account uses the password "password"
 * and an @example.test address; every name starts with "Demo".
 */
class DemoSeeder extends Seeder
{
    /** One fictional prescription per demo patient. */
    private const DEMO_SLIPS = [
        [
            'diagnosis' => 'Viral fever',
            'advice' => 'Rest and drink plenty of fluids. Come back if the fever lasts more than 3 days.',
            'items' => [
                ['medication' => 'Paracetamol 500mg', 'dosage' => '1+0+1', 'duration' => '5 days', 'instructions' => 'After meals, only when feverish'],
                ['medication' => 'Cetirizine 10mg', 'dosage' => '0+0+1', 'duration' => '7 days', 'instructions' => 'At night'],
                ['medication' => 'Oral Rehydration Salts', 'dosage' => '1 sachet after each loose stool', 'duration' => '3 days'],
            ],
        ],
        [
            'diagnosis' => 'Gastritis',
            'advice' => 'Avoid spicy and oily food. Eat on time.',
            'items' => [
                ['medication' => 'Omeprazole 20mg', 'dosage' => '1+0+1', 'duration' => '14 days', 'instructions' => '30 minutes before meals'],
                ['medication' => 'Domperidone 10mg', 'dosage' => '1+1+1', 'duration' => '7 days', 'instructions' => 'Before meals'],
            ],
        ],
        [
            'diagnosis' => 'Acute tonsillitis',
            'advice' => 'Warm salt-water gargles twice daily.',
            'items' => [
                ['medication' => 'Amoxicillin 250mg', 'dosage' => '1+1+1', 'duration' => '7 days', 'instructions' => 'Complete the full course'],
                ['medication' => 'Paracetamol 500mg', 'dosage' => '1+0+1', 'duration' => '3 days'],
            ],
        ],
        [
            'diagnosis' => 'Type 2 diabetes with hypertension',
            'advice' => 'Walk 30 minutes daily. Check blood sugar weekly.',
            'items' => [
                ['medication' => 'Metformin 500mg', 'dosage' => '1+0+1', 'duration' => '30 days', 'instructions' => 'With meals'],
                ['medication' => 'Atorvastatin 10mg', 'dosage' => '0+0+1', 'duration' => '30 days'],
                ['medication' => 'Amlodipine 5mg', 'dosage' => '1+0+0', 'duration' => '30 days'],
            ],
        ],
    ];

    public function run(): void
    {
        $this->user('Demo Admin', 'admin@example.test', Role::Admin);

        $doctors = [
            $this->user('Demo Dr. Nusrat Jahan', 'doctor@example.test', Role::Doctor),
            $this->user('Demo Dr. Arif Rahman', 'doctor2@example.test', Role::Doctor),
        ];
        $pharmacist = $this->user('Demo Pharmacist Sadia Akter', 'pharmacy@example.test', Role::Pharmacy);

        $patients = collect([
            ['Demo Patient Rahim Uddin', 'patient@example.test'],
            ['Demo Patient Fatema Begum', 'patient2@example.test'],
            ['Demo Patient Kamal Hossain', 'patient3@example.test'],
            ['Demo Patient Ayesha Siddiqua', 'patient4@example.test'],
            ['Demo Patient Tanvir Ahmed', 'patient5@example.test'],
        ])->map(fn (array $p) => $this->user($p[0], $p[1], Role::Patient));

        StaffRequest::create([
            'user_id' => $patients[4]->id, 'role' => Role::Doctor,
            'credentials' => 'Demo BMDC registration A-00000 (fictional)',
        ]);

        foreach ($patients as $i => $patient) {
            $doctor = $doctors[$i % 2];

            if ($i < 4) {
                CareAssignment::create(['patient_id' => $patient->id, 'doctor_id' => $doctor->id]);

                Appointment::create([
                    'patient_id' => $patient->id, 'doctor_id' => $doctor->id,
                    'scheduled_at' => now()->subDays(10 + $i)->setTime(10, 0), 'reason' => 'Demo follow-up visit',
                    'status' => AppointmentStatus::Completed,
                ]);

                MedicalRecord::create([
                    'patient_id' => $patient->id, 'author_id' => $doctor->id,
                    'title' => 'Demo general check-up', 'kind' => RecordKind::ClinicalNote,
                    'content' => 'Fictional demo note: vitals within normal range.',
                ]);

                Vaccination::create([
                    'patient_id' => $patient->id, 'recorded_by' => $doctor->id,
                    'vaccine' => 'Hepatitis B (demo)', 'administered_on' => now()->subMonths(6 + $i)->toDateString(),
                    'provider' => 'Demo City Clinic',
                ]);

                // A realistic visit slip: several medicines under one pharmacy code.
                $slip = self::DEMO_SLIPS[$i];
                $rx = Prescription::issue(
                    patientId: $patient->id,
                    doctorId: $doctor->id,
                    items: $slip['items'],
                    diagnosis: $slip['diagnosis'],
                    advice: $slip['advice'],
                );

                if ($i % 2 === 1) {
                    $rx->update(['status' => 'dispensed', 'dispensed_by' => $pharmacist->id, 'dispensed_at' => now()->subDay()]);
                }
            }

            Appointment::create([
                'patient_id' => $patient->id, 'doctor_id' => $doctor->id,
                'scheduled_at' => now()->addDays($i + 1)->setTime(9 + $i, 30), 'reason' => 'Demo consultation',
                'status' => $i % 2 === 0 ? AppointmentStatus::Confirmed : AppointmentStatus::Requested,
            ]);
        }

        $this->call(DemoClinicalExtrasSeeder::class);
        $this->call(DemoDoctorProfilesSeeder::class);
        $this->call(DemoLabSeeder::class);
        $this->call(DemoPharmacySeeder::class);
    }

    private function user(string $name, string $email, Role $role): User
    {
        $user = User::factory()->create(['name' => $name, 'email' => $email]);
        $user->profile()->create(['blood_group' => 'O+', 'phone' => '+880100000000'.random_int(0, 9)]);
        $user->assignRole($role);

        return $user;
    }
}
