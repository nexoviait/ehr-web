<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class ReviewStaffRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('review', $this->route('staffRequest'));
    }

    public function rules(): array
    {
        return ['approve' => ['required', 'boolean']];
    }
}
