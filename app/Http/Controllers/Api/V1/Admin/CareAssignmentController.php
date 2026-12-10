<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCareAssignmentRequest;
use App\Models\CareAssignment;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;

#[Group('Administration', weight: 9)]
class CareAssignmentController extends Controller
{
    /** Idempotent: 201 when created, 200 when the assignment already existed. */
    public function store(StoreCareAssignmentRequest $request): JsonResponse
    {
        $assignment = CareAssignment::firstOrCreate($request->validated());

        return response()->json([
            'data' => [
                'id' => $assignment->id,
                'patient_id' => $assignment->patient_id,
                'doctor_id' => $assignment->doctor_id,
            ],
        ], $assignment->wasRecentlyCreated ? 201 : 200);
    }
}
