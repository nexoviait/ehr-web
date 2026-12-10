<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Carbon;

abstract class TestCase extends BaseTestCase
{
    /**
     * A bookable consultation slot under the clinic default schedule: the first working
     * day at least $daysAhead days from now, at $time clinic time, returned in UTC.
     */
    protected function clinicSlot(int $daysAhead = 3, string $time = '10:00'): Carbon
    {
        $tz = config('app.clinic_timezone');
        $working = config('ehr.default_schedule.weekdays');
        $day = Carbon::now($tz)->startOfDay()->addDays($daysAhead);

        while (! in_array($day->dayOfWeek, $working, true)) {
            $day->addDay();
        }

        return Carbon::parse($day->toDateString().' '.$time, $tz)->utc();
    }
}
