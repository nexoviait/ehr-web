<?php

namespace Tests\Unit\Models;

use App\Enums\Role;
use App\Models\CareAssignment;
use App\Models\Medicine;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_has_role_and_assign_role_is_idempotent(): void
    {
        $user = User::factory()->patient()->create();

        $this->assertTrue($user->hasRole(Role::Patient));
        $this->assertFalse($user->hasRole(Role::Doctor));

        $user->assignRole(Role::Doctor);
        $user->assignRole(Role::Doctor);

        $this->assertSame(['doctor', 'patient'], collect($user->fresh()->roleNames())->sort()->values()->all());
        $this->assertSame(2, $user->roles()->count());
    }

    public function test_patient_can_access_self_only(): void
    {
        $patient = User::factory()->patient()->create();
        $other = User::factory()->patient()->create();

        $this->assertTrue($patient->canAccessPatient($patient));
        $this->assertFalse($patient->canAccessPatient($other));
    }

    public function test_admin_can_access_any_patient(): void
    {
        $admin = User::factory()->admin()->create();
        $patient = User::factory()->patient()->create();

        $this->assertTrue($admin->canAccessPatient($patient->id));
    }

    public function test_doctor_can_access_only_assigned_patients(): void
    {
        $doctor = User::factory()->doctor()->create();
        $assigned = User::factory()->patient()->create();
        $stranger = User::factory()->patient()->create();

        CareAssignment::create(['patient_id' => $assigned->id, 'doctor_id' => $doctor->id]);

        $this->assertTrue($doctor->canAccessPatient($assigned));
        $this->assertFalse($doctor->canAccessPatient($stranger));
        $this->assertSame([$assigned->id], $doctor->assignedPatients()->pluck('users.id')->all());
    }

    public function test_medicine_stock_is_low_at_or_below_reorder_level(): void
    {
        $medicine = Medicine::factory()->make(['reorder_level' => 10]);

        $this->assertSame('out', $medicine->stockStatus(0));
        $this->assertSame('low', $medicine->stockStatus(10));
        $this->assertSame('ok', $medicine->stockStatus(11));
    }
}
