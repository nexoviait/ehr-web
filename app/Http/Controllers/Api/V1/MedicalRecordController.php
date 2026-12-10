<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMedicalRecordRequest;
use App\Http\Resources\MedicalRecordResource;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

#[Group('Patients and records', weight: 5)]
class MedicalRecordController extends Controller
{
    /** A patient's clinical notes (anyone who may see the patient). */
    public function index(User $patient): AnonymousResourceCollection
    {
        Gate::authorize('view', $patient);

        return MedicalRecordResource::collection(
            $patient->medicalRecords()->with('author:id,name')->latest()->paginate(50)
        );
    }

    /** Add a clinical note or diagnosis (the patient's doctor). */
    public function store(StoreMedicalRecordRequest $request, User $patient): JsonResponse
    {
        $record = $patient->medicalRecords()->create([
            ...$request->validated(),
            'author_id' => $request->user()->getKey(),
        ]);

        return (new MedicalRecordResource($record->load('author:id,name')))->response()->setStatusCode(201);
    }
}
