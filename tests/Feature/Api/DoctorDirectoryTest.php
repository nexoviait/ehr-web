<?php

namespace Tests\Feature\Api;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DoctorDirectoryTest extends TestCase
{
    use RefreshDatabase;

    private User $patient;

    private User $cardio;

    private User $paeds;

    protected function setUp(): void
    {
        parent::setUp();
        $this->patient = User::factory()->patient()->create();

        $this->cardio = User::factory()->doctor()->create(['name' => 'Dr. Nusrat Jahan']);
        $this->cardio->doctorProfile()->create([
            'department_id' => Department::where('slug', 'cardiology')->value('id'),
            'specialization' => 'Interventional cardiology',
            'qualifications' => 'MBBS, FCPS (Medicine), MD (Cardiology)',
            'designation' => 'Associate Professor',
            'workplace' => 'National Heart Foundation',
            'experience_years' => 14,
            'bmdc_number' => 'A-12345',
        ]);

        $this->paeds = User::factory()->doctor()->create(['name' => 'Dr. Arif Rahman']);
        $this->paeds->doctorProfile()->create([
            'department_id' => Department::where('slug', 'paediatrics')->value('id'),
            'qualifications' => 'MBBS, DCH',
            'workplace' => 'Dhaka Shishu Hospital',
        ]);
    }

    private function doctors(string $query = '')
    {
        return $this->actingAs($this->patient)->getJson('/api/v1/directory/doctors'.($query ? "?{$query}" : ''))->assertOk();
    }

    public function test_departments_are_seeded_bilingual_with_doctor_counts(): void
    {
        $departments = collect($this->actingAs($this->patient)->getJson('/api/v1/departments')->assertOk()->json('data'));

        $this->assertGreaterThanOrEqual(15, $departments->count());
        $cardiology = $departments->firstWhere('slug', 'cardiology');
        $this->assertSame('Cardiology', $cardiology['name']);
        $this->assertSame('হৃদরোগ', $cardiology['name_bn']);
        $this->assertSame(1, $cardiology['doctor_count']);
    }

    public function test_directory_returns_professional_details_but_not_registration_number(): void
    {
        $this->doctors()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.name', 'Dr. Nusrat Jahan')
            ->assertJsonPath('data.1.department.slug', 'cardiology')
            ->assertJsonPath('data.1.designation', 'Associate Professor')
            ->assertJsonPath('data.1.experience_years', 14)
            ->assertJsonMissingPath('data.1.bmdc_number');
    }

    public function test_filter_by_department(): void
    {
        $id = Department::where('slug', 'paediatrics')->value('id');

        $this->doctors("department={$id}")->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $this->paeds->id);
    }

    public function test_search_matches_name_specialty_qualification_workplace_and_department(): void
    {
        foreach (['nusrat', 'interventional', 'FCPS', 'heart foundation', 'cardio'] as $term) {
            $this->doctors('search='.urlencode($term))->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $this->cardio->id);
        }
        $this->doctors('search=shishu')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $this->paeds->id);
        $this->doctors('search=nobody')->assertJsonCount(0, 'data');
    }

    public function test_doctor_updates_own_professional_profile(): void
    {
        $neuro = Department::where('slug', 'neurology')->value('id');

        $this->actingAs($this->paeds)->putJson('/api/v1/profile/doctor', [
            'department_id' => $neuro, 'specialization' => 'Epilepsy', 'qualifications' => 'MBBS, MD (Neurology)',
            'designation' => 'Consultant', 'workplace' => 'NINS', 'experience_years' => 9, 'bio' => 'Adult neurology.', 'bmdc_number' => 'A-99999',
        ])->assertOk()->assertJsonPath('data.doctor_profile.department.slug', 'neurology')
            ->assertJsonPath('data.doctor_profile.bmdc_number', 'A-99999');

        $this->actingAs($this->paeds)->putJson('/api/v1/profile/doctor', ['experience_years' => 99])
            ->assertUnprocessable()->assertJsonValidationErrors('experience_years');
    }

    public function test_only_doctors_have_a_professional_profile(): void
    {
        $this->actingAs($this->patient)->putJson('/api/v1/profile/doctor', ['specialization' => 'x'])->assertForbidden();
        $this->actingAs($this->patient)->getJson('/api/v1/me')->assertJsonMissingPath('data.doctor_profile');
    }
}
