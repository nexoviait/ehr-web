<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PrescriptionStatus;
use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Requests\StorePrescriptionRequest;
use App\Http\Resources\PrescriptionResource;
use App\Models\Prescription;
use App\Support\Notify;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

#[Group('Prescriptions', weight: 6)]
class PrescriptionController extends Controller
{
    /**
     * Pharmacists and administrators see every prescription; doctors see those for
     * their patients; patients see their own.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::enum(PrescriptionStatus::class)],
            'validity' => ['sometimes', Rule::in(['valid', 'expired'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();
        $seesAll = $user->hasRole(Role::Pharmacy) || $user->hasRole(Role::Admin);

        $prescriptions = Prescription::query()
            ->unless($seesAll, fn (Builder $q) => $q->where(function (Builder $q) use ($user): void {
                $q->where('patient_id', $user->getKey());

                if ($user->hasRole(Role::Doctor)) {
                    $q->orWhere('doctor_id', $user->getKey())
                        ->orWhereIn('patient_id', $user->assignedPatients()->select('users.id'));
                }
            }))
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($filters['validity'] ?? null, fn (Builder $q, string $validity) => $validity === 'valid' ? $q->valid() : $q->expired())
            ->with(['patient:id,name', 'doctor:id,name', 'dispenser:id,name', 'latestRenewal'])
            ->latest()
            ->paginate($filters['per_page'] ?? 25)
            ->withQueryString();

        return PrescriptionResource::collection($prescriptions);
    }

    /** Issue a prescription with one or more medicines (the patient's doctor). */
    public function store(StorePrescriptionRequest $request): JsonResponse
    {
        $prescription = Prescription::issue(
            patientId: $request->validated('patient_id'),
            doctorId: $request->user()->getKey(),
            items: $request->validated('items'),
            diagnosis: $request->validated('diagnosis'),
            advice: $request->validated('advice'),
        );
        Notify::prescriptionIssued($prescription);

        return (new PrescriptionResource($prescription->load('patient:id,name', 'doctor:id,name')))
            ->response()
            ->setStatusCode(201);
    }
}
