<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\DepartmentResource;
use App\Models\User;
use App\Services\DoctorScheduleService;
use App\Support\ClinicCalendar;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Doctors for administrators: professional details plus consultation-hours summary. */
#[Group('Administration', weight: 9)]
class DoctorController extends Controller
{
    public function __construct(private readonly DoctorScheduleService $schedules) {}

    /** List doctors with their department, profile and schedule status (admin). */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'department' => ['sometimes', 'nullable', 'uuid'],
        ]);
        $term = trim((string) ($filters['search'] ?? ''));
        $today = ClinicCalendar::today();

        $doctors = User::query()
            ->withRole(Role::Doctor)
            ->when($filters['department'] ?? null, fn (Builder $q, string $id) => $q->whereHas('doctorProfile', fn (Builder $p) => $p->where('department_id', $id)))
            ->when($term !== '', fn (Builder $q) => $q->where(fn (Builder $q) => $q
                ->where('name', 'like', "%{$term}%")
                ->orWhere('email', 'like', "%{$term}%")
                ->orWhereHas('doctorProfile', fn (Builder $p) => $p->where('qualifications', 'like', "%{$term}%")->orWhere('workplace', 'like', "%{$term}%"))))
            ->with(['doctorProfile.department', 'schedules'])
            ->withCount(['timeOff as upcoming_time_off' => fn (Builder $q) => $q->whereDate('ends_on', '>=', $today)])
            ->orderBy('name')
            ->get();

        return response()->json(['data' => $doctors->map(function (User $d): array {
            $p = $d->doctorProfile;

            return [
                'id' => $d->id,
                'name' => $d->name,
                'email' => $d->email,
                'avatar_url' => $d->avatarUrl(),
                'department' => $p?->department ? new DepartmentResource($p->department) : null,
                'specialization' => $p?->specialization,
                'qualifications' => $p?->qualifications,
                'designation' => $p?->designation,
                'workplace' => $p?->workplace,
                'experience_years' => $p?->experience_years,
                'bmdc_number' => $p?->bmdc_number,
                'bio' => $p?->bio,
                'schedule' => $this->schedules->weekly($d),
                'upcoming_time_off' => (int) $d->upcoming_time_off,
            ];
        })->all()]);
    }
}
