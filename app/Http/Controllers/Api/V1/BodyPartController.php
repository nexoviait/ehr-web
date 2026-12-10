<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\BodyPart;
use App\Http\Controllers\Controller;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;

/** The bilingual body-part catalogue shared by the web and mobile clients. */
#[Group('Site and reference data', weight: 2)]
class BodyPartController extends Controller
{
    /** Body parts (organs and bones) records and reports can be tagged with. */
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'data' => array_map(fn (BodyPart $part) => $part->toArray(), BodyPart::cases()),
        ])->setCache(['public' => false, 'max_age' => 3600]);
    }
}
