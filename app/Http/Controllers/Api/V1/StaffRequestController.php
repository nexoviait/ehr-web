<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Role;
use App\Enums\StaffRequestStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStaffRequestRequest;
use App\Http\Resources\StaffRequestResource;
use App\Models\StaffRequest;
use App\Support\Notify;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

#[Group('Account', weight: 1)]
class StaffRequestController extends Controller
{
    /** Own applications, or every application for administrators. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::enum(StaffRequestStatus::class)],
            'role' => ['sometimes', Rule::enum(Role::class)->only(Role::staff())],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();

        return StaffRequestResource::collection(
            StaffRequest::query()
                ->unless($user->hasRole(Role::Admin), fn ($q) => $q->where('user_id', $user->getKey()))
                ->when($filters['status'] ?? null, fn ($q, string $status) => $q->where('status', $status))
                ->when($filters['role'] ?? null, fn ($q, string $role) => $q->where('role', $role))
                ->when($filters['search'] ?? null, fn ($q, string $term) => $q->whereHas('user', fn ($u) => $u
                    ->where('name', 'like', "%{$term}%")
                    ->orWhere('email', 'like', "%{$term}%")))
                ->with(['user:id,name,email', 'reviewer:id,name'])
                ->latest()
                ->paginate($filters['per_page'] ?? 50)
                ->withQueryString()
        );
    }

    /** Apply for a staff role (doctor, pharmacist or lab technician) with credentials. */
    public function store(StoreStaffRequestRequest $request): JsonResponse
    {
        $staffRequest = $request->user()->staffRequests()->create([
            ...$request->validated(),
            'status' => StaffRequestStatus::Pending,
        ]);
        Notify::staffRequested($staffRequest);

        return (new StaffRequestResource($staffRequest->load('user')))->response()->setStatusCode(201);
    }
}
