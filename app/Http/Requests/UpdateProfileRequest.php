<?php

namespace App\Http\Requests;

use App\Support\ClinicCalendar;
use Illuminate\Foundation\Http\FormRequest;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'full_name' => ['required', 'string', 'max:200'],
            'phone' => ['nullable', 'string', 'max:100'],
            'date_of_birth' => ['nullable', 'date_format:Y-m-d', 'before:'.ClinicCalendar::today()],
            'blood_group' => ['nullable', 'string', 'max:20'],
            'allergies' => ['nullable', 'string', 'max:2000'],
            'gender' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:2000'],
            'nid_number' => ['nullable', 'string', 'max:50'],
            'emergency_contact_name' => ['nullable', 'string', 'max:200'],
            'emergency_contact_phone' => ['nullable', 'string', 'max:100'],
            'height_cm' => ['nullable', 'numeric', 'min:0', 'max:300'],
            'weight_kg' => ['nullable', 'numeric', 'min:0', 'max:500'],
            'occupation' => ['nullable', 'string', 'max:200'],
            'marital_status' => ['nullable', 'string', 'max:50'],
            'chronic_conditions' => ['nullable', 'string', 'max:5000'],
            'current_medications' => ['nullable', 'string', 'max:5000'],
        ];
    }

    /** Profile columns, with empty strings for cleared text fields. */
    public function profileAttributes(): array
    {
        $nullable = ['date_of_birth', 'height_cm', 'weight_kg'];

        return collect($this->safe()->except('full_name'))
            ->map(fn ($value, string $key) => $value ?? (in_array($key, $nullable, true) ? null : ''))
            ->all();
    }
}
