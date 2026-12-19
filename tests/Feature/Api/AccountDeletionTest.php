<?php

namespace Tests\Feature\Api;

use App\Enums\AppointmentStatus;
use App\Models\AccessLog;
use App\Models\Appointment;
use App\Models\MedicalRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** A patient deletes their own account; clinical records stay, anonymised. Plus the 512 px app logo. */
class AccountDeletionTest extends TestCase
{
    use RefreshDatabase;

    private function tokenFor(User $user): string
    {
        return $user->createToken('android')->plainTextToken;
    }

    public function test_patient_deletes_their_account_with_a_token(): void
    {
        $patient = User::factory()->patient()->create(['email' => 'rahim@example.test']);
        $other = $patient->createToken('ios')->plainTextToken;
        $token = $this->tokenFor($patient);
        $upcoming = Appointment::factory()->create(['patient_id' => $patient->id]);
        $past = Appointment::factory()->status(AppointmentStatus::Completed)->create(['patient_id' => $patient->id]);
        $record = MedicalRecord::factory()->create(['patient_id' => $patient->id]);

        $this->withToken($token)->deleteJson('/api/v1/account', ['password' => 'password'])
            ->assertOk()
            ->assertJsonPath('message', 'Your account has been deleted.');

        $patient->refresh();
        $this->assertSame('Deleted user', $patient->name);
        $this->assertStringEndsWith('@deleted.invalid', $patient->email);
        $this->assertNotNull($patient->deleted_at);
        $this->assertNotNull($patient->disabled_at);
        $this->assertNull($patient->profile()->first());
        $this->assertSame(0, $patient->tokens()->count());

        // Upcoming visit cancelled, history and clinical records kept.
        $this->assertSame(AppointmentStatus::Cancelled, $upcoming->fresh()->status);
        $this->assertSame(AppointmentStatus::Completed, $past->fresh()->status);
        $this->assertNotNull($record->fresh());
        $this->assertTrue(AccessLog::where('action', 'ACCOUNT_DELETED')->where('entity_id', $patient->id)->exists());

        // Every device is signed out, the old login fails and the email is free again.
        $this->app['auth']->forgetGuards();
        $this->withToken($other)->getJson('/api/v1/me')->assertUnauthorized();
        $this->postJson('/api/v1/auth/token', ['email' => 'rahim@example.test', 'password' => 'password', 'device_name' => 'android'])
            ->assertUnprocessable();
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Rahim', 'email' => 'rahim@example.test', 'password' => 'secret-pass-123', 'password_confirmation' => 'secret-pass-123', 'device_name' => 'android',
        ])->assertCreated();
    }

    public function test_the_password_must_be_correct(): void
    {
        $patient = User::factory()->patient()->create();

        $this->withToken($this->tokenFor($patient))->deleteJson('/api/v1/account', ['password' => 'wrong'])
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->withToken($this->tokenFor($patient))->deleteJson('/api/v1/account')
            ->assertUnprocessable()->assertJsonValidationErrors('password');

        $this->assertNull($patient->fresh()->deleted_at);
    }

    public function test_staff_accounts_are_closed_by_an_administrator(): void
    {
        $doctor = User::factory()->doctor()->create();

        $this->withToken($this->tokenFor($doctor))->deleteJson('/api/v1/account', ['password' => 'password'])->assertForbidden();
        $this->assertNull($doctor->fresh()->deleted_at);
    }

    public function test_guests_cannot_delete(): void
    {
        $this->deleteJson('/api/v1/account', ['password' => 'password'])->assertUnauthorized();
    }

    public function test_a_deleted_account_cannot_be_reactivated(): void
    {
        $admin = User::factory()->admin()->create();
        $patient = User::factory()->patient()->create();
        $this->withToken($this->tokenFor($patient))->deleteJson('/api/v1/account', ['password' => 'password'])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->actingAs($admin)->postJson("/api/v1/admin/users/{$patient->id}/activate")->assertConflict();
    }

    public function test_app_logo_is_a_512_square_png_made_from_the_uploaded_logo(): void
    {
        Storage::fake('local');
        $this->getJson('/api/v1/site/app-logo')->assertNotFound();

        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)->postJson('/api/v1/admin/settings/logo', ['file' => UploadedFile::fake()->image('logo.png', 400, 120)])->assertOk();

        $response = $this->get('/api/v1/site/app-logo')->assertOk()->assertHeader('Content-Type', 'image/png');
        [$width, $height] = getimagesizefromstring($response->getContent());
        $this->assertSame([512, 512], [$width, $height]);
    }
}
