<?php

namespace Tests\Feature\Api;

use App\Models\CareAssignment;
use App\Models\TestReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class TestReportTest extends TestCase
{
    use RefreshDatabase;

    private User $doctor;

    private User $patient;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->doctor = User::factory()->doctor()->create();
        $this->patient = User::factory()->patient()->create();
        CareAssignment::create(['doctor_id' => $this->doctor->id, 'patient_id' => $this->patient->id]);
    }

    private function upload(array $overrides = [], ?User $as = null, ?User $patient = null)
    {
        $patient ??= $this->patient;

        return $this->actingAs($as ?? $this->doctor)->post("/api/v1/patients/{$patient->id}/test-reports", array_merge([
            'test_name' => 'Chest X-ray',
            'reported_on' => now()->toDateString(),
            'body_part' => 'lung_left',
            'file' => UploadedFile::fake()->create('xray.pdf', 300, 'application/pdf'),
        ], $overrides), ['Accept' => 'application/json']);
    }

    public function test_doctor_uploads_pdf_for_assigned_patient(): void
    {
        $id = $this->upload()
            ->assertCreated()
            ->assertJsonPath('data.test_name', 'Chest X-ray')
            ->assertJsonPath('data.body_part', 'lung_left')
            ->assertJsonPath('data.has_file', true)
            ->assertJsonPath('data.file_name', 'xray.pdf')
            ->assertJsonPath('data.uploaded_by.id', $this->doctor->id)
            ->assertJsonPath('data.is_expired', false)
            ->json('data.id');

        $report = TestReport::findOrFail($id);
        $this->assertStringStartsWith("test-reports/{$this->patient->id}/", $report->file_path);
        Storage::disk('local')->assertExists($report->file_path);
        $this->assertDatabaseHas('access_logs', ['action' => 'INSERT', 'entity' => 'test_reports', 'entity_id' => $id]);
    }

    public function test_text_only_report_allowed(): void
    {
        $this->upload(['file' => null, 'result_text' => 'Hb 13.2 g/dL'])
            ->assertCreated()
            ->assertJsonPath('data.has_file', false)
            ->assertJsonPath('data.result_text', 'Hb 13.2 g/dL');
    }

    public function test_neither_file_nor_text_422(): void
    {
        // Nothing to report: no results table, no typed findings, no file.
        $this->upload(['file' => null])->assertUnprocessable()
            ->assertJsonPath('errors.results.0', 'Enter at least one result, type the findings, or attach the report file.');
    }

    public function test_wrong_type_or_disguised_file_422(): void
    {
        $this->upload(['file' => UploadedFile::fake()->create('virus.exe', 10, 'application/x-msdownload')])
            ->assertUnprocessable()->assertJsonValidationErrors('file');

        // Named .pdf but the content is plain text: the server sniffs the real type.
        // (A real temp file is needed; Laravel's fake files report a type based on the name.)
        $path = tempnam(sys_get_temp_dir(), 'ehr');
        file_put_contents($path, 'just some text, not a pdf');
        $disguised = new UploadedFile($path, 'report.pdf', 'application/pdf', null, true);
        $this->upload(['file' => $disguised])->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_over_10mb_422(): void
    {
        $this->upload(['file' => UploadedFile::fake()->create('big.pdf', 10 * 1024 + 1, 'application/pdf')])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_future_report_date_422(): void
    {
        $this->upload(['reported_on' => now()->addDays(3)->toDateString()])
            ->assertUnprocessable()->assertJsonValidationErrors('reported_on');
    }

    public function test_unassigned_doctor_403(): void
    {
        $this->upload([], User::factory()->doctor()->create())->assertForbidden();
    }

    public function test_pharmacist_cannot_list_or_download_403(): void
    {
        $id = $this->upload()->json('data.id');
        $pharmacist = User::factory()->pharmacist()->create();

        $this->actingAs($pharmacist)->getJson("/api/v1/patients/{$this->patient->id}/test-reports")->assertForbidden();
        $this->actingAs($pharmacist)->get("/api/v1/test-reports/{$id}/file")->assertForbidden();
    }

    public function test_other_patient_cannot_download_403(): void
    {
        $id = $this->upload()->json('data.id');

        $this->actingAs(User::factory()->patient()->create())->get("/api/v1/test-reports/{$id}/file")->assertForbidden();
    }

    public function test_patient_downloads_own_file_with_view_audit(): void
    {
        $id = $this->upload()->json('data.id');

        $response = $this->actingAs($this->patient)->get("/api/v1/test-reports/{$id}/file")->assertOk();

        $this->assertStringContainsString('xray.pdf', $response->headers->get('Content-Disposition'));
        $this->assertDatabaseHas('access_logs', ['actor_id' => $this->patient->id, 'action' => 'VIEW', 'entity_id' => $id]);
    }

    public function test_download_without_file_404(): void
    {
        $id = $this->upload(['file' => null, 'result_text' => 'Normal'])->json('data.id');

        $this->actingAs($this->patient)->get("/api/v1/test-reports/{$id}/file")->assertNotFound();
    }

    public function test_report_expires_three_months_after_reported_on(): void
    {
        $id = $this->upload(['reported_on' => now()->subMonths(4)->toDateString()])->json('data.id');

        $this->actingAs($this->patient)->getJson("/api/v1/patients/{$this->patient->id}/test-reports")
            ->assertOk()
            ->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.is_expired', true);
    }

    public function test_patient_360_includes_test_reports(): void
    {
        $this->upload();

        $this->actingAs($this->doctor)->getJson("/api/v1/patients/{$this->patient->id}")
            ->assertOk()->assertJsonCount(1, 'data.test_reports');
    }
}
