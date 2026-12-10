<?php

namespace App\Http\Requests;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreCareAssignmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Route is behind the `admin` gate.
    }

    public function rules(): array
    {
        return [
            'patient_id' => ['required', 'uuid', 'exists:users,id'],
            'doctor_id' => ['required', 'uuid', 'exists:users,id', 'different:patient_id'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            if (! User::find($this->input('patient_id'))->hasRole(Role::Patient)) {
                $validator->errors()->add('patient_id', 'Select a registered patient.');
            }
            if (! User::find($this->input('doctor_id'))->hasRole(Role::Doctor)) {
                $validator->errors()->add('doctor_id', 'Select a verified doctor.');
            }
        }];
    }
}
