<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\PatientResource;
use App\Models\TestReport;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

#[Group('Patients and records', weight: 5)]
class PatientController extends Controller
{
    /** A doctor's care panel, or every patient for administrators. */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', User::class);

        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();
        $search = trim((string) ($filters['search'] ?? ''));

        $patients = ($user->hasRole(Role::Admin) ? User::query()->withRole(Role::Patient) : $user->assignedPatients())
            ->when($search, fn ($q) => $q->where('users.name', 'like', "%{$search}%"))
            ->with('profile')
            ->orderBy('users.name')
            ->paginate($filters['per_page'] ?? 50)
            ->withQueryString();

        return PatientResource::collection($patients);
    }

    /** Patient 360°: profile, history, prescriptions, vaccinations and visits. */
    public function show(User $patient): PatientResource
    {
        Gate::authorize('view', $patient);

        return new PatientResource($patient->load([
            'profile',
            'medicalRecords' => fn ($q) => $q->with('author:id,name')->latest(),
            'prescriptions' => fn ($q) => $q->with(['patient:id,name', 'doctor:id,name', 'dispenser:id,name', 'latestRenewal'])->latest(),
            'vaccinations' => fn ($q) => $q->with('recorder:id,name')->latest('administered_on'),
            'testReports' => fn ($q) => $q->with(TestReport::RESPONSE_RELATIONS)->latest('reported_on')->latest(),
            'appointments' => fn ($q) => $q->with(['patient:id,name', 'doctor:id,name'])->latest('scheduled_at'),
        ]));
    }
}
