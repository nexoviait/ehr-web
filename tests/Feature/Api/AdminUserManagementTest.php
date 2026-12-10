<?php

namespace Tests\Feature\Api;

use App\Enums\Role;
use App\Models\AccessLog;
use App\Models\Department;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Administrators create accounts for staff and patients, change roles, and switch accounts off. */
class AdminUserManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
    }

    public function test_admin_creates_a_doctor_who_is_emailed_a_link_to_set_a_password(): void
    {
        Notification::fake();
        $department = Department::query()->firstOrFail(); // seeded by the departments migration

        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/users', [
            'name' => 'Dr. Farhana Islam',
            'email' => ' Farhana@Example.TEST ',
            'phone' => '+8801711000000',
            'roles' => ['doctor'],
            'doctor' => ['department_id' => $department->id, 'specialization' => 'Cardiology', 'bmdc_number' => 'A-48213'],
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'farhana@example.test')
            ->assertJsonPath('data.roles', ['doctor'])
            ->assertJsonPath('data.home', '/doctor')
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.profile.phone', '+8801711000000')
            ->assertJsonPath('data.doctor_profile.specialization', 'Cardiology')
            ->json('data.id');

        $user = User::findOrFail($id);
        Notification::assertSentTo($user, ResetPassword::class);
        $this->assertTrue(AccessLog::where(['actor_id' => $this->admin->id, 'action' => 'INSERT', 'entity' => 'users', 'entity_id' => $id])->exists());
    }

    public function test_admin_can_set_the_first_password_instead_of_emailing_a_link(): void
    {
        Notification::fake();

        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/users', [
            'name' => 'Sadia Rahman', 'email' => 'sadia@example.test', 'roles' => ['pharmacy', 'lab'], 'password' => 'Counter#2026',
        ])->assertCreated()->assertJsonPath('data.roles', ['pharmacy', 'lab'])->json('data.id');

        $this->assertTrue(Hash::check('Counter#2026', User::findOrFail($id)->password));
        Notification::assertNothingSent();
        $this->postJson('/api/v1/auth/token', ['email' => 'sadia@example.test', 'password' => 'Counter#2026', 'device_name' => 'pc'])->assertCreated();
    }

    public function test_new_accounts_are_validated(): void
    {
        User::factory()->create(['email' => 'taken@example.test']);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/users', [
            'name' => '', 'email' => 'taken@example.test', 'roles' => [], 'password' => 'short',
        ])->assertUnprocessable()->assertJsonValidationErrors(['name', 'email', 'roles', 'password']);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/users', [
            'name' => 'X', 'email' => 'x@example.test', 'roles' => ['superuser'],
        ])->assertUnprocessable()->assertJsonValidationErrors(['roles.0']);
    }

    public function test_only_administrators_manage_accounts(): void
    {
        $doctor = User::factory()->doctor()->create();
        $patient = User::factory()->patient()->create();

        $this->actingAs($doctor)->postJson('/api/v1/admin/users', ['name' => 'X', 'email' => 'x@example.test', 'roles' => ['admin']])->assertForbidden();
        $this->actingAs($doctor)->putJson("/api/v1/admin/users/{$patient->id}/roles", ['roles' => ['admin']])->assertForbidden();
        $this->actingAs($doctor)->postJson("/api/v1/admin/users/{$patient->id}/deactivate")->assertForbidden();
    }

    public function test_admin_edits_details_and_roles(): void
    {
        $user = User::factory()->patient()->create(['name' => 'Old Name']);

        $this->actingAs($this->admin)->patchJson("/api/v1/admin/users/{$user->id}", ['name' => 'New Name', 'email' => 'new@example.test', 'phone' => '+8801800000000'])
            ->assertOk()->assertJsonPath('data.name', 'New Name')->assertJsonPath('data.profile.phone', '+8801800000000');

        $this->actingAs($this->admin)->putJson("/api/v1/admin/users/{$user->id}/roles", ['roles' => ['doctor', 'patient']])
            ->assertOk()->assertJsonPath('data.roles', ['doctor', 'patient'])->assertJsonPath('data.home', '/doctor');

        $this->actingAs($this->admin)->putJson("/api/v1/admin/users/{$user->id}/roles", ['roles' => ['patient']])
            ->assertOk()->assertJsonPath('data.roles', ['patient']);
        $this->assertFalse($user->fresh()->hasRole(Role::Doctor));
    }

    public function test_an_admin_cannot_lock_themself_out_or_remove_the_last_admin(): void
    {
        $this->actingAs($this->admin)->putJson("/api/v1/admin/users/{$this->admin->id}/roles", ['roles' => ['doctor']])
            ->assertStatus(409)->assertJsonPath('message', 'You cannot remove your own administrator role.');

        $this->actingAs($this->admin)->postJson("/api/v1/admin/users/{$this->admin->id}/deactivate")
            ->assertStatus(409)->assertJsonPath('message', 'You cannot deactivate your own account.');

        // With a second admin, the first may be demoted by the second.
        $second = User::factory()->admin()->create();
        $this->actingAs($second)->putJson("/api/v1/admin/users/{$this->admin->id}/roles", ['roles' => ['patient']])->assertOk();
    }

    public function test_deactivated_accounts_cannot_sign_in_and_lose_their_tokens(): void
    {
        $user = User::factory()->pharmacist()->create(['email' => 'ph@example.test']);
        $token = $user->createToken('phone')->plainTextToken;

        $this->actingAs($this->admin)->postJson("/api/v1/admin/users/{$user->id}/deactivate")
            ->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertSame(0, $user->tokens()->count());

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
        $this->postJson('/api/v1/auth/token', ['email' => 'ph@example.test', 'password' => 'password', 'device_name' => 'pc'])
            ->assertUnprocessable()->assertJsonPath('errors.email.0', 'This account has been deactivated. Contact the administrator.');

        $this->actingAs($this->admin)->postJson("/api/v1/admin/users/{$user->id}/activate")->assertOk()->assertJsonPath('data.is_active', true);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/token', ['email' => 'ph@example.test', 'password' => 'password', 'device_name' => 'pc'])->assertCreated();
    }

    public function test_a_signed_in_user_who_is_deactivated_is_signed_out_on_the_next_request(): void
    {
        $user = User::factory()->doctor()->create();
        $user->forceFill(['disabled_at' => now()])->save();

        $this->actingAs($user)->getJson('/api/v1/me')->assertUnauthorized()
            ->assertJsonPath('message', 'This account has been deactivated. Contact the administrator.');
    }

    public function test_admin_sends_a_password_reset_link(): void
    {
        Notification::fake();
        $user = User::factory()->patient()->create();

        $this->actingAs($this->admin)->postJson("/api/v1/admin/users/{$user->id}/password-reset")
            ->assertOk()->assertJsonPath('message', "A password reset link was sent to {$user->email}.");
        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_the_list_can_be_filtered_by_status(): void
    {
        User::factory()->patient()->create()->forceFill(['disabled_at' => now()])->save();
        User::factory()->patient()->create();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/users?status=disabled')
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.is_active', false);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/users?status=active')
            ->assertOk()->assertJsonPath('meta.total', 2); // the admin and the active patient
    }

    public function test_admin_finds_patients_by_blood_group(): void
    {
        // Factories give everyone a random blood group; pin the admin's so only the patients can match.
        $this->admin->profile()->update(['blood_group' => 'O-']);
        $bPos = User::factory()->patient()->create();
        $bPos->profile()->updateOrCreate([], ['blood_group' => 'B+', 'phone' => '+8801711111111']);
        $bNeg = User::factory()->patient()->create();
        $bNeg->profile()->updateOrCreate([], ['blood_group' => 'B-']);

        // "B+" must not also match "B-" (and the "+" must survive the query string).
        $this->actingAs($this->admin)->getJson('/api/v1/admin/users?blood_group='.urlencode('B+'))
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $bPos->id);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/users?blood_group=Z')->assertUnprocessable()->assertJsonValidationErrors('blood_group');
    }
}
