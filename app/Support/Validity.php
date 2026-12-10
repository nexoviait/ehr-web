<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * Validity window for prescriptions and test reports.
 *
 * An item issued on day D (clinic calendar) is valid through the whole of day
 * D + N months, where N = config('ehr.validity_months'). Month-ends do not
 * overflow: 30 Nov + 3 months is 28/29 Feb.
 */
class Validity
{
    public static function expiresAt(CarbonInterface|string $issued): CarbonImmutable
    {
        $tz = config('app.clinic_timezone');

        return CarbonImmutable::parse($issued)
            ->setTimezone($tz)
            ->addMonthsNoOverflow((int) config('ehr.validity_months', 3))
            ->endOfDay()
            ->utc();
    }

    /** For calendar dates (no time), e.g. a test's reported_on. */
    public static function expiresAtForDate(string $date): CarbonImmutable
    {
        return self::expiresAt(CarbonImmutable::parse($date, config('app.clinic_timezone')));
    }
}
