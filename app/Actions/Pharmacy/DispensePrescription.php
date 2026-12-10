<?php

namespace App\Actions\Pharmacy;

use App\Enums\PaymentMethod;
use App\Enums\PrescriptionStatus;
use App\Models\Prescription;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class DispensePrescription
{
    /**
     * Marks a valid, issued prescription as dispensed. The row lock makes concurrent
     * dispense attempts serialize, so exactly one of them succeeds.
     */
    public function __construct(private readonly CreateSale $createSale) {}

    /**
     * Marks a valid, issued prescription as dispensed and, when lines are given, bills them and
     * takes them out of stock in the same transaction (the bill is on the `sale` relation).
     *
     * @param  list<array{medicine_id: string, quantity: int, prescription_item_id?: ?string}>  $items
     */
    public function handle(User $pharmacist, Prescription $prescription, array $items = [], ?PaymentMethod $payment = null, string|int|float|null $discount = 0): Prescription
    {
        return DB::transaction(function () use ($pharmacist, $prescription, $items, $payment, $discount): Prescription {
            $locked = Prescription::query()->lockForUpdate()->findOrFail($prescription->getKey());

            if ($locked->status !== PrescriptionStatus::Issued) {
                throw new ConflictHttpException('Prescription is already dispensed.');
            }

            if ($locked->isExpired()) {
                $day = $locked->expires_at->setTimezone(config('app.clinic_timezone'))->format('j M Y');
                throw new ConflictHttpException("Prescription expired on {$day}.");
            }

            $sale = $items
                ? $this->createSale->handle($pharmacist, $items, $payment ?? PaymentMethod::Cash, $discount, $locked)
                : null;

            $locked->update([
                'status' => PrescriptionStatus::Dispensed,
                'dispensed_by' => $pharmacist->getKey(),
                'dispensed_at' => now(),
            ]);

            return $locked->load(['patient:id,name', 'doctor:id,name', 'dispenser:id,name'])->setRelation('sale', $sale);
        });
    }
}
