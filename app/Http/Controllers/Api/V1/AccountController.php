<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Users\DeleteOwnAccount;
use App\Http\Controllers\Controller;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

#[Group('Account', weight: 1)]
class AccountController extends Controller
{
    /**
     * Permanently delete the signed-in account (patients only).
     *
     * Confirm with the account's password. Name, email, password, profile, photo and every
     * sign-in are erased at once and the email can be registered again. Medical records the
     * clinic must keep by law (records, prescriptions, lab reports, vaccinations, past visits)
     * stay, no longer linked to a name. Upcoming appointments are cancelled. This cannot be undone.
     *
     * Staff accounts (doctor, pharmacy, lab, admin) get `403`: an administrator closes them.
     */
    public function destroy(Request $request, DeleteOwnAccount $delete): JsonResponse
    {
        $data = $request->validate([
            /** The account's current password. @example secret-pass-123 */
            'password' => ['required', 'string'],
        ]);

        $delete($request->user(), $data['password']);

        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['message' => 'Your account has been deleted.']);
    }
}
