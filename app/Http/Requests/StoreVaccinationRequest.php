<?php

namespace App\Http\Requests;

use App\Support\ClinicCalendar;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class StoreVaccinationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('addVaccination', $this->route('patient'));
    }

    public function rules(): array
    {
        return [
            'vaccine' => ['required', 'string', 'max:500'],
            'administered_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.ClinicCalendar::today()],
            'dose' => ['nullable', 'string', 'max:50'],
            'next_due_on' => ['nullable', 'date_format:Y-m-d', 'after:administered_on'],
            'provider' => ['nullable', 'string', 'max:500'],
        ];
    }
}
