<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'full_name' => 'Karim Hossain',
            'phone' => '+8801700000000',
            'date_of_birth' => '1990-05-12',
            'blood_group' => 'B+',
            'allergies' => 'Penicillin',
            'gender' => 'Male',
            'address' => 'Dhaka',
            'nid_number' => '1234567890',
            'emergency_contact_name' => 'Rina',
            'emergency_contact_phone' => '+8801800000000',
            'height_cm' => 172.5,
            'weight_kg' => 70,
            'occupation' => 'Engineer',
            'marital_status' => 'Married',
            'chronic_conditions' => 'Asthma',
            'current_medications' => 'Salbutamol',
        ], $overrides);
    }

    public function test_update_profile_persists_fields_and_name(): void
    {
        $user = User::factory()->patient()->create();

        $this->actingAs($user)->putJson('/api/v1/profile', $this->payload())
            ->assertOk()
            ->assertJsonPath('data.name', 'Karim Hossain')
            ->assertJsonPath('data.profile.blood_group', 'B+')
            ->assertJsonPath('data.profile.date_of_birth', '1990-05-12')
            ->assertJsonPath('data.profile.height_cm', 172.5);

        $this->assertSame('Karim Hossain', $user->fresh()->name);
        $this->assertSame('Asthma', $user->profile->fresh()->chronic_conditions);
    }

    public function test_get_profile_returns_current_user(): void
    {
        $user = User::factory()->patient()->create();

        $this->actingAs($user)->getJson('/api/v1/profile')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonStructure(['data' => ['profile' => ['blood_group']]]);
    }

    public function test_height_out_of_range_is_rejected(): void
    {
        $user = User::factory()->patient()->create();

        $this->actingAs($user)->putJson('/api/v1/profile', $this->payload(['height_cm' => 301]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('height_cm');
    }

    public function test_doctor_directory_lists_only_doctors(): void
    {
        $doctor = User::factory()->doctor()->create();
        User::factory()->patient()->create();
        $me = User::factory()->patient()->create();

        $this->actingAs($me)->getJson('/api/v1/directory/doctors')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $doctor->id)
            ->assertJsonMissingPath('data.0.email');
    }
}
