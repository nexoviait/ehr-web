<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\DoctorCardResource;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** The public doctor directory used for booking: professional details only, never contact or medical data. */
#[Group('Doctors', weight: 3)]
class DirectoryController extends Controller
{
    /**
     * Doctors with their professional details, for booking. Filters:
     * ?department=<id>, ?search= (name, specialty, qualifications, workplace or department).
     */
    public function doctors(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'department' => ['sometimes', 'nullable', 'uuid'],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);
        $term = trim((string) ($filters['search'] ?? ''));

        $doctors = User::query()
            ->withRole(Role::Doctor)
            ->when($filters['department'] ?? null, fn (Builder $q, string $id) => $q->whereHas('doctorProfile', fn (Builder $p) => $p->where('department_id', $id)))
            ->when($term !== '', fn (Builder $q) => $q->where(fn (Builder $q) => $q
                ->where('name', 'like', "%{$term}%")
                ->orWhereHas('doctorProfile', fn (Builder $p) => $p
                    ->where('specialization', 'like', "%{$term}%")
                    ->orWhere('qualifications', 'like', "%{$term}%")
                    ->orWhere('designation', 'like', "%{$term}%")
                    ->orWhere('workplace', 'like', "%{$term}%")
                    ->orWhereHas('department', fn (Builder $d) => $d
                        ->where('name', 'like', "%{$term}%")
                        ->orWhere('name_bn', 'like', "%{$term}%")))))
            ->with('doctorProfile.department')
            ->orderBy('name')
            ->get();

        return DoctorCardResource::collection($doctors);
    }
}
