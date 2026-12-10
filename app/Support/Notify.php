<?php

namespace App\Support;

use App\Enums\Role;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\PrescriptionRenewal;
use App\Models\StaffRequest;
use App\Models\TestReport;
use App\Models\User;
use App\Models\Vaccination;
use App\Notifications\Alert;
use Illuminate\Support\Facades\Notification;

/**
 * Every in-app notification the system sends, in one place: who hears about what, in what words,
 * and where it takes them. Messages never include medical detail beyond what the recipient may see.
 */
final class Notify
{
    // ---------------------------------------------------------------- appointments

    public static function appointmentRequested(Appointment $a): void
    {
        self::send($a->doctor, new Alert('appointment.requested', "New booking request from {$a->patient->name}",
            self::when($a).' · '.$a->reason, '/doctor', 'info'));
    }

    /** $actor is whoever changed it: a patient cancelling tells the doctor; the doctor's answer tells the patient. */
    public static function appointmentChanged(Appointment $a, ?User $actor): void
    {
        $byPatient = $actor !== null && $actor->getKey() === $a->patient_id;

        match ($a->status->value) {
            'confirmed' => self::send($a->patient, new Alert('appointment.confirmed', "Appointment confirmed with {$a->doctor->name}",
                self::when($a).'. Please arrive 10 minutes early.', '/patient/appointments', 'good')),
            'cancelled' => $byPatient
                ? self::send($a->doctor, new Alert('appointment.cancelled', "{$a->patient->name} cancelled their appointment",
                    self::when($a).' is free again.', '/doctor', 'warn'))
                : self::send($a->patient, new Alert('appointment.cancelled', "Appointment with {$a->doctor->name} was cancelled",
                    self::when($a).'. You can book another time.', '/patient/appointments', 'warn')),
            default => null,
        };
    }

    // ---------------------------------------------------------------- prescriptions and renewals

    public static function prescriptionIssued(Prescription $rx): void
    {
        $count = $rx->items()->count();
        self::send($rx->patient, new Alert('prescription.issued', "New prescription from {$rx->doctor->name}",
            "{$count} ".($count === 1 ? 'medicine' : 'medicines')." · pharmacy code {$rx->code}", '/patient/records', 'good'));
    }

    public static function renewalRequested(PrescriptionRenewal $r): void
    {
        self::send($r->doctor, new Alert('renewal.requested', "{$r->patient->name} asked to renew a prescription",
            $r->patient_note ?: 'Review it on your dashboard.', '/doctor', 'info'));
    }

    public static function renewalDecided(PrescriptionRenewal $r): void
    {
        $approved = $r->status->value === 'approved';
        self::send($r->patient, new Alert(
            $approved ? 'renewal.approved' : 'renewal.declined',
            $approved ? "{$r->doctor->name} renewed your prescription" : "{$r->doctor->name} declined your renewal request",
            $approved ? 'A new prescription with a new pharmacy code is in your records.' : ($r->doctor_note ?: null),
            '/patient/records',
            $approved ? 'good' : 'warn',
        ));
    }

    // ---------------------------------------------------------------- lab

    /** The patient, the referring doctor and every doctor caring for the patient (not the uploader). */
    public static function reportReady(TestReport $report, User $uploader): void
    {
        $patient = $report->patient;
        $abnormal = $report->results()->whereIn('flag', [ReferenceRange::LOW, ReferenceRange::HIGH])->count();

        if (! $uploader->is($patient)) {
            self::send($patient, new Alert('report.ready', "Your {$report->test_name} report is ready",
                'Open it in your records or download the PDF.', '/patient/records', 'info'));
        }

        $doctorIds = CareAssignment::query()->where('patient_id', $patient->getKey())->pluck('doctor_id')
            ->push($report->referred_by)->filter()->unique()->reject(fn ($id) => $id === $uploader->getKey());
        $doctors = User::query()->whereKey($doctorIds)->withRole(Role::Doctor)->get();

        self::send($doctors, new Alert('report.new', "New {$report->test_name} result for {$patient->name}",
            $abnormal ? "{$abnormal} abnormal ".($abnormal === 1 ? 'value' : 'values').'. Review the report.' : 'All values within range.',
            "/doctor/patients?id={$patient->getKey()}", $abnormal ? 'bad' : 'info'));
    }

    // ---------------------------------------------------------------- staff access

    public static function staffRequested(StaffRequest $request): void
    {
        $admins = User::query()->withRole(Role::Admin)->whereNull('disabled_at')->get();
        self::send($admins, new Alert('staff.requested', "{$request->user->name} applied for {$request->role->label()} access",
            'Check their credentials under Staff access.', '/admin/staff', 'warn'));
    }

    public static function staffReviewed(StaffRequest $request): void
    {
        $approved = $request->status->value === 'approved';
        self::send($request->user, new Alert(
            $approved ? 'staff.approved' : 'staff.rejected',
            $approved ? "Your {$request->role->label()} access was approved" : "Your {$request->role->label()} access request was not approved",
            $approved ? 'Open your new portal from the portal menu.' : 'Contact the administration if you think this is a mistake.',
            $approved ? '/'.$request->role->value : $request->user->homePath(),
            $approved ? 'good' : 'warn',
        ));
    }

    // ---------------------------------------------------------------- vaccines

    public static function vaccineDue(Vaccination $v): void
    {
        $due = $v->next_due_on;
        self::send($v->patient, new Alert('vaccine.due', "{$v->vaccine} next dose is due".($v->dose ? " (after {$v->dose})" : ''),
            'Due on '.$due->format('j M Y').'. Get it at an EPI centre or clinic, then add it to your records.', '/patient/records', 'warn',
            ['vaccination_id' => $v->getKey()]));
    }

    // ---------------------------------------------------------------- helpers

    /** @param  User|iterable<User>|null  $to */
    private static function send(User|iterable|null $to, Alert $alert): void
    {
        if ($to === null) {
            return;
        }
        Notification::send($to instanceof User ? [$to] : $to, $alert);
    }

    private static function when(Appointment $a): string
    {
        return $a->scheduled_at->setTimezone(config('app.clinic_timezone'))->format('D j M, g:i A');
    }
}
