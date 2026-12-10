<?php

namespace App\Http\Requests;

use App\Enums\BodyPart;
use App\Enums\Role;
use App\Models\User;
use App\Support\ClinicCalendar;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreTestReportRequest extends FormRequest
{
    public const MAX_FILE_KB = 10 * 1024;

    public const MAX_RESULTS = 60;

    public function authorize(): bool
    {
        return Gate::allows('writeTestReport', $this->route('patient'));
    }

    public function rules(): array
    {
        return [
            'test_name' => ['required', 'string', 'max:200'],
            'reported_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.ClinicCalendar::today()],
            'specimen' => ['nullable', 'string', 'max:100'],
            'referred_by' => ['nullable', 'uuid', Rule::exists('user_roles', 'user_id')->where('role', Role::Doctor->value)],
            'body_part' => ['nullable', Rule::enum(BodyPart::class)],
            // `mimes` checks the file's real content, so a renamed file is rejected.
            'file' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:'.self::MAX_FILE_KB],
            'result_text' => ['nullable', 'string', 'max:20000'],
            'results' => ['nullable', 'array', 'max:'.self::MAX_RESULTS],
            'results.*.parameter' => ['required', 'string', 'max:150'],
            'results.*.value' => ['required', 'string', 'max:100'],
            'results.*.unit' => ['nullable', 'string', 'max:50'],
            'results.*.reference_range' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** A report must say something: a results table, typed findings, or an attached file. */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($this->hasFile('file') || filled($this->input('result_text')) || ! empty($this->input('results'))) {
                    return;
                }
                $validator->errors()->add('results', 'Enter at least one result, type the findings, or attach the report file.');
            },
        ];
    }

    public function messages(): array
    {
        return [
            'file.mimes' => 'The report must be a PDF, JPG or PNG file.',
            'file.max' => 'The report file must be 10 MB or smaller.',
            'referred_by.exists' => 'Choose a doctor from the list.',
            'results.max' => 'A report can hold at most :max results.',
            'results.*.parameter.required' => 'Name the test parameter.',
            'results.*.value.required' => 'Enter the result value.',
            'reported_on.before_or_equal' => 'The test date cannot be in the future.',
        ];
    }

    /** The patient the report is filed on (route-bound). */
    public function patient(): User
    {
        return $this->route('patient');
    }
}
