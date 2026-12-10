<?php

namespace App\Actions\Prescriptions;

use App\Enums\RenewalStatus;
use App\Models\Prescription;
use App\Models\PrescriptionRenewal;
use App\Models\User;
use App\Support\Notify;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class DecideRenewal
{
    /**
     * Approving issues a fresh prescription (new pharmacy code, new validity window) with the
     * original's medicines, or the edited list the doctor sent. It is issued in the name of whoever
     * approved it (the doctor, or an administrator standing in).
     *
     * @param  array{items?: list<array<string, ?string>>, advice?: ?string, note?: ?string}  $changes
     */
    public function approve(PrescriptionRenewal $renewal, array $changes, ?User $by = null): PrescriptionRenewal
    {
        return $this->decide($renewal, function (PrescriptionRenewal $locked) use ($changes, $by): void {
            $original = $locked->prescription;

            $new = Prescription::issue(
                patientId: $original->patient_id,
                doctorId: $by?->getKey() ?? $locked->doctor_id,
                items: $changes['items'] ?? $original->items->map->only(['medication', 'dosage', 'duration', 'instructions'])->all(),
                diagnosis: $original->diagnosis,
                advice: array_key_exists('advice', $changes) ? $changes['advice'] : $original->advice,
            );

            $locked->update([
                'status' => RenewalStatus::Approved,
                'doctor_note' => $changes['note'] ?? null,
                'new_prescription_id' => $new->getKey(),
                'decided_at' => now(),
            ]);
        });
    }

    public function decline(PrescriptionRenewal $renewal, string $reason): PrescriptionRenewal
    {
        return $this->decide($renewal, fn (PrescriptionRenewal $locked) => $locked->update([
            'status' => RenewalStatus::Declined,
            'doctor_note' => $reason,
            'decided_at' => now(),
        ]));
    }

    /** A request is decided exactly once, even if the doctor clicks twice or two tabs race. */
    private function decide(PrescriptionRenewal $renewal, callable $apply): PrescriptionRenewal
    {
        $decided = DB::transaction(function () use ($renewal, $apply): PrescriptionRenewal {
            $locked = PrescriptionRenewal::query()->lockForUpdate()->findOrFail($renewal->getKey());

            if (! $locked->isPending()) {
                throw new ConflictHttpException("This request was already {$locked->status->value}.");
            }

            $apply($locked);

            return $locked->load(PrescriptionRenewal::RESPONSE_RELATIONS);
        });
        Notify::renewalDecided($decided);

        return $decided;
    }
}
