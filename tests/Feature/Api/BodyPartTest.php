<?php

namespace Tests\Feature\Api;

use App\Enums\BodyPart;
use App\Enums\RecordKind;
use App\Models\CareAssignment;
use App\Models\MedicalRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BodyPartTest extends TestCase
{
    use RefreshDatabase;

    public function test_catalogue_has_29_bones_and_17_organs_with_both_labels(): void
    {
        $parts = collect($this->actingAs(User::factory()->patient()->create())
            ->getJson('/api/v1/body-parts')->assertOk()->json('data'));

        $this->assertSame(29, $parts->where('group', 'bone')->count());
        $this->assertSame(17, $parts->where('group', 'organ')->count());
        $this->assertSame(count(BodyPart::cases()), $parts->count());
        $parts->each(function (array $p): void {
            $this->assertNotEmpty($p['en']);
            $this->assertNotEmpty($p['bn']);
            $this->assertMatchesRegularExpression('/\p{Bengali}/u', $p['bn']);
        });
        $this->assertSame(['key' => 'lung_left', 'en' => 'Left lung', 'bn' => 'বাম ফুসফুস', 'group' => 'organ', 'side' => 'left'],
            $parts->firstWhere('key', 'lung_left'));
        $this->assertNull($parts->firstWhere('key', 'liver')['side']);
    }

    public function test_body_parts_require_auth(): void
    {
        $this->getJson('/api/v1/body-parts')->assertUnauthorized();
    }

    private function doctorWithPatient(): array
    {
        $doctor = User::factory()->doctor()->create();
        $patient = User::factory()->patient()->create();
        CareAssignment::create(['doctor_id' => $doctor->id, 'patient_id' => $patient->id]);

        return [$doctor, $patient];
    }

    public function test_record_accepts_valid_body_part(): void
    {
        [$doctor, $patient] = $this->doctorWithPatient();

        $this->actingAs($doctor)->postJson("/api/v1/patients/{$patient->id}/records", [
            'title' => 'Wheeze', 'kind' => 'Clinical note', 'content' => 'Mild', 'body_part' => 'lung_left',
        ])->assertCreated()->assertJsonPath('data.body_part', 'lung_left');
    }

    public function test_record_rejects_unknown_body_part(): void
    {
        [$doctor, $patient] = $this->doctorWithPatient();

        $this->actingAs($doctor)->postJson("/api/v1/patients/{$patient->id}/records", [
            'title' => 'X', 'kind' => 'Clinical note', 'content' => 'Y', 'body_part' => 'tail',
        ])->assertUnprocessable()->assertJsonValidationErrors('body_part');
    }

    public function test_new_lab_result_note_rejected_existing_still_listed(): void
    {
        [$doctor, $patient] = $this->doctorWithPatient();
        MedicalRecord::factory()->create(['patient_id' => $patient->id, 'author_id' => $doctor->id, 'kind' => RecordKind::LabResult]);

        $this->actingAs($doctor)->postJson("/api/v1/patients/{$patient->id}/records", [
            'title' => 'CBC', 'kind' => 'Lab result', 'content' => 'Hb 12',
        ])->assertUnprocessable()->assertJsonValidationErrors('kind');

        $this->actingAs($patient)->getJson("/api/v1/patients/{$patient->id}/records")
            ->assertOk()->assertJsonPath('data.0.kind', 'Lab result');
    }
}
