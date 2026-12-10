<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\PrescriptionCodeRequest;
use App\Http\Resources\Pharmacy\MedicineResource;
use App\Http\Resources\PrescriptionResource;
use App\Models\Prescription;
use App\Support\Audit;
use App\Support\DoseCalculator;
use App\Support\MedicineMatcher;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Support\Facades\Gate;

#[Group('Prescriptions', weight: 6)]
class PrescriptionLookupController extends Controller
{
    /** Pharmacy: look up a prescription by its code, with matching stock and suggested quantities. */
    public function __invoke(PrescriptionCodeRequest $request): PrescriptionResource
    {
        Gate::authorize('lookup', Prescription::class);

        $prescription = $request->prescription();
        Audit::record('VIEW', $prescription);

        // For each prescribed line: products that can fill it (with stock) and how many to give.
        $plan = $prescription->items->map(fn ($item) => [
            'prescription_item_id' => $item->id,
            'medication' => $item->medication,
            'dosage' => $item->dosage,
            'duration' => $item->duration,
            'suggested_quantity' => DoseCalculator::quantity($item->dosage, $item->duration),
            'matches' => MedicineResource::collection(MedicineMatcher::for($item->medication)),
        ])->values();

        return (new PrescriptionResource($prescription->load(['patient:id,name', 'doctor:id,name', 'dispenser:id,name'])))
            ->withCode()
            ->additional(['plan' => $plan]);
    }
}
