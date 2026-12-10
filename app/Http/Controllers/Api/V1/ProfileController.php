<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

#[Group('Account', weight: 1)]
class ProfileController extends Controller
{
    /** The caller's own profile. */
    public function show(Request $request): UserResource
    {
        return new UserResource($request->user()->loadAccount());
    }

    /** Update the caller's own personal, medical and emergency-contact details. */
    public function update(UpdateProfileRequest $request): UserResource
    {
        $user = $request->user();

        DB::transaction(function () use ($request, $user): void {
            $user->update(['name' => $request->validated('full_name')]);
            $user->profile()->updateOrCreate([], $request->profileAttributes());
        });

        return new UserResource($user->fresh()->loadAccount());
    }
}
