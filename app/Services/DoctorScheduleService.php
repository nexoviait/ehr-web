<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\DoctorTimeOff;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

/**
 * A doctor's consultation hours: their own weekly pattern when set, otherwise the
 * clinic default (config ehr.default_schedule). All times are clinic time.
 */
class DoctorScheduleService
{
    /**
     * @return array{custom: bool, slot_minutes: int, days: list<array{weekday: int, start: string, end: string, break_start: ?string, break_end: ?string}>}
     */
    public function weekly(User $doctor): array
    {
        $profile = $doctor->doctorProfile;

        if ($profile?->schedule_custom) {
            $rows = $doctor->relationLoaded('schedules') ? $doctor->schedules->sortBy('weekday')->values() : $doctor->schedules()->orderBy('weekday')->get();
            $days = $rows->map(fn ($d) => [
                'weekday' => $d->weekday,
                'start' => substr($d->start_time, 0, 5),
                'end' => substr($d->end_time, 0, 5),
                'break_start' => $d->break_start ? substr($d->break_start, 0, 5) : null,
                'break_end' => $d->break_end ? substr($d->break_end, 0, 5) : null,
            ])->all();

            return ['custom' => true, 'slot_minutes' => (int) $profile->slot_minutes, 'days' => $days];
        }

        $default = config('ehr.default_schedule');
        $weekdays = $default['weekdays'];
        sort($weekdays);

        return [
            'custom' => false,
            'slot_minutes' => (int) $default['slot_minutes'],
            'days' => array_map(fn (int $w) => ['weekday' => $w, 'start' => $default['start'], 'end' => $default['end'], 'break_start' => null, 'break_end' => null], $weekdays),
        ];
    }

    /** Time off covering the given clinic date, if any. */
    public function timeOffOn(User $doctor, string $date): ?DoctorTimeOff
    {
        return $doctor->timeOff()->whereDate('starts_on', '<=', $date)->whereDate('ends_on', '>=', $date)->first();
    }

    /**
     * The appointment grid for one clinic date (before removing booked slots).
     *
     * @return array{open: bool, reason: ?string, slots: list<string>}
     */
    public function dayPlan(User $doctor, string $date): array
    {
        if ($off = $this->timeOffOn($doctor, $date)) {
            return ['open' => false, 'reason' => $off->reason ?: 'Day off', 'slots' => []];
        }

        $weekly = $this->weekly($doctor);
        $weekday = CarbonImmutable::parse($date, config('app.clinic_timezone'))->dayOfWeek;
        $day = collect($weekly['days'])->firstWhere('weekday', $weekday);

        if (! $day) {
            return ['open' => false, 'reason' => 'Not available on this day', 'slots' => []];
        }

        return ['open' => true, 'reason' => null, 'slots' => $this->grid($day, $weekly['slot_minutes'])];
    }

    /**
     * Slots for the day with availability (booked slots are unavailable; past ones too).
     *
     * @return array{open: bool, reason: ?string, slots: list<array{time: string, available: bool}>}
     */
    public function availability(User $doctor, string $date): array
    {
        $tz = config('app.clinic_timezone');
        $plan = $this->dayPlan($doctor, $date);
        $taken = $this->takenTimes($doctor, $date);
        $now = CarbonImmutable::now($tz);

        $slots = array_map(fn (string $time) => [
            'time' => $time,
            'available' => ! in_array($time, $taken, true) && CarbonImmutable::parse("{$date} {$time}", $tz)->greaterThan($now),
        ], $plan['slots']);

        return ['open' => $plan['open'], 'reason' => $plan['reason'], 'slots' => $slots];
    }

    /** @return list<string> "HH:MM" of active appointments on the clinic date. */
    public function takenTimes(User $doctor, string $date): array
    {
        $tz = config('app.clinic_timezone');
        $day = CarbonImmutable::parse($date, $tz);

        return Appointment::query()
            ->where('doctor_id', $doctor->getKey())
            ->active()
            ->whereBetween('scheduled_at', [$day->startOfDay()->utc(), $day->endOfDay()->utc()])
            ->orderBy('scheduled_at')
            ->pluck('scheduled_at')
            ->map(fn ($at) => $at->setTimezone($tz)->format('H:i'))
            ->unique()
            ->values()
            ->all();
    }

    /** Throws a 422 unless the instant is one of the doctor's consultation slots. */
    public function assertBookable(User $doctor, CarbonImmutable $at): void
    {
        $local = $at->setTimezone(config('app.clinic_timezone'));
        $plan = $this->dayPlan($doctor, $local->toDateString());

        if (! $plan['open']) {
            throw ValidationException::withMessages(['scheduled_at' => 'The doctor is not available on this day.']);
        }

        if ($local->second !== 0 || ! in_array($local->format('H:i'), $plan['slots'], true)) {
            throw ValidationException::withMessages(['scheduled_at' => 'The doctor is not available at this time. Choose one of the offered times.']);
        }
    }

    /**
     * @param  array{start: string, end: string, break_start: ?string, break_end: ?string}  $day
     * @return list<string>
     */
    private function grid(array $day, int $slotMinutes): array
    {
        $toMinutes = fn (string $t) => (int) substr($t, 0, 2) * 60 + (int) substr($t, 3, 2);
        $start = $toMinutes($day['start']);
        $end = $toMinutes($day['end']);
        $breakStart = $day['break_start'] ? $toMinutes($day['break_start']) : null;
        $breakEnd = $day['break_end'] ? $toMinutes($day['break_end']) : null;

        $slots = [];
        for ($m = $start; $m + $slotMinutes <= $end; $m += $slotMinutes) {
            // A slot may not overlap the break.
            if ($breakStart !== null && $m < $breakEnd && $m + $slotMinutes > $breakStart) {
                continue;
            }
            $slots[] = sprintf('%02d:%02d', intdiv($m, 60), $m % 60);
        }

        return $slots;
    }
}
