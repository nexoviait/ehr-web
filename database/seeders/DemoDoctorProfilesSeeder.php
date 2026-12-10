<?php

namespace Database\Seeders;

use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Fictional professional details for the demo doctors. Safe to re-run. */
class DemoDoctorProfilesSeeder extends Seeder
{
    public function run(): void
    {
        $profiles = [
            'doctor@example.test' => ['medicine', 'Internal medicine', 'MBBS, FCPS (Medicine)', 'Associate Professor', 'Demo City Medical College Hospital', 12, 'A-00001 (demo)'],
            'doctor2@example.test' => ['cardiology', 'Interventional cardiology', 'MBBS, MD (Cardiology)', 'Consultant', 'Demo Heart Institute', 9, 'A-00002 (demo)'],
        ];

        foreach ($profiles as $email => [$slug, $specialization, $qualifications, $designation, $workplace, $years, $bmdc]) {
            $user = User::where('email', $email)->first();
            if (! $user) {
                continue;
            }
            $user->doctorProfile()->updateOrCreate([], [
                'department_id' => Department::where('slug', $slug)->value('id'),
                'specialization' => $specialization,
                'qualifications' => $qualifications,
                'designation' => $designation,
                'workplace' => $workplace,
                'experience_years' => $years,
                'bmdc_number' => $bmdc,
                'bio' => 'Fictional demo doctor profile.',
            ]);
        }

        // Distinct consultation hours so booking shows each doctor's own slots.
        $schedules = [
            'doctor@example.test' => [20, [6, 0, 1, 2, 3], '10:00', '14:00', '12:00', '12:20'],
            'doctor2@example.test' => [30, [0, 1, 2, 3, 4], '16:00', '20:00', null, null],
        ];
        foreach ($schedules as $email => [$slot, $weekdays, $start, $end, $breakStart, $breakEnd]) {
            $user = User::where('email', $email)->first();
            if (! $user) {
                continue;
            }
            $user->doctorProfile()->update(['slot_minutes' => $slot, 'schedule_custom' => true]);
            $user->schedules()->delete();
            foreach ($weekdays as $weekday) {
                $user->schedules()->create([
                    'weekday' => $weekday, 'start_time' => $start, 'end_time' => $end,
                    'break_start' => $breakStart, 'break_end' => $breakEnd,
                ]);
            }
        }
    }
}
