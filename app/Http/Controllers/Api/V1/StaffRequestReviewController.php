<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Staff\ReviewStaffRequest;
use App\Http\Controllers\Controller;
use App\Http\Requests\ReviewStaffRequestRequest;
use App\Http\Resources\StaffRequestResource;
use App\Models\StaffRequest;
use Dedoc\Scramble\Attributes\Group;

#[Group('Administration', weight: 9)]
class StaffRequestReviewController extends Controller
{
    /** Approve or reject a staff application (admin). */
    public function __invoke(ReviewStaffRequestRequest $request, StaffRequest $staffRequest, ReviewStaffRequest $review): StaffRequestResource
    {
        return new StaffRequestResource(
            $review->handle($request->user(), $staffRequest, $request->boolean('approve'))
        );
    }
}
