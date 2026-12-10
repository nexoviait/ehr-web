<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Enums\Role;
use App\Models\AccessLog;
use App\Models\Appointment;
use App\Models\CareAssignment;
use App\Models\Prescription;
use App\Models\StaffRequest;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AdminTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
    }

    public function test_patient_submits_staff_request(): void
    {
        $user = User::factory()->patient()->create();

        $this->actingAs($user)->postJson('/api/v1/staff-requests', ['role' => 'doctor', 'credentials' => 'BMDC A-12345'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.role', 'doctor');

        $this->actingAs($user)->getJson('/api/v1/staff-requests')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_staff_request_cannot_ask_for_admin(): void
    {
        $this->actingAs(User::factory()->patient()->create())
            ->postJson('/api/v1/staff-requests', ['role' => 'admin', 'credentials' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('role');
    }

    public function test_duplicate_staff_request_rejected(): void
    {
        $user = User::factory()->patient()->create();
        StaffRequest::factory()->create(['user_id' => $user->id, 'role' => Role::Pharmacy]);

        $this->actingAs($user)->postJson('/api/v1/staff-requests', ['role' => 'pharmacy', 'credentials' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('role');
    }

    public function test_admin_approves_and_role_granted(): void
    {
        $request = StaffRequest::factory()->create(['role' => Role::Doctor]);

        $this->actingAs($this->admin)->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => true])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $this->assertTrue($request->user->fresh()->hasRole(Role::Doctor));
    }

    public function test_admin_rejects_without_granting_role(): void
    {
        $request = StaffRequest::factory()->create(['role' => Role::Doctor]);

        $this->actingAs($this->admin)->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => false])
            ->assertOk()->assertJsonPath('data.status', 'rejected');

        $this->assertFalse($request->user->fresh()->hasRole(Role::Doctor));
    }

    public function test_reviewing_twice_returns_409(): void
    {
        $request = StaffRequest::factory()->create();

        $this->actingAs($this->admin)->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => true])->assertOk();
        $this->actingAs($this->admin)->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => false])
            ->assertStatus(409);
    }

    public function test_non_admin_cannot_review(): void
    {
        $request = StaffRequest::factory()->create();

        $this->actingAs(User::factory()->doctor()->create())
            ->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => true])
            ->assertForbidden();
    }

    public function test_admin_lists_all_staff_requests_filtered_by_status(): void
    {
        StaffRequest::factory()->count(2)->create();
        StaffRequest::factory()->create(['status' => 'approved']);

        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?status=pending')
            ->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonStructure(['data' => [['user' => ['id', 'name', 'email']]]]);
    }

    public function test_staff_requests_support_page_size(): void
    {
        StaffRequest::factory()->count(3)->create();

        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?per_page=2')
            ->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 3);
    }

    public function test_staff_requests_search_by_applicant_and_filter_by_role(): void
    {
        StaffRequest::factory()->create(['user_id' => User::factory()->patient()->create(['name' => 'Shirin Akhter', 'email' => 'shirin@example.test'])->id, 'role' => Role::Pharmacy]);
        StaffRequest::factory()->create(['role' => Role::Doctor]);

        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?search=shirin')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.user.name', 'Shirin Akhter');
        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?search=shirin@example')->assertJsonCount(1, 'data');
        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?role=doctor')
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.role', 'doctor');
        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?role=admin')->assertUnprocessable();
    }

    public function test_reviewed_request_shows_reviewer(): void
    {
        $request = StaffRequest::factory()->create();
        $this->actingAs($this->admin)->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => true])->assertOk();

        $this->actingAs($this->admin)->getJson('/api/v1/staff-requests?status=approved')
            ->assertJsonPath('data.0.reviewed_by.id', $this->admin->id)
            ->assertJsonPath('data.0.reviewed_by.name', $this->admin->name);
    }

    public function test_assignment_requires_patient_and_doctor_roles(): void
    {
        $patient = User::factory()->patient()->create();
        $doctor = User::factory()->doctor()->create();
        $pharmacist = User::factory()->pharmacist()->create();

        $this->actingAs($this->admin)->postJson('/api/v1/admin/care-assignments', [
            'patient_id' => $patient->id, 'doctor_id' => $pharmacist->id,
        ])->assertUnprocessable()->assertJsonValidationErrors('doctor_id');

        $this->actingAs($this->admin)->postJson('/api/v1/admin/care-assignments', [
            'patient_id' => $patient->id, 'doctor_id' => $doctor->id,
        ])->assertCreated();

        $this->actingAs($this->admin)->postJson('/api/v1/admin/care-assignments', [
            'patient_id' => $patient->id, 'doctor_id' => $doctor->id,
        ])->assertOk();

        $this->assertSame(1, CareAssignment::count());
    }

    public function test_admin_users_filter_by_role(): void
    {
        User::factory()->doctor()->count(2)->create();
        User::factory()->patient()->create();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/users?role=doctor')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.roles', ['doctor']);
    }

    public function test_non_admin_cannot_list_users(): void
    {
        $this->actingAs(User::factory()->doctor()->create())->getJson('/api/v1/admin/users')->assertForbidden();
    }

    public function test_stats_counts(): void
    {
        $doctor = User::factory()->doctor()->create();
        User::factory()->patient()->count(2)->create();
        User::factory()->pharmacist()->create();
        Appointment::factory()->create(['doctor_id' => $doctor->id]);
        Appointment::factory()->status(AppointmentStatus::Completed)->create(['doctor_id' => $doctor->id, 'scheduled_at' => now()->subDays(2)]);
        Appointment::factory()->status(AppointmentStatus::Completed)->create(['doctor_id' => $doctor->id, 'scheduled_at' => now()->subDays(20)]);
        Prescription::factory()->create(['doctor_id' => $doctor->id]);
        Prescription::factory()->dispensed()->create(['doctor_id' => $doctor->id]);
        Carbon::setTestNow(now()->subMonths(4));
        Prescription::factory()->create(['doctor_id' => $doctor->id]);
        Carbon::setTestNow();
        StaffRequest::factory()->create();

        // Factories above created extra patients/pharmacists for appointments, prescriptions and staff requests.
        $this->actingAs($this->admin)->getJson('/api/v1/admin/stats')
            ->assertOk()
            ->assertJsonPath('data.doctors', 1)
            ->assertJsonPath('data.patients', User::withRole(Role::Patient)->count())
            ->assertJsonPath('data.pharmacists', User::withRole(Role::Pharmacy)->count())
            ->assertJsonPath('data.lab_technicians', User::withRole(Role::Lab)->count())
            ->assertJsonPath('data.users', User::count())
            ->assertJsonPath('data.appointments_total', 3)
            ->assertJsonPath('data.appointments_completed_week', 1)
            ->assertJsonPath('data.appointments_upcoming', 1)
            ->assertJsonPath('data.prescriptions_issued_valid', 1)
            ->assertJsonPath('data.prescriptions_issued_expired', 1)
            ->assertJsonPath('data.prescriptions_dispensed', 1)
            ->assertJsonPath('data.records', 0)
            ->assertJsonPath('data.pending_staff_requests', 1);
    }

    public function test_audit_log_admin_only(): void
    {
        AccessLog::create(['actor_id' => $this->admin->id, 'action' => 'INSERT', 'entity' => 'medical_records']);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/audit-logs')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.actor.name', $this->admin->name);

        $this->actingAs(User::factory()->doctor()->create())->getJson('/api/v1/admin/audit-logs')->assertForbidden();
    }

    public function test_demo_seeder_runs(): void
    {
        $this->seed(DemoSeeder::class);

        $this->assertSame(11, User::count()); // 10 demo users (incl. the lab technician) + the admin from setUp
        $this->assertTrue(User::where('email', 'lab@example.test')->first()->hasRole(Role::Lab));
        $this->assertTrue(User::where('email', 'admin@example.test')->first()->hasRole(Role::Admin));
    }
}
