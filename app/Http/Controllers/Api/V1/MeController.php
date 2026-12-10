<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Request;

#[Group('Authentication', weight: 0)]
class MeController extends Controller
{
    /** The signed-in account: roles, home portal and profile. */
    public function __invoke(Request $request): UserResource
    {
        return new UserResource($request->user()->loadAccount());
    }
}
