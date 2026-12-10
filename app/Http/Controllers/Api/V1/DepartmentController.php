<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\DepartmentResource;
use App\Models\Department;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

#[Group('Site and reference data', weight: 2)]
class DepartmentController extends Controller
{
    /** Clinical departments with the number of doctors in each. */
    public function __invoke(): AnonymousResourceCollection
    {
        return DepartmentResource::collection(
            Department::query()->withCount('doctorProfiles')->orderBy('sort_order')->get()
        );
    }
}
