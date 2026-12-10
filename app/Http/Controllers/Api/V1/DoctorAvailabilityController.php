<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\DoctorTimeOff;
use App\Models\User;
use App\Services\DoctorScheduleService;
use App\Support\ClinicCalendar;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Booking information for any signed-in user. Only times are exposed, never who
 * booked them.
 */
#[Group('Doctors', weight: 3)]
class DoctorAvailabilityController extends Controller
{
    public function __construct(private readonly DoctorScheduleService $schedules) {}

    /** The doctor's slots for one clinic date, each marked available or not. */
    public function day(Request $request, User $doctor): JsonResponse
    {
        $this->ensureDoctor($doctor);
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];
        $plan = $this->schedules->availability($doctor, $date);

        return response()->json(['data' => [
            'date' => $date,
            'timezone' => config('app.clinic_timezone'),
            ...$plan,
            'taken' => $this->schedules->takenTimes($doctor, $date),
        ]]);
    }

    /** Working weekdays and upcoming time off, so calendars can disable closed days. */
    public function summary(User $doctor): JsonResponse
    {
        $this->ensureDoctor($doctor);
        $weekly = $this->schedules->weekly($doctor);
        $timeOff = $doctor->timeOff()->whereDate('ends_on', '>=', ClinicCalendar::today())->orderBy('starts_on')->get();

        return response()->json(['data' => [
            'working_weekdays' => array_column($weekly['days'], 'weekday'),
            'slot_minutes' => $weekly['slot_minutes'],
            'time_off' => $timeOff->map(fn (DoctorTimeOff $t) => DoctorTimeOffController::present($t))->all(),
        ]]);
    }

    private function ensureDoctor(User $doctor): void
    {
        if (! $doctor->hasRole(Role::Doctor)) {
            throw new NotFoundHttpException('Doctor not found.');
        }
    }
}
