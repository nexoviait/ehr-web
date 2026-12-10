<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class StorePrescriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $patient = User::find($this->input('patient_id'));

        // An unknown patient is a validation error, not an authorization one.
        return $patient === null || Gate::allows('writeClinical', $patient);
    }

    /** The medicine lines; shared with renewal approval, where the doctor may edit them. */
    public static function itemRules(bool $required = true): array
    {
        return [
            'items' => [$required ? 'required' : 'sometimes', 'array', 'min:1', 'max:20'],
            'items.*.medication' => ['required', 'string', 'max:500'],
            'items.*.dosage' => ['required', 'string', 'max:500'],
            'items.*.duration' => ['required', 'string', 'max:500'],
            'items.*.instructions' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function rules(): array
    {
        return [
            'patient_id' => ['required', 'uuid', 'exists:users,id'],
            'diagnosis' => ['nullable', 'string', 'max:500'],
            'advice' => ['nullable', 'string', 'max:5000'],
            ...self::itemRules(),
        ];
    }
}
