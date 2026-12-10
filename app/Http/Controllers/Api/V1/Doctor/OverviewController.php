<?php

namespace App\Http\Controllers\Api\V1\Doctor;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Support\DoctorOverview;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

#[Group('Doctors', weight: 3)]
class OverviewController extends Controller
{
    /** The signed-in doctor's own practice; an administrator who doesn't practise sees the whole clinic. */
    public function __invoke(Request $request, DoctorOverview $overview): JsonResponse
    {
        $user = $request->user();

        return response()->json(['data' => $overview->for($user->hasRole(Role::Doctor) ? $user : null)]);
    }
}
