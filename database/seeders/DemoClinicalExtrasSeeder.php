<?php

namespace Database\Seeders;

use App\Enums\BodyPart;
use App\Models\MedicalRecord;
use App\Models\Prescription;
use App\Models\TestReport;
use App\Models\User;
use App\Support\Validity;
use Illuminate\Database\Seeder;

/**
 * Fictional demo test reports, body-part tags and one expired prescription for the
 * demo accounts. Safe to run on an existing demo database (does nothing twice).
 */
class DemoClinicalExtrasSeeder extends Seeder
{
    public function run(): void
    {
        $patient = User::where('email', 'patient@example.test')->first();
        $doctor = User::where('email', 'doctor@example.test')->first();

        if (! $patient || ! $doctor || TestReport::where('patient_id', $patient->id)->exists()) {
            return;
        }

        MedicalRecord::where('patient_id', $patient->id)->whereNull('body_part')->first()
            ?->update(['body_part' => BodyPart::Heart]);

        $reports = [
            ['Chest X-ray (demo)', 10, BodyPart::LungLeft, 'Mild haziness in the left lower zone. Advise follow-up X-ray in 2 weeks.'],
            ['Liver Function Test (demo)', 20, BodyPart::Liver, "ALT 32 U/L\nAST 28 U/L\nBilirubin 0.8 mg/dL — within normal limits."],
            ['Knee X-ray, right (demo)', 120, BodyPart::KneeRight, 'Early degenerative changes. (Older than 3 months: shown as expired.)'],
            ['Complete Blood Count (demo)', 3, null, "Hb 13.4 g/dL\nWBC 7,200 /µL\nPlatelets 250,000 /µL"],
        ];

        foreach ($reports as [$name, $daysAgo, $part, $result]) {
            TestReport::create([
                'patient_id' => $patient->id,
                'uploaded_by' => $doctor->id,
                'test_name' => $name,
                'reported_on' => now()->subDays($daysAgo)->toDateString(),
                'body_part' => $part,
                'result_text' => $result,
            ]);
        }

        // One prescription issued four months ago and never dispensed: shows as expired.
        $old = Prescription::issue(
            patientId: $patient->id,
            doctorId: $doctor->id,
            items: [
                ['medication' => 'Cetirizine 10mg (demo)', 'dosage' => '0+0+1', 'duration' => '10 days', 'instructions' => 'At night'],
                ['medication' => 'Montelukast 10mg (demo)', 'dosage' => '0+0+1', 'duration' => '14 days'],
            ],
            diagnosis: 'Allergic rhinitis (demo)',
            advice: 'Avoid dust. Expired demo prescription.',
        );
        $issued = now()->subMonths(4);
        $old->forceFill(['created_at' => $issued, 'expires_at' => Validity::expiresAt($issued)])->saveQuietly();
    }
}
