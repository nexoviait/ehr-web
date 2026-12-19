<?php

namespace App\Actions\Users;

use App\Enums\Role;
use App\Models\User;
use App\Support\Audit;
use App\Support\Sessions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/**
 * What an administrator does to accounts: create (staff or patients), edit, change roles, switch
 * off and on. Guards keep the site manageable: an admin can't remove their own admin role or
 * deactivate themself, and the last active administrator can't be removed.
 */
class ManageUsers
{
    /**
     * @param  list<Role>  $roles
     * @param  array{department_id?: ?string, specialization?: ?string, bmdc_number?: ?string}  $doctor
     */
    public function create(string $name, string $email, ?string $phone, array $roles, ?string $password, array $doctor = []): User
    {
        $user = DB::transaction(function () use ($name, $email, $phone, $roles, $password, $doctor): User {
            $user = User::create([
                'name' => $name,
                'email' => $email,
                // Without a chosen password the account gets an unguessable one and an email to set their own.
                'password' => $password ?? Str::password(40),
            ]);
            // An administrator vouched for this address.
            $user->forceFill(['email_verified_at' => now()])->save();
            $user->profile()->create(['phone' => $phone ?? '']);
            foreach ($roles as $role) {
                $user->assignRole($role);
            }
            if (in_array(Role::Doctor, $roles, true)) {
                $user->doctorProfile()->create(array_filter($doctor, fn ($v) => $v !== null && $v !== ''));
            }
            Audit::record('INSERT', $user);

            return $user;
        });

        if ($password === null) {
            Password::sendResetLink(['email' => $user->email]);
        }

        return $user;
    }

    public function update(User $user, array $data): User
    {
        DB::transaction(function () use ($user, $data): void {
            $user->fill(array_intersect_key($data, array_flip(['name', 'email'])))->save();
            if (array_key_exists('phone', $data)) {
                $user->profile()->updateOrCreate([], ['phone' => $data['phone'] ?? '']);
            }
            Audit::record('UPDATE', $user);
        });

        return $user;
    }

    /** @param  list<Role>  $roles */
    public function setRoles(User $actor, User $user, array $roles): User
    {
        DB::transaction(function () use ($actor, $user, $roles): void {
            $losingAdmin = $user->hasRole(Role::Admin) && ! in_array(Role::Admin, $roles, true);
            if ($losingAdmin && $actor->is($user)) {
                throw new ConflictHttpException('You cannot remove your own administrator role.');
            }
            if ($losingAdmin) {
                $this->keepAnAdmin($user);
            }

            $user->roles()->whereNotIn('role', array_map(fn (Role $r) => $r->value, $roles))->delete();
            foreach ($roles as $role) {
                $user->assignRole($role);
            }
            if (in_array(Role::Doctor, $roles, true) && ! $user->doctorProfile()->exists()) {
                $user->doctorProfile()->create([]);
            }
            $user->unsetRelation('roles');
            Audit::record('UPDATE', $user);
        });

        return $user;
    }

    public function deactivate(User $actor, User $user): User
    {
        if ($actor->is($user)) {
            throw new ConflictHttpException('You cannot deactivate your own account.');
        }

        DB::transaction(function () use ($user): void {
            if ($user->hasRole(Role::Admin)) {
                $this->keepAnAdmin($user);
            }
            $user->forceFill(['disabled_at' => now()])->save();
            // Signed in elsewhere? Those sessions and tokens stop working now.
            Sessions::endAll($user);
            Audit::record('UPDATE', $user);
        });

        return $user;
    }

    public function activate(User $user): User
    {
        if ($user->deleted_at !== null) {
            throw new ConflictHttpException('This account was deleted by its owner and cannot be reactivated.');
        }

        $user->forceFill(['disabled_at' => null])->save();
        Audit::record('UPDATE', $user);

        return $user;
    }

    /** Refuses when $leaving is the only active administrator. */
    private function keepAnAdmin(User $leaving): void
    {
        $others = User::query()->withRole(Role::Admin)->whereNull('disabled_at')->whereKeyNot($leaving->getKey())->lockForUpdate()->count();
        if ($others === 0) {
            throw new ConflictHttpException('There must be at least one active administrator.');
        }
    }
}
