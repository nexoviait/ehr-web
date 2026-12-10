<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** What a person sees when sign-in or sign-up input is wrong. */
class AuthValidationTest extends TestCase
{
    use RefreshDatabase;

    private function spa(): static
    {
        return $this->withHeader('Origin', 'http://localhost');
    }

    public function test_register_accepts_mixed_case_email_and_stores_it_lowercase(): void
    {
        $this->spa()->postJson('/api/v1/auth/register', [
            'name' => '  Rahim Uddin  ',
            'email' => '  Rahim@Example.TEST ',
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
        ])->assertCreated()->assertJsonPath('data.name', 'Rahim Uddin');

        $this->assertDatabaseHas('users', ['email' => 'rahim@example.test']);
    }

    public function test_duplicate_email_is_caught_regardless_of_case(): void
    {
        User::factory()->patient()->create(['email' => 'taken@example.test']);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'X', 'email' => 'TAKEN@example.test', 'password' => 'secret-pass-123', 'password_confirmation' => 'secret-pass-123',
        ])->assertUnprocessable()->assertJsonPath('errors.email.0', 'An account with this email already exists. Sign in instead.');
    }

    public function test_login_ignores_email_case_and_surrounding_spaces(): void
    {
        User::factory()->patient()->create(['email' => 'p@example.test']);

        $this->spa()->postJson('/api/v1/auth/login', ['email' => ' P@Example.Test ', 'password' => 'password'])->assertOk();
    }

    public function test_wrong_password_gives_a_clear_message_that_does_not_reveal_which_part_was_wrong(): void
    {
        User::factory()->patient()->create(['email' => 'p@example.test']);

        $wrongPassword = $this->spa()->postJson('/api/v1/auth/login', ['email' => 'p@example.test', 'password' => 'nope'])
            ->assertUnprocessable()->json('errors.email.0');
        $unknownEmail = $this->spa()->postJson('/api/v1/auth/login', ['email' => 'nobody@example.test', 'password' => 'nope'])
            ->assertUnprocessable()->json('errors.email.0');

        $this->assertSame('The email or password is incorrect.', $wrongPassword);
        $this->assertSame($wrongPassword, $unknownEmail);
    }

    public function test_missing_fields_are_each_reported(): void
    {
        $this->spa()->postJson('/api/v1/auth/login', [])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Enter your email address.')
            ->assertJsonPath('errors.password.0', 'Enter your password.');

        $this->postJson('/api/v1/auth/register', ['email' => 'not-an-email', 'password' => 'short', 'password_confirmation' => 'other'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.name.0', 'Enter your full name.')
            ->assertJsonPath('errors.email.0', 'Enter a valid email address, like name@example.com.')
            ->assertJsonValidationErrors(['password']);
    }

    public function test_too_many_attempts_tell_the_person_how_long_to_wait(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->spa()->postJson('/api/v1/auth/login', ['email' => 'p@example.test', 'password' => 'nope']);
        }

        $response = $this->spa()->postJson('/api/v1/auth/login', ['email' => 'p@example.test', 'password' => 'nope'])->assertStatus(429);

        $this->assertMatchesRegularExpression('/^Too many attempts\. Please wait \d+ seconds? and try again\.$/', $response->json('message'));
        $this->assertNotNull($response->headers->get('Retry-After'));
    }
}
