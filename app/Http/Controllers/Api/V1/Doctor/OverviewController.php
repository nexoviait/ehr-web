<?php

namespace App\Http\Controllers\Api\V1\Doctor;

use App\Http\Controllers\Controller;
use App\Support\DoctorOverview;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

#[Group('Doctors', weight: 3)]
class OverviewController extends Controller
{
    /** The signed-in doctor's own practice (an administrator who also practises sees theirs). */
    public function __invoke(Request $request, DoctorOverview $overview): JsonResponse
    {
        return response()->json(['data' => $overview->for($request->user())]);
    }
}
