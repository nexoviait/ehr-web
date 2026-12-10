<?php

namespace App\Actions\Appointments;

use App\Enums\AppointmentStatus;
use App\Enums\Role;
use App\Models\Appointment;
use App\Models\User;
use App\Services\DoctorScheduleService;
use App\Support\Notify;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BookAppointment
{
    /**
     * Transaction attempts: a concurrent booking can deadlock on InnoDB gap locks;
     * the retry then sees the committed row and reports the slot as taken.
     */
    private const ATTEMPTS = 3;

    public function __construct(private readonly DoctorScheduleService $schedules) {}

    /** @param array{doctor_id: string, scheduled_at: string, reason: string} $data */
    public function handle(User $patient, array $data): Appointment
    {
        $doctor = User::find($data['doctor_id']);

        if (! $doctor?->hasRole(Role::Doctor)) {
            throw ValidationException::withMessages(['doctor_id' => 'Select a verified doctor.']);
        }

        $scheduledAt = CarbonImmutable::parse($data['scheduled_at'])->utc();

        // Only the doctor's own consultation slots can be booked (working day, hours, grid, not on leave).
        $this->schedules->assertBookable($doctor, $scheduledAt);

        try {
            $appointment = DB::transaction(function () use ($patient, $doctor, $scheduledAt, $data): Appointment {
                $taken = Appointment::query()
                    ->where('doctor_id', $doctor->getKey())
                    ->where('scheduled_at', $scheduledAt)
                    ->active()
                    ->lockForUpdate()
                    ->exists();

                if ($taken) {
                    throw $this->slotTaken();
                }

                // The unique (doctor_id, active_slot) index is the final guarantee against races.
                return Appointment::create([
                    'patient_id' => $patient->getKey(),
                    'doctor_id' => $doctor->getKey(),
                    'scheduled_at' => $scheduledAt,
                    'reason' => $data['reason'],
                    'status' => AppointmentStatus::Requested,
                ])->load('patient', 'doctor');
            }, self::ATTEMPTS);
        } catch (UniqueConstraintViolationException) {
            throw $this->slotTaken();
        }
        Notify::appointmentRequested($appointment);

        return $appointment;
    }

    private function slotTaken(): ValidationException
    {
        return ValidationException::withMessages(['scheduled_at' => 'This time slot is already booked.']);
    }
}
