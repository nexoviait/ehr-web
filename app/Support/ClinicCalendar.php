<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/** Calendar dates as seen by the clinic (config app.clinic_timezone), not by the UTC server clock. */
class ClinicCalendar
{
    public static function today(): string
    {
        return Carbon::now(config('app.clinic_timezone'))->toDateString();
    }
}
