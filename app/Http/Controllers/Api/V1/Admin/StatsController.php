<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\AppointmentStatus;
use App\Enums\PrescriptionStatus;
use App\Enums\Role;
use App\Enums\StaffRequestStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\MedicalRecord;
use App\Models\Prescription;
use App\Models\StaffRequest;
use App\Models\User;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;

#[Group('Administration', weight: 9)]
class StatsController extends Controller
{
    /** Platform figures for the admin dashboard: people, visits, prescriptions, 30-day trend. */
    public function __invoke(): JsonResponse
    {
        return response()->json(['data' => [
            'users' => User::count(),
            'patients' => User::withRole(Role::Patient)->count(),
            'doctors' => User::withRole(Role::Doctor)->count(),
            'pharmacists' => User::withRole(Role::Pharmacy)->count(),
            'lab_technicians' => User::withRole(Role::Lab)->count(),
            'appointments_total' => Appointment::count(),
            // North-star metric: consultations doctors completed in the last seven days.
            'appointments_completed_week' => Appointment::where('status', AppointmentStatus::Completed)
                ->whereBetween('scheduled_at', [now()->subDays(7), now()])->count(),
            'appointments_upcoming' => Appointment::active()->where('scheduled_at', '>=', now())->count(),
            'prescriptions_issued_valid' => Prescription::where('status', PrescriptionStatus::Issued)->valid()->count(),
            'prescriptions_issued_expired' => Prescription::where('status', PrescriptionStatus::Issued)->expired()->count(),
            'prescriptions_dispensed' => Prescription::where('status', PrescriptionStatus::Dispensed)->count(),
            'records' => MedicalRecord::count(),
            'pending_staff_requests' => StaffRequest::where('status', StaffRequestStatus::Pending)->count(),
            'completed_daily' => $this->completedDaily(30),
        ]]);
    }

    /**
     * Completed consultations per clinic-calendar day for the last $days days (oldest first,
     * zero-filled). Grouped in PHP so the day boundary follows the clinic time zone on any DB.
     *
     * @return list<array{date: string, count: int}>
     */
    private function completedDaily(int $days): array
    {
        $tz = config('app.clinic_timezone');
        $start = CarbonImmutable::now($tz)->startOfDay()->subDays($days - 1);

        $counts = Appointment::query()
            ->where('status', AppointmentStatus::Completed)
            ->whereBetween('scheduled_at', [$start->utc(), CarbonImmutable::now($tz)->endOfDay()->utc()])
            ->pluck('scheduled_at')
            ->countBy(fn ($at) => $at->setTimezone($tz)->toDateString());

        return collect(range(0, $days - 1))
            ->map(fn (int $i) => $start->addDays($i)->toDateString())
            ->map(fn (string $day) => ['date' => $day, 'count' => (int) ($counts[$day] ?? 0)])
            ->all();
    }
}
