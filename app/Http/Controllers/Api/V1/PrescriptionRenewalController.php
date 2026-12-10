<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Prescriptions\DecideRenewal;
use App\Actions\Prescriptions\RequestRenewal;
use App\Enums\RenewalStatus;
use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Requests\StorePrescriptionRequest;
use App\Http\Resources\PrescriptionRenewalResource;
use App\Models\Prescription;
use App\Models\PrescriptionRenewal;
use App\Support\Notify;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

#[Group('Prescriptions', weight: 6)]
class PrescriptionRenewalController extends Controller
{
    /**
     * Patients see their own requests, doctors the ones addressed to them, admins all.
     * `as=doctor` narrows to the caller's own queue (a doctor who is also an admin).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::enum(RenewalStatus::class)],
            'as' => ['sometimes', Rule::in(['doctor'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();
        $ownQueue = ($filters['as'] ?? null) === 'doctor';

        $renewals = PrescriptionRenewal::query()
            ->when($ownQueue, fn (Builder $q) => $q->where('doctor_id', $user->getKey()))
            ->unless($ownQueue || $user->hasRole(Role::Admin), fn (Builder $q) => $q->where(function (Builder $q) use ($user): void {
                $q->where('patient_id', $user->getKey());

                if ($user->hasRole(Role::Doctor)) {
                    $q->orWhere('doctor_id', $user->getKey());
                }
            }))
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->with(PrescriptionRenewal::RESPONSE_RELATIONS)
            ->latest('id')
            ->paginate($filters['per_page'] ?? 25)
            ->withQueryString();

        return PrescriptionRenewalResource::collection($renewals);
    }

    /** Ask the issuing doctor to renew a used or expired prescription (the patient). */
    public function store(Request $request, Prescription $prescription, RequestRenewal $action): JsonResponse
    {
        Gate::authorize('requestRenewal', $prescription);
        $data = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);

        $renewal = $action->handle($prescription, $data['note'] ?? null);
        Notify::renewalRequested($renewal);

        return (new PrescriptionRenewalResource($renewal->load(PrescriptionRenewal::RESPONSE_RELATIONS)))
            ->response()
            ->setStatusCode(201);
    }

    /** Approve a renewal: issues a new prescription (items may be changed). */
    public function approve(Request $request, PrescriptionRenewal $renewal, DecideRenewal $action): PrescriptionRenewalResource
    {
        Gate::authorize('decide', $renewal);
        $changes = $request->validate([
            ...StorePrescriptionRequest::itemRules(required: false),
            'advice' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        return new PrescriptionRenewalResource($action->approve($renewal, $changes, $request->user()));
    }

    /** Decline a renewal with a reason the patient sees. */
    public function decline(Request $request, PrescriptionRenewal $renewal, DecideRenewal $action): PrescriptionRenewalResource
    {
        Gate::authorize('decide', $renewal);
        $data = $request->validate(['note' => ['required', 'string', 'max:1000']]);

        return new PrescriptionRenewalResource($action->decline($renewal, $data['note']));
    }
}
