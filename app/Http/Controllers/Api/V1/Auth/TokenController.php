<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\TokenRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\Audit;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

#[Group('Authentication', weight: 0)]
class TokenController extends Controller
{
    /**
     * Sign in and get a bearer token (mobile and other API clients).
     *
     * Tokens expire after 30 days. Send them as `Authorization: Bearer <token>`.
     */
    public function __invoke(TokenRequest $request): JsonResponse
    {
        $user = User::where('email', $request->string('email'))->first();

        if (! $user || ! Hash::check($request->string('password'), $user->password)) {
            Audit::event('LOGIN_FAILED', 'users', $user?->getKey());
            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }
        // Said only after the password matched, so it reveals nothing to someone guessing.
        if (! $user->isActive()) {
            throw ValidationException::withMessages(['email' => __('auth.deactivated')]);
        }

        Audit::event('LOGIN', 'users', $user->getKey(), $user->getKey());

        return (new UserResource($user->load('profile', 'roles')))
            ->additional(['token' => $user->createToken($request->string('device_name'))->plainTextToken])
            ->response()
            ->setStatusCode(201);
    }
}
