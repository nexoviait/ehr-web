<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Appointments\BookAppointment;
use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreAppointmentRequest;
use App\Http\Resources\AppointmentResource;
use App\Models\Appointment;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

#[Group('Appointments', weight: 4)]
class AppointmentController extends Controller
{
    /** List the caller's appointments (patients: their bookings; doctors: their clinic). */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', Appointment::class);

        // ?status=requested,confirmed
        $request->merge(['status' => $request->filled('status') ? explode(',', (string) $request->query('status')) : null]);

        $filters = $request->validate([
            'status' => ['nullable', 'array'],
            'status.*' => [Rule::enum(AppointmentStatus::class)],
            // Narrow to one side of the visit, e.g. a doctor who is also an administrator.
            'as' => ['sometimes', Rule::in(['doctor', 'patient'])],
            // One patient's visits (narrows what the caller may see; never widens it).
            'patient_id' => ['sometimes', 'uuid'],
            // upcoming: not yet started, soonest first. past: already happened, most recent first.
            'when' => ['sometimes', Rule::in(['upcoming', 'past'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $when = $filters['when'] ?? null;

        $appointments = Appointment::query()
            ->visibleTo($request->user())
            ->when($filters['as'] ?? null, fn ($q, string $side) => $q->where("{$side}_id", $request->user()->getKey()))
            ->when($filters['patient_id'] ?? null, fn ($q, string $patientId) => $q->where('patient_id', $patientId))
            ->when($filters['status'] ?? null, fn ($q, array $statuses) => $q->whereIn('status', $statuses))
            ->when($when === 'upcoming', fn ($q) => $q->where('scheduled_at', '>=', now())->oldest('scheduled_at'))
            ->when($when === 'past', fn ($q) => $q->where('scheduled_at', '<', now()))
            ->with(['patient:id,name', 'doctor:id,name'])
            ->latest('scheduled_at')
            ->paginate($filters['per_page'] ?? 25)
            ->withQueryString();

        return AppointmentResource::collection($appointments);
    }

    /** Book an appointment in one of the doctor's free slots (patients only). */
    public function store(StoreAppointmentRequest $request, BookAppointment $book): JsonResponse
    {
        $appointment = $book->handle($request->patient(), $request->validated());

        return (new AppointmentResource($appointment))->response()->setStatusCode(201);
    }

    /** One appointment the caller takes part in. */
    public function show(Appointment $appointment): AppointmentResource
    {
        Gate::authorize('view', $appointment);

        return new AppointmentResource($appointment->load('patient', 'doctor'));
    }
}
