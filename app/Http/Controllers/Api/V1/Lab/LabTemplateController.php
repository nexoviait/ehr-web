<?php

namespace App\Http\Controllers\Api\V1\Lab;

use App\Http\Controllers\Controller;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;

/** Ready-made panels (CBC, lipid profile and so on) to start a report from. */
#[Group('Laboratory', weight: 7)]
class LabTemplateController extends Controller
{
    /** Test templates with parameters, units and reference ranges. */
    public function __invoke(): JsonResponse
    {
        $templates = collect(config('lab_tests.templates'))->map(fn (array $t) => [
            'code' => $t['code'],
            'name' => $t['name'],
            'specimen' => $t['specimen'],
            'parameters' => array_map(fn (array $p) => ['parameter' => $p[0], 'unit' => $p[1], 'reference_range' => $p[2]], $t['parameters']),
        ])->values();

        return response()->json(['data' => $templates]);
    }
}
