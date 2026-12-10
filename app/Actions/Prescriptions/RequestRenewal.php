<?php

namespace App\Actions\Prescriptions;

use App\Enums\RenewalStatus;
use App\Models\Prescription;
use App\Models\PrescriptionRenewal;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class RequestRenewal
{
    /**
     * Files a renewal request with the doctor who issued the prescription. The row lock on the
     * prescription serializes double-clicks, so at most one request is ever pending.
     */
    public function handle(Prescription $prescription, ?string $note): PrescriptionRenewal
    {
        return DB::transaction(function () use ($prescription, $note): PrescriptionRenewal {
            $locked = Prescription::query()->lockForUpdate()->findOrFail($prescription->getKey());

            if (! $locked->isRenewable()) {
                throw ValidationException::withMessages([
                    'prescription' => 'This prescription is still valid. Collect it at the pharmacy with its code.',
                ]);
            }

            $latest = $locked->renewals()->latest('id')->first();

            if ($latest?->status === RenewalStatus::Pending) {
                throw new ConflictHttpException('A renewal request for this prescription is already waiting for the doctor.');
            }

            if ($latest?->status === RenewalStatus::Approved) {
                throw new ConflictHttpException('This prescription was already renewed. Use the new prescription instead.');
            }

            return PrescriptionRenewal::create([
                'prescription_id' => $locked->getKey(),
                'patient_id' => $locked->patient_id,
                'doctor_id' => $locked->doctor_id,
                'patient_note' => $note,
            ]);
        });
    }
}
