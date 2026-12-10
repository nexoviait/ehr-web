<?php

namespace App\Http\Requests;

use App\Enums\BodyPart;
use App\Enums\RecordKind;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class StoreMedicalRecordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('writeClinical', $this->route('patient'));
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:500'],
            // Lab results are recorded as test reports; older "Lab result" notes remain readable.
            'kind' => ['required', Rule::enum(RecordKind::class)->except([RecordKind::LabResult])],
            'body_part' => ['nullable', Rule::enum(BodyPart::class)],
            'content' => ['required', 'string', 'max:20000'],
        ];
    }
}
