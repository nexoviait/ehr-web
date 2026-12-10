<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\RegisterPatient;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

#[Group('Authentication', weight: 0)]
class RegisterController extends Controller
{
    /**
     * Create a patient account.
     *
     * Browser clients are signed into the session; mobile clients pass `device_name` and receive a
     * bearer token instead. Staff accounts are created by an administrator.
     */
    public function __invoke(RegisterRequest $request, RegisterPatient $register): JsonResponse
    {
        $user = $register->handle($request->validated());

        $resource = new UserResource($user);

        if ($request->filled('device_name')) {
            return $resource->additional([
                'token' => $user->createToken($request->string('device_name'))->plainTextToken,
            ])->response()->setStatusCode(201);
        }

        if ($request->hasSession()) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();
        }

        return $resource->response()->setStatusCode(201);
    }
}
