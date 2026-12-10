<?php

namespace App\Http\Requests;

use App\Models\Prescription;
use App\Support\Audit;
use Illuminate\Foundation\Http\FormRequest;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** A pharmacy code presented by the patient (typed, or entered by a QR scanner). */
class PrescriptionCodeRequest extends FormRequest
{
    public function rules(): array
    {
        return ['code' => ['required', 'string', 'max:20']];
    }

    public function prescription(): Prescription
    {
        $prescription = Prescription::findByCode($this->validated('code'));

        if (! $prescription) {
            // Failed attempts are logged (without the guessed code) so guessing leaves a trace.
            Audit::event('LOOKUP_FAILED', 'prescriptions');
            throw new NotFoundHttpException('No prescription matches this code.');
        }

        return $prescription;
    }
}
