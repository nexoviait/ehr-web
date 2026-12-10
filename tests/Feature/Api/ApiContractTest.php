<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

/**
 * What any API client can rely on, whatever headers it sends: JSON in, JSON out, one error shape
 * ({message, errors?}), and the full mobile sign-up → use → sign-out flow with a bearer token.
 */
class ApiContractTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        RateLimiter::clear('auth');
    }

    public function test_errors_are_json_even_without_an_accept_header(): void
    {
        $this->get('/api/v1/me')->assertStatus(401)->assertHeader('Content-Type', 'application/json')->assertJsonStructure(['message']);
        $this->get('/api/v1/does-not-exist')->assertStatus(404)->assertJsonStructure(['message']);
        $this->delete('/api/v1/health')->assertStatus(405)->assertJsonStructure(['message']);
        $this->post('/api/v1/auth/register', [])->assertStatus(422)->assertJsonStructure(['message', 'errors' => ['name', 'email', 'password']]);
    }

    public function test_a_missing_record_is_a_plain_404(): void
    {
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)->getJson('/api/v1/patients/01a00000-0000-7000-8000-000000000000')
            ->assertNotFound()->assertExactJson(['message' => 'Resource not found.']);
    }

    public function test_the_mobile_flow_register_use_change_password_sign_out(): void
    {
        $token = $this->postJson('/api/v1/auth/register', [
            'name' => 'Karim Mia', 'email' => 'karim@example.test', 'password' => 'clinic-2026', 'password_confirmation' => 'clinic-2026', 'device_name' => 'Pixel 8',
        ])->assertCreated()->assertJsonPath('data.roles', ['patient'])->assertJsonPath('data.home', '/patient')->json('token');
        $this->assertNotEmpty($token);

        $this->withToken($token)->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.email', 'karim@example.test');
        $this->withToken($token)->getJson('/api/v1/notifications')->assertOk()->assertJsonPath('meta.unread', 0);
        $this->withToken($token)->putJson('/api/v1/auth/password', ['current_password' => 'clinic-2026', 'password' => 'clinic-2027', 'password_confirmation' => 'clinic-2027'])->assertOk();

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();

        $this->postJson('/api/v1/auth/token', ['email' => 'karim@example.test', 'password' => 'clinic-2027', 'device_name' => 'Pixel 8'])->assertCreated()->assertJsonStructure(['token', 'data' => ['id', 'roles', 'home']]);
    }

    public function test_every_role_signs_in_and_lands_on_its_portal(): void
    {
        foreach (['patient' => '/patient', 'doctor' => '/doctor', 'pharmacist' => '/pharmacy', 'lab' => '/lab', 'admin' => '/admin'] as $state => $home) {
            $user = User::factory()->{$state}()->create();
            $this->postJson('/api/v1/auth/token', ['email' => $user->email, 'password' => 'password', 'device_name' => 'qa'])
                ->assertCreated()->assertJsonPath('data.home', $home);
        }
    }

    public function test_public_endpoints_need_no_sign_in_and_everything_else_does(): void
    {
        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/site')->assertOk();

        foreach (['/api/v1/me', '/api/v1/appointments', '/api/v1/patients', '/api/v1/prescriptions', '/api/v1/notifications', '/api/v1/pharmacy/overview', '/api/v1/lab/overview', '/api/v1/admin/stats', '/api/v1/doctor/overview'] as $url) {
            $this->getJson($url)->assertUnauthorized();
        }
    }
}
