<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateDoctorScheduleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // DoctorScheduleController checks admin-or-self.
    }

    public function rules(): array
    {
        return [
            'slot_minutes' => ['required', 'integer', Rule::in(config('ehr.slot_lengths'))],
            'days' => ['present', 'array', 'max:7'],
            'days.*.weekday' => ['required', 'integer', 'between:0,6', 'distinct'],
            'days.*.start' => ['required', 'date_format:H:i'],
            'days.*.end' => ['required', 'date_format:H:i', 'after:days.*.start'],
            'days.*.break_start' => ['nullable', 'date_format:H:i', 'required_with:days.*.break_end'],
            'days.*.break_end' => ['nullable', 'date_format:H:i', 'required_with:days.*.break_start'],
        ];
    }

    public function messages(): array
    {
        return [
            'slot_minutes.in' => 'Choose an appointment length of '.implode(', ', config('ehr.slot_lengths')).' minutes.',
            'days.*.weekday.distinct' => 'Each day can only appear once.',
            'days.*.end.after' => 'The end time must be after the start time.',
        ];
    }

    /** A break must sit inside the working hours and end after it starts. */
    public function after(): array
    {
        return [function (Validator $validator): void {
            foreach ((array) $this->input('days', []) as $i => $day) {
                $start = $day['start'] ?? null;
                $end = $day['end'] ?? null;
                $breakStart = $day['break_start'] ?? null;
                $breakEnd = $day['break_end'] ?? null;
                if (! $breakStart || ! $breakEnd || ! $start || ! $end) {
                    continue;
                }
                if ($breakStart < $start || $breakEnd > $end || $breakEnd <= $breakStart) {
                    $validator->errors()->add("days.{$i}.break_start", 'The break must be within the working hours and end after it starts.');
                }
            }
        }];
    }
}
