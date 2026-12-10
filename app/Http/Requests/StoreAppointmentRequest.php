<?php

namespace App\Http\Requests;

use App\Enums\Role;
use App\Models\Appointment;
use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class StoreAppointmentRequest extends FormRequest
{
    /** A patient books for themself; an administrator books for the patient they name. */
    public function authorize(): bool
    {
        return $this->filled('patient_id')
            ? Gate::allows('createFor', Appointment::class)
            : Gate::allows('create', Appointment::class) || Gate::allows('createFor', Appointment::class);
    }

    public function rules(): array
    {
        return [
            // Required when the person booking is not a patient themself (an administrator).
            'patient_id' => [
                Rule::requiredIf(! $this->user()->hasRole(Role::Patient)), 'nullable', 'uuid',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (! User::find($value)?->hasRole(Role::Patient)) {
                        $fail('Choose a patient account.');
                    }
                },
            ],
            'doctor_id' => ['required', 'uuid'],
            'scheduled_at' => ['required', 'date', 'after:now'],
            'reason' => ['required', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return ['scheduled_at.after' => 'Choose a future appointment time.'];
    }

    /** Who the visit is for. */
    public function patient(): User
    {
        return $this->filled('patient_id') ? User::findOrFail($this->validated('patient_id')) : $this->user();
    }
}
