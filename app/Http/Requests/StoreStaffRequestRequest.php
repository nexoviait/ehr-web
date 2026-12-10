<?php

namespace App\Http\Requests;

use App\Enums\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreStaffRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'role' => [
                'required',
                Rule::enum(Role::class)->only(Role::staff()),
                Rule::unique('staff_requests', 'role')->where('user_id', $this->user()->getKey()),
            ],
            'credentials' => ['required', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return ['role.unique' => 'You have already requested this role.'];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $role = Role::tryFrom((string) $this->input('role'));
            if ($role && $this->user()->hasRole($role)) {
                $validator->errors()->add('role', 'You already have this role.');
            }
        }];
    }
}
