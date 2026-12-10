<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Support\Audit;
use App\Support\Sessions;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/** A signed-in person changes their password; every other browser and device is signed out. */
#[Group('Authentication', weight: 0)]
class PasswordController extends Controller
{
    /** Change the signed-in account's password; other devices are signed out. */
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', 'different:current_password', Password::defaults()],
        ], ['password.different' => 'Choose a password different from your current one.']);

        $user = $request->user();
        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'Your current password is incorrect.']);
        }

        $user->forceFill(['password' => $data['password'], 'remember_token' => Str::random(60)])->save();

        // Keep this browser or device signed in; end the rest.
        $token = $user->currentAccessToken();
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }
        Sessions::endAll(
            $user,
            $request->hasSession() ? $request->session()->getId() : null,
            $token instanceof PersonalAccessToken ? $token->getKey() : null,
        );
        Audit::event('PASSWORD_CHANGED', 'users', $user->getKey());

        return response()->json(['message' => 'Password changed. You were signed out on your other devices.']);
    }
}
