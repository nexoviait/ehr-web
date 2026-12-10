<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\Audit;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

#[Group('Authentication', weight: 0)]
class SessionController extends Controller
{
    /**
     * Sign in with a session cookie (the web app only).
     *
     * Call `GET /sanctum/csrf-cookie` first. Mobile and other clients use `POST /auth/token`.
     */
    public function store(LoginRequest $request): UserResource
    {
        if (! $request->hasSession()) {
            throw ValidationException::withMessages([
                'email' => 'Session login is only available to the web app. Use /api/v1/auth/token instead.',
            ]);
        }

        if (! Auth::guard('web')->attempt($request->only('email', 'password'), $request->boolean('remember'))) {
            Audit::event('LOGIN_FAILED', 'users', User::query()->where('email', $request->input('email'))->value('id'));
            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }
        // Said only after the password matched, so it reveals nothing to someone guessing.
        if (! Auth::guard('web')->user()->isActive()) {
            Auth::guard('web')->logout();
            throw ValidationException::withMessages(['email' => __('auth.deactivated')]);
        }

        $request->session()->regenerate();
        Audit::event('LOGIN', 'users', Auth::guard('web')->id());

        return new UserResource(Auth::guard('web')->user()->load('profile', 'roles'));
    }

    /** Sign out: end the session, or revoke the bearer token used for this request. */
    public function destroy(Request $request): Response
    {
        $token = $request->user()->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        } else {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return response()->noContent();
    }
}
