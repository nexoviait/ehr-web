<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\DoctorProfileResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** A doctor's professional profile (department, qualifications, workplace…). */
#[Group('Account', weight: 1)]
class DoctorProfileController extends Controller
{
    /** PUT /profile/doctor — the signed-in doctor edits their own profile. */
    public function update(Request $request): UserResource
    {
        $user = $request->user();
        if (! $user->hasRole(Role::Doctor)) {
            throw new AccessDeniedHttpException('Only doctors have a professional profile.');
        }

        $user->doctorProfile()->updateOrCreate([], $this->validated($request));

        return new UserResource($user->loadAccount());
    }

    /** PUT /doctors/{doctor}/profile — an administrator (or the doctor) edits it. */
    public function updateFor(Request $request, User $doctor): DoctorProfileResource
    {
        if (! $doctor->hasRole(Role::Doctor)) {
            throw new NotFoundHttpException('Doctor not found.');
        }
        Gate::authorize('manage-doctor-schedule', $doctor);

        $profile = $doctor->doctorProfile()->updateOrCreate([], $this->validated($request));

        return new DoctorProfileResource($profile->load('department'));
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'department_id' => ['nullable', 'uuid', 'exists:departments,id'],
            'specialization' => ['nullable', 'string', 'max:200'],
            'qualifications' => ['nullable', 'string', 'max:300'],
            'designation' => ['nullable', 'string', 'max:150'],
            'workplace' => ['nullable', 'string', 'max:200'],
            'experience_years' => ['nullable', 'integer', 'min:0', 'max:70'],
            'bmdc_number' => ['nullable', 'string', 'max:50'],
            'bio' => ['nullable', 'string', 'max:2000'],
        ]);
    }
}
