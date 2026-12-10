<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\DoctorTimeOff;
use App\Models\User;
use App\Support\ClinicCalendar;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Leave and holidays for a doctor (inclusive date ranges, clinic calendar). */
#[Group('Doctors', weight: 3)]
class DoctorTimeOffController extends Controller
{
    /** A doctor's upcoming leave. */
    public function index(User $doctor): JsonResponse
    {
        $this->authorizeManage($doctor);

        $items = $doctor->timeOff()->whereDate('ends_on', '>=', ClinicCalendar::today())->orderBy('starts_on')->get();

        return response()->json(['data' => $items->map(fn (DoctorTimeOff $t) => self::present($t))->all()]);
    }

    /** Add leave; those days can't be booked. */
    public function store(Request $request, User $doctor): JsonResponse
    {
        $this->authorizeManage($doctor);
        $data = $request->validate([
            'starts_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.ClinicCalendar::today()],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:starts_on'],
            'reason' => ['nullable', 'string', 'max:200'],
        ], ['starts_on.after_or_equal' => 'Time off cannot start in the past.']);

        $timeOff = $doctor->timeOff()->create($data);

        return response()->json(['data' => self::present($timeOff)], 201);
    }

    /** Remove a period of leave. */
    public function destroy(User $doctor, DoctorTimeOff $timeOff): Response
    {
        $this->authorizeManage($doctor);
        abort_unless($timeOff->doctor_id === $doctor->getKey(), 404);

        $timeOff->delete();

        return response()->noContent();
    }

    /** @return array{id: string, starts_on: string, ends_on: string, reason: ?string} */
    public static function present(DoctorTimeOff $t): array
    {
        return ['id' => $t->id, 'starts_on' => $t->starts_on->format('Y-m-d'), 'ends_on' => $t->ends_on->format('Y-m-d'), 'reason' => $t->reason];
    }

    private function authorizeManage(User $doctor): void
    {
        if (! $doctor->hasRole(Role::Doctor)) {
            throw new NotFoundHttpException('Doctor not found.');
        }
        Gate::authorize('manage-doctor-schedule', $doctor);
    }
}
