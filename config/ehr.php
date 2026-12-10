<?php

return [

    /*
    | How long prescriptions and test reports stay valid. After this they are
    | still shown to the patient, but marked expired and cannot be dispensed.
    */
    'validity_months' => (int) env('EHR_VALIDITY_MONTHS', 3),

    /*
    | Consultation hours used for doctors who have not set their own schedule.
    | Weekdays: 0 = Sunday … 6 = Saturday (Bangladesh: Saturday–Thursday, Friday off).
    | Times are clinic time (app.clinic_timezone).
    */
    'default_schedule' => [
        'weekdays' => [6, 0, 1, 2, 3, 4],
        'start' => '09:00',
        'end' => '17:00',
        'slot_minutes' => 30,
    ],

    /** Allowed appointment lengths (minutes) a doctor can choose. */
    'slot_lengths' => [10, 15, 20, 30, 45, 60],

    /*
    | The clinic or laboratory as printed on reports. Empty values are simply left off the page,
    | so set the real address, phone and licence number in .env before going live.
    */
    'clinic' => [
        'name' => env('CLINIC_NAME', env('APP_NAME', 'EHR-BD')),
        'tagline' => env('CLINIC_TAGLINE', 'Diagnostic & Pathology Laboratory'),
        'address' => env('CLINIC_ADDRESS', 'Dhaka, Bangladesh'),
        'phone' => env('CLINIC_PHONE'),
        'email' => env('CLINIC_EMAIL'),
        'website' => env('CLINIC_WEBSITE'),
        'licence' => env('CLINIC_LICENCE'),
    ],

];
