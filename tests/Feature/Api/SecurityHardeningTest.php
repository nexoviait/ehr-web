<?php

namespace Tests\Feature\Api;

use App\Enums\Role;
use App\Models\AccessLog;
use App\Models\CareAssignment;
use App\Models\TestReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Sign-in, sessions, tokens, headers and the privacy of people's data. */
class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        RateLimiter::clear('auth');
    }

    public function test_responses_carry_security_headers(): void
    {
        foreach ([$this->getJson('/api/v1/health'), $this->withoutVite()->get('/login')] as $response) {
            $response->assertHeader('X-Content-Type-Options', 'nosniff')
                ->assertHeader('X-Frame-Options', 'DENY')
                ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
            $this->assertStringContainsString('camera=()', (string) $response->headers->get('Permissions-Policy'));
        }
    }

    public function test_api_tokens_expire(): void
    {
        $this->assertNotNull(config('sanctum.expiration'));
        $user = User::factory()->patient()->create();
        $token = $user->createToken('phone')->plainTextToken;

        $this->travel(config('sanctum.expiration') + 1)->minutes();
        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
    }

    public function test_one_address_cannot_try_many_accounts_quickly(): void
    {
        for ($i = 0; $i < 30; $i++) {
            $this->postJson('/api/v1/auth/token', ['email' => "guess{$i}@example.test", 'password' => 'wrong-pass-1', 'device_name' => 'x']);
        }

        $this->postJson('/api/v1/auth/token', ['email' => 'another@example.test', 'password' => 'wrong-pass-1', 'device_name' => 'x'])->assertStatus(429);
    }

    public function test_new_passwords_need_letters_and_numbers(): void
    {
        foreach (['abcdefgh', '12345678'] as $weak) {
            $this->postJson('/api/v1/auth/register', ['name' => 'A', 'email' => "{$weak}@example.test", 'password' => $weak, 'password_confirmation' => $weak])
                ->assertUnprocessable()->assertJsonValidationErrors('password');
        }
        $this->postJson('/api/v1/auth/register', ['name' => 'A', 'email' => 'ok@example.test', 'password' => 'clinic-2026', 'password_confirmation' => 'clinic-2026'])
            ->assertCreated();
    }

    public function test_a_signed_in_user_changes_their_password_and_other_devices_are_signed_out(): void
    {
        config(['session.driver' => 'database']); // as in the app (.env)
        $user = User::factory()->patient()->create(['email' => 'me@example.test']);
        $other = $user->createToken('old-phone')->plainTextToken;
        $current = $user->createToken('this-phone')->plainTextToken;
        DB::table('sessions')->insert(['id' => 'other-browser', 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);

        $this->withToken($current)->putJson('/api/v1/auth/password', ['current_password' => 'wrong', 'password' => 'fresh-pass-9', 'password_confirmation' => 'fresh-pass-9'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');

        $this->withToken($current)->putJson('/api/v1/auth/password', ['current_password' => 'password', 'password' => 'fresh-pass-9', 'password_confirmation' => 'fresh-pass-9'])
            ->assertOk();

        $this->assertTrue(Hash::check('fresh-pass-9', $user->fresh()->password));
        $this->assertSame(0, DB::table('sessions')->where('user_id', $user->id)->count());
        $this->app['auth']->forgetGuards();
        $this->withToken($other)->getJson('/api/v1/me')->assertUnauthorized();
        $this->app['auth']->forgetGuards();
        $this->withToken($current)->getJson('/api/v1/me')->assertOk();
        $this->assertTrue(AccessLog::where(['actor_id' => $user->id, 'action' => 'PASSWORD_CHANGED'])->exists());
    }

    public function test_resetting_a_password_signs_out_every_session(): void
    {
        config(['session.driver' => 'database']); // as in the app (.env)
        $user = User::factory()->patient()->create(['email' => 'reset@example.test']);
        DB::table('sessions')->insert(['id' => 'stale', 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);
        $token = Password::createToken($user);

        $this->postJson('/api/v1/auth/reset-password', ['email' => 'reset@example.test', 'token' => $token, 'password' => 'brand-new-pass-1', 'password_confirmation' => 'brand-new-pass-1'])
            ->assertOk();
        $this->assertSame(0, DB::table('sessions')->where('user_id', $user->id)->count());
    }

    public function test_sign_ins_and_failed_attempts_are_audited(): void
    {
        $user = User::factory()->patient()->create(['email' => 'audit@example.test']);

        $this->postJson('/api/v1/auth/token', ['email' => 'audit@example.test', 'password' => 'nope-nope-1', 'device_name' => 'x'])->assertUnprocessable();
        $this->postJson('/api/v1/auth/token', ['email' => 'audit@example.test', 'password' => 'password', 'device_name' => 'x'])->assertCreated();

        $this->assertTrue(AccessLog::where(['action' => 'LOGIN_FAILED', 'entity' => 'users', 'entity_id' => $user->id])->exists());
        $this->assertTrue(AccessLog::where(['action' => 'LOGIN', 'actor_id' => $user->id])->exists());
    }

    public function test_a_patients_photo_is_private_but_staff_photos_are_not(): void
    {
        Storage::fake('local');
        $patient = User::factory()->patient()->create();
        $doctor = User::factory()->doctor()->create();
        foreach ([$patient, $doctor] as $u) {
            $this->actingAs($u)->post('/api/v1/profile/avatar', ['avatar' => UploadedFile::fake()->image('a.jpg', 300, 300)])->assertOk();
        }
        $stranger = User::factory()->patient()->create();
        $otherDoctor = User::factory()->doctor()->create();

        $this->actingAs($stranger)->get("/api/v1/users/{$patient->id}/avatar")->assertForbidden();
        $this->actingAs($otherDoctor)->get("/api/v1/users/{$patient->id}/avatar")->assertForbidden();
        $this->actingAs($stranger)->get("/api/v1/users/{$doctor->id}/avatar")->assertOk();

        CareAssignment::create(['doctor_id' => $doctor->id, 'patient_id' => $patient->id]);
        $this->actingAs($doctor)->get("/api/v1/users/{$patient->id}/avatar")->assertOk();
        $this->actingAs(User::factory()->admin()->create())->get("/api/v1/users/{$patient->id}/avatar")->assertOk();
    }

    public function test_the_unused_people_directory_is_gone(): void
    {
        $this->actingAs(User::factory()->pharmacist()->create())->getJson('/api/v1/directory/people')->assertNotFound();
    }

    public function test_a_lab_technician_who_loses_the_role_loses_access_to_their_reports(): void
    {
        $lab = User::factory()->lab()->create();
        $report = TestReport::factory()->create(['uploaded_by' => $lab->id]);
        $this->actingAs($lab)->get("/api/v1/test-reports/{$report->id}/pdf")->assertOk();

        $lab->roles()->delete();
        $lab->assignRole(Role::Patient);
        $this->actingAs($lab->fresh())->get("/api/v1/test-reports/{$report->id}/pdf")->assertForbidden();
    }
}
