<?php

namespace App\Actions\Appointments;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\User;
use App\Support\Notify;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class ChangeAppointmentStatus
{
    public function handle(Appointment $appointment, AppointmentStatus $to, ?User $actor = null): Appointment
    {
        $changed = DB::transaction(function () use ($appointment, $to): Appointment {
            $appointment = Appointment::query()->lockForUpdate()->findOrFail($appointment->getKey());

            if ($appointment->status->isClosed()) {
                throw new ConflictHttpException('This appointment is closed.');
            }

            $this->guardTiming($appointment, $to);

            $appointment->update(['status' => $to]);

            if ($to->createsCareAssignment()) {
                CareAssignment::firstOrCreate([
                    'patient_id' => $appointment->patient_id,
                    'doctor_id' => $appointment->doctor_id,
                ]);
            }

            return $appointment->load('patient', 'doctor');
        });
        Notify::appointmentChanged($changed, $actor);

        return $changed;
    }

    /**
     * A request whose time has gone by can only be declined, and a visit can't be closed as seen
     * before its day (clinic time). Seeing someone earlier the same day is fine.
     */
    private function guardTiming(Appointment $appointment, AppointmentStatus $to): void
    {
        if ($to === AppointmentStatus::Confirmed && $appointment->scheduled_at->isPast()) {
            throw new ConflictHttpException('This appointment time has passed. Decline it and ask the patient to book again.');
        }

        $tz = config('app.clinic_timezone');
        if ($to === AppointmentStatus::Completed
            && $appointment->scheduled_at->setTimezone($tz)->startOfDay()->isAfter(now($tz)->startOfDay())) {
            throw new ConflictHttpException('This visit is on a later day. It can be completed on the day.');
        }
    }
}
