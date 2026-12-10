<?php

namespace Tests\Feature\Api;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    /** Requests from the SPA carry an Origin on a Sanctum stateful domain. */
    protected function spa(): static
    {
        return $this->withHeader('Origin', 'http://localhost');
    }

    public function test_register_creates_patient_with_profile(): void
    {
        $this->spa()->postJson('/api/v1/auth/register', [
            'name' => 'Rahim Uddin',
            'email' => 'rahim@example.test',
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
        ])
            ->assertCreated()
            ->assertJsonPath('data.roles', ['patient'])
            ->assertJsonPath('data.home', '/patient')
            ->assertJsonPath('data.name', 'Rahim Uddin');

        $user = User::where('email', 'rahim@example.test')->firstOrFail();
        $this->assertNotNull($user->profile);
        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_register_with_device_name_returns_token(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Mobile User',
            'email' => 'mobile@example.test',
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
            'device_name' => 'android',
        ])
            ->assertCreated()
            ->assertJsonStructure(['token', 'data' => ['id', 'roles']]);
    }

    public function test_register_rejects_duplicate_email(): void
    {
        User::factory()->patient()->create(['email' => 'taken@example.test']);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'X',
            'email' => 'taken@example.test',
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
        ])->assertUnprocessable()->assertJsonValidationErrors('email');
    }

    public function test_login_with_bad_password_returns_422(): void
    {
        User::factory()->patient()->create(['email' => 'p@example.test']);

        $this->spa()->postJson('/api/v1/auth/login', ['email' => 'p@example.test', 'password' => 'wrong'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
        $this->assertGuest('web');
    }

    public function test_session_login_authenticates_spa(): void
    {
        $user = User::factory()->doctor()->create(['email' => 'd@example.test']);

        $this->spa()->postJson('/api/v1/auth/login', ['email' => 'd@example.test', 'password' => 'password'])
            ->assertOk()
            ->assertJsonPath('data.home', '/doctor');
        $this->assertAuthenticatedAs($user, 'web');
    }

    /**
     * The SPA is served by this same app, so a same-origin request must get a
     * session on whatever host/port the app runs on (e.g. `php artisan serve`
     * on 127.0.0.1:8000), not only on hosts listed in SANCTUM_STATEFUL_DOMAINS.
     */
    public function test_session_login_works_for_same_origin_spa_on_any_port(): void
    {
        $user = User::factory()->patient()->create(['email' => 'same-origin@example.test']);

        $this->withHeader('Origin', 'http://127.0.0.1:8123')
            ->postJson('http://127.0.0.1:8123/api/v1/auth/login', ['email' => 'same-origin@example.test', 'password' => 'password'])
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);
        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_cross_origin_session_login_is_not_stateful(): void
    {
        User::factory()->patient()->create(['email' => 'cross@example.test']);

        $this->withHeader('Origin', 'http://evil.example')
            ->postJson('http://127.0.0.1:8123/api/v1/auth/login', ['email' => 'cross@example.test', 'password' => 'password'])
            ->assertUnprocessable();
        $this->assertGuest('web');
    }

    public function test_token_login_returns_bearer_token_usable_on_me(): void
    {
        $user = User::factory()->pharmacist()->create(['email' => 'ph@example.test']);

        $token = $this->postJson('/api/v1/auth/token', [
            'email' => 'ph@example.test', 'password' => 'password', 'device_name' => 'iphone',
        ])->assertCreated()->json('token');

        $this->app['auth']->forgetGuards();

        $this->withToken($token)->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.home', '/pharmacy');
    }

    public function test_me_requires_auth(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized()->assertJsonStructure(['message']);
    }

    public function test_logout_revokes_token(): void
    {
        $user = User::factory()->patient()->create();
        $token = $user->createToken('test')->plainTextToken;

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertNoContent();

        $this->assertSame(0, $user->tokens()->count());
    }

    public function test_forgot_password_does_not_reveal_unknown_email(): void
    {
        User::factory()->patient()->create(['email' => 'known@example.test']);

        $known = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'known@example.test'])->assertOk()->json('message');
        $unknown = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.test'])->assertOk()->json('message');

        $this->assertSame($known, $unknown);
    }

    public function test_reset_password_with_valid_token(): void
    {
        $user = User::factory()->patient()->create(['email' => 'reset@example.test']);
        $token = Password::createToken($user);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => 'reset@example.test',
            'password' => 'brand-new-pass-1',
            'password_confirmation' => 'brand-new-pass-1',
        ])->assertOk();

        $this->postJson('/api/v1/auth/token', [
            'email' => 'reset@example.test', 'password' => 'brand-new-pass-1', 'device_name' => 'x',
        ])->assertCreated();
    }

    public function test_home_prefers_admin_over_doctor(): void
    {
        $user = User::factory()->doctor()->create();
        $user->assignRole(Role::Admin);

        $this->actingAs($user)->getJson('/api/v1/me')->assertJsonPath('data.home', '/admin');
    }
}
