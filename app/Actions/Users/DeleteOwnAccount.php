<?php

namespace App\Actions\Users;

use App\Enums\AppointmentStatus;
use App\Enums\RenewalStatus;
use App\Enums\Role;
use App\Models\PrescriptionRenewal;
use App\Models\User;
use App\Support\Audit;
use App\Support\Sessions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * A patient deletes their own account (app-store "delete account" requirement).
 *
 * Erased at once: name, email, password, profile (phone, address, NID, emergency contact…),
 * profile photo, notifications, care links, pending requests and every sign-in.
 * Kept, no longer linked to a name or email: medical records, prescriptions, lab reports,
 * vaccinations and past appointments, which the clinic must keep by law.
 * Staff accounts are closed by an administrator instead.
 */
class DeleteOwnAccount
{
    public function __invoke(User $user, string $password): void
    {
        if (! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages(['password' => 'Your password is incorrect.']);
        }
        if (array_diff($user->roleNames(), [Role::Patient->value]) !== []) {
            throw new AccessDeniedHttpException('Staff accounts cannot be deleted from the app. Please ask an administrator to close your account.');
        }

        $avatar = $user->avatar_path;

        DB::transaction(function () use ($user): void {
            $id = $user->getKey();

            // Upcoming visits free their slots; past ones stay in the history. Undecided renewal
            // requests leave the doctors' queues.
            $user->appointments()->whereIn('status', AppointmentStatus::active())->update(['status' => AppointmentStatus::Cancelled]);
            PrescriptionRenewal::query()->where('patient_id', $id)->where('status', RenewalStatus::Pending)->delete();

            $user->profile()->delete();
            $user->staffRequests()->delete();
            $user->notifications()->delete();
            DB::table('care_assignments')->where('patient_id', $id)->delete();

            $user->forceFill([
                'name' => 'Deleted user',
                'email' => "deleted-{$id}@deleted.invalid",
                'password' => Str::random(64),
                'remember_token' => Str::random(60),
                'email_verified_at' => null,
                'avatar_path' => null,
                'disabled_at' => now(),
                'deleted_at' => now(),
            ])->save();

            Sessions::endAll($user);
            Audit::event('ACCOUNT_DELETED', 'users', $id, $id);
        });

        if ($avatar) {
            Storage::disk('local')->delete($avatar);
        }
    }
}
