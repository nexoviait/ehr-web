<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;

#[Group('Site and reference data', weight: 2)]
class HealthController extends Controller
{
    /** Service health check. */
    public function __invoke(): JsonResponse
    {
        return response()->json(['status' => 'ok']);
    }
}
