<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVaccinationRequest;
use App\Http\Resources\VaccinationResource;
use App\Models\User;
use App\Models\Vaccination;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

#[Group('Patients and records', weight: 5)]
class VaccinationController extends Controller
{
    /** A patient's vaccinations, with dose, next due date and who recorded it. */
    public function index(User $patient): AnonymousResourceCollection
    {
        Gate::authorize('view', $patient);

        return VaccinationResource::collection($patient->vaccinations()->with('recorder:id,name')->latest('administered_on')->get());
    }

    /** Record a vaccination (the patient's doctor, or the patient as self-reported). */
    public function store(StoreVaccinationRequest $request, User $patient): JsonResponse
    {
        $vaccination = $patient->vaccinations()->create([
            ...$request->validated(),
            'provider' => $request->validated('provider') ?? '',
            'recorded_by' => $request->user()->getKey(),
            'self_reported' => $request->user()->is($patient),
        ]);

        return (new VaccinationResource($vaccination->load('recorder:id,name')))->response()->setStatusCode(201);
    }

    /** Delete a vaccination (the patient for self-reported entries, or whoever recorded it). */
    public function destroy(User $patient, Vaccination $vaccination): Response
    {
        abort_unless($vaccination->patient_id === $patient->getKey(), 404);
        Gate::authorize('delete', $vaccination);
        $vaccination->delete();

        return response()->noContent();
    }
}
