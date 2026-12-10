<?php

namespace App\Http\Controllers\Api\V1\Lab;

use App\Http\Controllers\Controller;
use App\Support\LabOverview;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

#[Group('Laboratory', weight: 7)]
class LabOverviewController extends Controller
{
    /** Lab dashboard: today's work, abnormal results, 7-day trend, most done tests. */
    public function __invoke(Request $request, LabOverview $overview): JsonResponse
    {
        return response()->json(['data' => $overview->for($request->user())]);
    }
}
