<?php

namespace App\Support;

use App\Enums\AppointmentStatus;
use App\Http\Resources\AppointmentResource;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\PrescriptionRenewal;
use App\Models\TestReport;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * Everything a doctor's dashboard needs in one read: today's clinic, what is waiting for a
 * decision, what was left open, and fresh lab results for the doctor's patients. Days are
 * clinic days (app.clinic_timezone); stored instants are UTC.
 */
final class DoctorOverview
{
    /** Lab results from this many days back count as recent. */
    public const LAB_DAYS = 14;

    public function for(User $doctor): array
    {
        $tz = config('app.clinic_timezone');
        $today = CarbonImmutable::now($tz)->startOfDay();
        $mine = fn (): Builder => Appointment::query()->where('doctor_id', $doctor->getKey());

        $todays = $mine()
            ->whereBetween('scheduled_at', [$today->utc(), $today->endOfDay()->utc()])
            ->with(['patient:id,name', 'doctor:id,name'])
            ->oldest('scheduled_at')
            ->limit(100)
            ->get();
        $live = $todays->reject(fn (Appointment $a) => $a->status === AppointmentStatus::Cancelled);
        $next = $live->first(fn (Appointment $a) => $a->status === AppointmentStatus::Confirmed && $a->scheduled_at->isFuture())
            ?? $live->first(fn (Appointment $a) => $a->status === AppointmentStatus::Confirmed);

        return [
            'date' => $today->toDateString(),
            'today' => [
                'total' => $live->count(),
                'completed' => $live->where('status', AppointmentStatus::Completed)->count(),
                'remaining' => $live->whereIn('status', AppointmentStatus::active())->count(),
                'next' => $next ? new AppointmentResource($next) : null,
                'appointments' => AppointmentResource::collection($todays),
            ],
            'pending_requests' => $mine()->where('status', AppointmentStatus::Requested)->where('scheduled_at', '>=', now())->count(),
            'stale_requests' => $mine()->where('status', AppointmentStatus::Requested)->where('scheduled_at', '<', now())->count(),
            'overdue' => $mine()->where('status', AppointmentStatus::Confirmed)->where('scheduled_at', '<', $today->utc())->count(),
            'renewals_pending' => PrescriptionRenewal::query()->pending()->where('doctor_id', $doctor->getKey())->count(),
            'patients' => CareAssignment::query()->where('doctor_id', $doctor->getKey())->count(),
            'prescriptions' => [
                'today' => Prescription::query()->where('doctor_id', $doctor->getKey())->where('created_at', '>=', $today->utc())->count(),
                'last_7_days' => Prescription::query()->where('doctor_id', $doctor->getKey())->where('created_at', '>=', $today->subDays(6)->utc())->count(),
            ],
            'week' => $this->week($mine(), $today),
            'lab_results' => $this->labResults($doctor, $today),
        ];
    }

    /** Booked load for today and the next six days, by status. */
    private function week(Builder $mine, CarbonImmutable $today): array
    {
        $tz = $today->getTimezone();
        $byDay = $mine
            ->whereBetween('scheduled_at', [$today->utc(), $today->addDays(6)->endOfDay()->utc()])
            ->where('status', '!=', AppointmentStatus::Cancelled)
            ->get(['scheduled_at', 'status'])
            ->groupBy(fn (Appointment $a) => $a->scheduled_at->setTimezone($tz)->toDateString());

        return collect(range(0, 6))->map(function (int $offset) use ($today, $byDay): array {
            $date = $today->addDays($offset)->toDateString();
            $day = $byDay->get($date, collect());

            return [
                'date' => $date,
                'confirmed' => $day->where('status', AppointmentStatus::Confirmed)->count(),
                'requested' => $day->where('status', AppointmentStatus::Requested)->count(),
                'completed' => $day->where('status', AppointmentStatus::Completed)->count(),
            ];
        })->all();
    }

    /** Recent reports for patients in the doctor's care or that the doctor referred, newest first. */
    private function labResults(User $doctor, CarbonImmutable $today): array
    {
        $patientIds = CareAssignment::query()->where('doctor_id', $doctor->getKey())->select('patient_id');

        return TestReport::query()
            ->where(fn (Builder $q) => $q->whereIn('patient_id', $patientIds)->orWhere('referred_by', $doctor->getKey()))
            ->where('reported_on', '>=', $today->subDays(self::LAB_DAYS)->toDateString())
            ->with('patient:id,name')
            ->withCount([
                'results',
                'results as abnormal_count' => fn (Builder $q) => $q->whereIn('flag', [ReferenceRange::LOW, ReferenceRange::HIGH]),
            ])
            ->orderByDesc('reported_on')->orderByDesc('created_at')
            ->limit(6)
            ->get()
            ->map(fn (TestReport $r) => [
                'id' => $r->id,
                'report_no' => $r->report_no,
                'test_name' => $r->test_name,
                'reported_on' => $r->reported_on?->toDateString(),
                'patient' => ['id' => $r->patient?->id, 'name' => $r->patient?->name],
                'results' => $r->results_count,
                'abnormal' => $r->abnormal_count,
            ])
            ->all();
    }
}
