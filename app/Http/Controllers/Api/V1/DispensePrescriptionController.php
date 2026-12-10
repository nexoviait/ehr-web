<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Pharmacy\DispensePrescription;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Http\Requests\PrescriptionCodeRequest;
use App\Http\Resources\Pharmacy\SaleResource;
use App\Http\Resources\PrescriptionResource;
use App\Models\Prescription;
use Dedoc\Scramble\Attributes\BodyParameter;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Dispensing requires the code the patient presents; there is no id-based route. */
#[Group('Prescriptions', weight: 6)]
class DispensePrescriptionController extends Controller
{
    /**
     * Dispenses by the code the patient presents. With `items` it also bills them (prices from
     * stock), takes them off the shelf first-expiry-first-out and returns the bill as `sale`.
     */
    #[BodyParameter('code', 'The pharmacy code on the prescription, e.g. RX-7K3P9Q.', required: true, type: 'string', example: 'RX-7K3P9Q')]
    #[BodyParameter('items', 'Lines to bill: which catalogue medicine and how many. Omit to only mark the prescription dispensed.', type: 'array', example: [['prescription_item_id' => '01a2…', 'medicine_id' => '01a3…', 'quantity' => 10]])]
    #[BodyParameter('payment_method', 'Required with items: cash, bkash, nagad or card.', type: 'string', example: 'cash')]
    #[BodyParameter('discount', 'Bill discount in taka.', type: 'float', example: 0)]
    public function __invoke(PrescriptionCodeRequest $request, DispensePrescription $dispense): JsonResponse
    {
        Gate::authorize('dispense', Prescription::class);
        $prescription = $request->prescription();

        $data = $request->validate([
            'items' => ['sometimes', 'array', 'max:50'],
            'items.*.medicine_id' => ['required', 'uuid', 'exists:medicines,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            // A line can only answer this prescription's own medicines.
            'items.*.prescription_item_id' => ['nullable', 'uuid', Rule::exists('prescription_items', 'id')->where('prescription_id', $prescription->getKey())],
            'payment_method' => [Rule::requiredIf(fn () => ! empty($request->input('items'))), 'nullable', Rule::enum(PaymentMethod::class)],
            'discount' => ['sometimes', 'nullable', 'numeric', 'min:0', 'decimal:0,2'],
        ], [
            'items.*.prescription_item_id.exists' => 'This line is not on the prescription.',
            'payment_method.required' => 'Choose how the patient paid.',
        ]);

        $dispensed = $dispense->handle(
            $request->user(),
            $prescription,
            $data['items'] ?? [],
            isset($data['payment_method']) ? PaymentMethod::from($data['payment_method']) : null,
            $data['discount'] ?? 0,
        );
        $sale = $dispensed->getRelation('sale');

        return (new PrescriptionResource($dispensed))->withCode()
            ->additional(['sale' => $sale ? new SaleResource($sale) : null])
            ->response();
    }
}
