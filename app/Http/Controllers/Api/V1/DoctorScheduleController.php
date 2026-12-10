<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateDoctorScheduleRequest;
use App\Models\User;
use App\Services\DoctorScheduleService;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** A doctor's weekly consultation hours, managed by the doctor or an administrator. */
#[Group('Doctors', weight: 3)]
class DoctorScheduleController extends Controller
{
    public function __construct(private readonly DoctorScheduleService $schedules) {}

    /** A doctor's weekly consultation hours (the doctor or an admin). */
    public function show(User $doctor): JsonResponse
    {
        $this->authorizeManage($doctor);

        return response()->json(['data' => $this->schedules->weekly($doctor)]);
    }

    /** Replace a doctor's weekly consultation hours and slot length. */
    public function update(UpdateDoctorScheduleRequest $request, User $doctor): JsonResponse
    {
        $this->authorizeManage($doctor);
        $data = $request->validated();

        DB::transaction(function () use ($doctor, $data): void {
            $doctor->doctorProfile()->updateOrCreate([], ['slot_minutes' => $data['slot_minutes'], 'schedule_custom' => true]);
            $doctor->schedules()->delete();
            foreach ($data['days'] as $day) {
                $doctor->schedules()->create([
                    'weekday' => $day['weekday'],
                    'start_time' => $day['start'],
                    'end_time' => $day['end'],
                    'break_start' => $day['break_start'] ?? null,
                    'break_end' => $day['break_end'] ?? null,
                ]);
            }
        });

        return response()->json(['data' => $this->schedules->weekly($doctor->fresh())]);
    }

    private function authorizeManage(User $doctor): void
    {
        if (! $doctor->hasRole(Role::Doctor)) {
            throw new NotFoundHttpException('Doctor not found.');
        }
        Gate::authorize('manage-doctor-schedule', $doctor);
    }
}
