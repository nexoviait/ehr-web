<?php

namespace App\Providers;

use App\Enums\Role;
use App\Models\User;
use App\Policies\PatientPolicy;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // New passwords: at least 8 characters with letters and numbers; in production also not
        // one found in a public breach (checked privately against haveibeenpwned by hash prefix).
        Password::defaults(fn () => app()->isProduction()
            ? Password::min(8)->letters()->numbers()->uncompromised()
            : Password::min(8)->letters()->numbers());

        // Interactive API docs (/docs/api): open locally, administrators only elsewhere.
        Gate::define('viewApiDocs', fn (?User $user = null): bool => app()->environment('local') || (bool) $user?->hasRole(Role::Admin));

        // Staff photos appear in the doctor directory; a patient's photo is private to them, their
        // doctors and administrators.
        Gate::define('view-avatar', fn (User $viewer, User $owner): bool => $viewer->is($owner)
            || $viewer->hasRole(Role::Admin)
            || collect([Role::Doctor, Role::Pharmacy, Role::Lab, Role::Admin])->contains(fn (Role $r) => $owner->hasRole($r))
            || $viewer->canAccessPatient($owner));

        // The User policy governs access to a person *as a patient* (their medical data).
        Gate::policy(User::class, PatientPolicy::class);
        Gate::define('admin', fn (User $user): bool => $user->hasRole(Role::Admin));
        // Anyone who prescribes, dispenses, tests or administers (not patients).
        Gate::define('clinical-staff', fn (User $user): bool => collect([Role::Doctor, Role::Pharmacy, Role::Lab, Role::Admin])->contains(fn (Role $r) => $user->hasRole($r)));
        // The pharmacy counter and its back office. Administrators can stand in.
        Gate::define('pharmacy-desk', fn (User $user): bool => $user->hasRole(Role::Pharmacy) || $user->hasRole(Role::Admin));
        // The lab desk: finding patients and entering results. Administrators can stand in.
        Gate::define('lab-desk', fn (User $user): bool => $user->hasRole(Role::Lab) || $user->hasRole(Role::Admin));
        // The doctor's desk. Administrators stand in and see the whole clinic.
        Gate::define('doctor-desk', fn (User $user): bool => $user->hasRole(Role::Doctor) || $user->hasRole(Role::Admin));
        // A doctor's schedule, leave and professional profile: the doctor or an administrator.
        Gate::define('manage-doctor-schedule', fn (User $user, User $doctor): bool => $user->hasRole(Role::Admin) || $user->is($doctor));

        ResetPassword::createUrlUsing(fn ($user, string $token) => config('app.frontend_url')
            .'/reset-password?token='.$token.'&email='.urlencode($user->getEmailForPasswordReset()));

        // Say how long to wait instead of a bare "Too Many Attempts."
        $tooMany = function (Request $request, array $headers) {
            $seconds = (int) ($headers['Retry-After'] ?? 60);

            return response()->json([
                'message' => __('auth.too_many', ['seconds' => $seconds.' '.Str::plural('second', $seconds)]),
            ], 429, $headers);
        };
        // Per account and address (guessing one password), and per address (trying many accounts).
        RateLimiter::for('auth', fn (Request $request) => [
            Limit::perMinute(10)->by('acct|'.mb_strtolower(trim((string) $request->input('email'))).'|'.$request->ip())->response($tooMany),
            Limit::perMinute(30)->by('ip|'.$request->ip())->response($tooMany),
        ]);

        // Prescription codes act as tokens: cap attempts so they cannot be guessed at speed.
        RateLimiter::for('prescription-code', fn (Request $request) => Limit::perMinute(20)
            ->by('rx-code|'.($request->user()?->id ?: $request->ip())));

        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(120)
            ->by($request->user()?->id ?: $request->ip()));
    }
}
