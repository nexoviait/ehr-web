<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Appointments\ChangeAppointmentStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateAppointmentStatusRequest;
use App\Http\Resources\AppointmentResource;
use App\Models\Appointment;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Support\Facades\Gate;

#[Group('Appointments', weight: 4)]
class AppointmentStatusController extends Controller
{
    /** Confirm, complete or cancel an appointment (patients may only cancel). */
    public function __invoke(UpdateAppointmentStatusRequest $request, Appointment $appointment, ChangeAppointmentStatus $change): AppointmentResource
    {
        Gate::authorize('updateStatus', [$appointment, $request->status()]);

        return new AppointmentResource($change->handle($appointment, $request->status(), $request->user()));
    }
}
