<?php

namespace App\Http\Requests\Pharmacy;

use App\Enums\MedicineForm;
use App\Models\Medicine;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Adding a medicine (POST) or editing it (PATCH, where every field is optional). */
class MedicineRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the route group checks the pharmacy-desk gate
    }

    public function rules(): array
    {
        /** @var Medicine|null $medicine */
        $medicine = $this->route('medicine');
        $required = $medicine ? 'sometimes' : 'required';
        $strength = $this->input('strength', $medicine?->strength);
        $form = $this->input('form', $medicine?->form?->value ?? 'tablet');
        $maker = $this->input('manufacturer', $medicine?->manufacturer);

        return [
            // The same brand, strength, form and maker is one catalogue entry (two companies may share a brand name).
            'name' => [$required, 'string', 'max:200', Rule::unique('medicines', 'name')
                ->where(fn ($q) => $q->where('form', $form)
                    ->where(fn ($s) => $strength === null ? $s->whereNull('strength') : $s->where('strength', $strength))
                    ->where(fn ($s) => blank($maker) ? $s->whereNull('manufacturer') : $s->where('manufacturer', $maker)))
                ->ignore($medicine?->getKey())],
            'generic_name' => ['nullable', 'string', 'max:200'],
            'strength' => ['nullable', 'string', 'max:60'],
            'form' => [$required, Rule::enum(MedicineForm::class)],
            'manufacturer' => ['nullable', 'string', 'max:150'],
            'barcode' => ['nullable', 'string', 'max:64', Rule::unique('medicines', 'barcode')->ignore($medicine?->getKey())],
            'sale_price' => [$required, 'numeric', 'min:0', 'max:1000000', 'decimal:0,2'],
            'reorder_level' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'is_otc' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.unique' => 'This medicine from this manufacturer is already in the catalogue in the same strength and form.',
            'barcode.unique' => 'Another medicine already uses this barcode.',
            'sale_price.decimal' => 'Use at most 2 decimal places for the price.',
        ];
    }
}
