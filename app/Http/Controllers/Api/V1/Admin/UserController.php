<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Users\ManageUsers;
use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password as PasswordRule;

#[Group('Administration', weight: 9)]
class UserController extends Controller
{
    /** List accounts, filtered by role, status, blood group or a name/email/phone search. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'role' => ['sometimes', Rule::enum(Role::class)],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            // "name" / "-name" / "created_at" / "-created_at" (a leading minus sorts descending)
            'sort' => ['sometimes', Rule::in(['name', '-name', 'created_at', '-created_at'])],
            'status' => ['sometimes', Rule::in(['active', 'disabled'])],
            'blood_group' => ['sometimes', Rule::in(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $sort = $filters['sort'] ?? 'name';

        $users = User::query()
            ->when($filters['role'] ?? null, fn ($q, string $role) => $q->withRole(Role::from($role)))
            ->when($filters['blood_group'] ?? null, fn ($q, string $group) => $q->whereHas('profile', fn ($p) => $p->where('blood_group', $group)))
            ->when(($filters['status'] ?? null) === 'active', fn ($q) => $q->whereNull('disabled_at'))
            ->when(($filters['status'] ?? null) === 'disabled', fn ($q) => $q->whereNotNull('disabled_at'))
            ->when($filters['search'] ?? null, fn ($q, string $s) => $q->where(fn ($q) => $q
                ->where('name', 'like', "%{$s}%")
                ->orWhere('email', 'like', "%{$s}%")
                ->orWhereHas('profile', fn ($p) => $p->where('phone', 'like', "%{$s}%"))))
            ->with('roles', 'profile')
            ->orderBy(ltrim($sort, '-'), str_starts_with($sort, '-') ? 'desc' : 'asc')
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 25)
            ->withQueryString();

        return UserResource::collection($users);
    }

    /** Create an account for a member of staff or a patient. */
    public function store(Request $request, ManageUsers $users): JsonResponse
    {
        $data = $request->merge(['email' => strtolower(trim((string) $request->input('email')))])->validate([
            ...$this->detailRules(),
            ...$this->roleRules(),
            'password' => ['nullable', 'string', PasswordRule::min(8)],
            'doctor' => ['nullable', 'array'],
            'doctor.department_id' => ['nullable', 'uuid', Rule::exists('departments', 'id')],
            'doctor.specialization' => ['nullable', 'string', 'max:200'],
            'doctor.bmdc_number' => ['nullable', 'string', 'max:50'],
        ], $this->messages());

        $user = $users->create(
            trim($data['name']), $data['email'], $data['phone'] ?? null,
            array_map(fn (string $r) => Role::from($r), $data['roles']),
            $data['password'] ?? null, $data['doctor'] ?? [],
        );

        return $this->show($user)->response()->setStatusCode(201);
    }

    /** Edit an account's name, email and phone. */
    public function update(Request $request, User $user, ManageUsers $users): UserResource
    {
        if ($request->has('email')) {
            $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        }
        $rules = collect($this->detailRules($user))->map(fn (array $r) => ['sometimes', ...$r])->all();

        return $this->show($users->update($user, $request->validate($rules, $this->messages())));
    }

    /** Replace an account's roles (at least one; the last active admin can't be removed). */
    public function roles(Request $request, User $user, ManageUsers $users): UserResource
    {
        $data = $request->validate($this->roleRules(), $this->messages());

        return $this->show($users->setRoles($request->user(), $user, array_map(fn (string $r) => Role::from($r), $data['roles'])));
    }

    /** Deactivate an account: it is signed out everywhere and can no longer sign in. */
    public function deactivate(Request $request, User $user, ManageUsers $users): UserResource
    {
        return $this->show($users->deactivate($request->user(), $user));
    }

    /** Reactivate a deactivated account. */
    public function activate(User $user, ManageUsers $users): UserResource
    {
        return $this->show($users->activate($user));
    }

    /** Email the account a link to set a new password. */
    public function passwordReset(User $user): JsonResponse
    {
        Password::sendResetLink(['email' => $user->email]);

        return response()->json(['message' => "A password reset link was sent to {$user->email}."]);
    }

    private function show(User $user): UserResource
    {
        return new UserResource($user->fresh(['roles', 'profile', 'doctorProfile']));
    }

    private function detailRules(?User $user = null): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user?->getKey())],
            'phone' => ['nullable', 'string', 'max:40', 'regex:/^[0-9+\-\s()]+$/'],
        ];
    }

    private function roleRules(): array
    {
        return ['roles' => ['required', 'array', 'min:1'], 'roles.*' => ['distinct', Rule::enum(Role::class)]];
    }

    private function messages(): array
    {
        return [
            'email.unique' => 'An account with this email already exists.',
            'roles.required' => 'Choose at least one role.',
            'roles.min' => 'Choose at least one role.',
            'roles.*.enum' => 'Choose a valid role.',
            'phone.regex' => 'Use digits, spaces, +, - and brackets only.',
        ];
    }
}
