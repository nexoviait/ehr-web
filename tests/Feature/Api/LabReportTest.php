<?php

namespace Tests\Feature\Api;

use App\Enums\Role;
use App\Models\AccessLog;
use App\Models\CareAssignment;
use App\Models\StaffRequest;
use App\Models\TestReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Lab technicians enter results as a table; anyone allowed to see the report can download it as a PDF. */
class LabReportTest extends TestCase
{
    use RefreshDatabase;

    private User $lab;

    private User $patient;

    private User $doctor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->lab = User::factory()->lab()->create(['name' => 'Lab Tech Mitu']);
        $this->patient = User::factory()->patient()->create(['name' => 'Rahim Uddin', 'email' => 'rahim@example.test']);
        $this->doctor = User::factory()->doctor()->create();
    }

    private function cbc(array $overrides = []): array
    {
        return [
            'test_name' => 'Complete Blood Count',
            'reported_on' => now()->toDateString(),
            'specimen' => 'Blood (EDTA)',
            'referred_by' => $this->doctor->id,
            'notes' => 'Mild anaemia.',
            'results' => [
                ['parameter' => 'Haemoglobin', 'value' => '10.2', 'unit' => 'g/dL', 'reference_range' => '13 - 17'],
                ['parameter' => 'WBC', 'value' => '7,000', 'unit' => '/cumm', 'reference_range' => '4000-11000'],
                ['parameter' => 'Total cholesterol', 'value' => '240', 'unit' => 'mg/dL', 'reference_range' => '< 200'],
                ['parameter' => 'Blood group', 'value' => 'O+'],
            ],
            ...$overrides,
        ];
    }

    private function submit(array $body = [], ?User $as = null, ?User $patient = null)
    {
        return $this->actingAs($as ?? $this->lab)->postJson('/api/v1/patients/'.($patient ?? $this->patient)->id.'/test-reports', $body ?: $this->cbc());
    }

    public function test_lab_finds_patients_by_name_email_or_phone_without_seeing_medical_data(): void
    {
        $this->actingAs($this->lab)->getJson('/api/v1/lab/patients?search=rahim')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $this->patient->id)
            ->assertJsonMissingPath('data.0.profile')
            ->assertJsonMissingPath('data.0.prescriptions');

        // Doctors are not patients, so they never show up here.
        $this->actingAs($this->lab)->getJson('/api/v1/lab/patients?search='.urlencode($this->doctor->name))->assertJsonCount(0, 'data');
    }

    public function test_patient_search_needs_at_least_two_characters_and_the_lab_role(): void
    {
        $this->actingAs($this->lab)->getJson('/api/v1/lab/patients?search=r')->assertUnprocessable()->assertJsonValidationErrors('search');
        $this->actingAs($this->patient)->getJson('/api/v1/lab/patients?search=rahim')->assertForbidden();
    }

    public function test_lab_submits_a_structured_report_and_flags_are_worked_out(): void
    {
        $this->submit()
            ->assertCreated()
            ->assertJsonPath('data.specimen', 'Blood (EDTA)')
            ->assertJsonPath('data.referred_by.id', $this->doctor->id)
            ->assertJsonPath('data.uploaded_by.id', $this->lab->id)
            ->assertJsonCount(4, 'data.results')
            ->assertJsonPath('data.results.0.flag', 'low')
            ->assertJsonPath('data.results.1.flag', 'normal')
            ->assertJsonPath('data.results.2.flag', 'high')
            ->assertJsonPath('data.results.3.flag', null)
            ->assertJsonPath('data.results.3.unit', null);

        $this->assertMatchesRegularExpression('/^TR-\d{6}-[A-Z0-9]{5}$/', TestReport::first()->report_no);
    }

    public function test_a_report_needs_results_typed_text_or_a_file(): void
    {
        $this->submit($this->cbc(['results' => []]))->assertUnprocessable()->assertJsonValidationErrors('results');
        $this->submit($this->cbc(['results' => [['parameter' => 'Haemoglobin', 'value' => '']]]))
            ->assertUnprocessable()->assertJsonValidationErrors('results.0.value');
    }

    public function test_lab_and_admin_can_report_for_any_patient_but_not_for_staff_accounts(): void
    {
        $this->submit(as: User::factory()->admin()->create())->assertCreated();
        $this->submit(patient: $this->doctor)->assertForbidden();
        $this->submit(as: User::factory()->pharmacist()->create())->assertForbidden();
    }

    public function test_doctors_still_report_only_for_their_own_patients(): void
    {
        $this->submit(as: $this->doctor)->assertForbidden();
        CareAssignment::create(['patient_id' => $this->patient->id, 'doctor_id' => $this->doctor->id]);
        $this->submit(as: $this->doctor)->assertCreated();
    }

    public function test_lab_lists_the_reports_it_submitted(): void
    {
        $this->submit();
        TestReport::factory()->create();

        $this->actingAs($this->lab)->getJson('/api/v1/lab/test-reports')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.patient.name', 'Rahim Uddin');

        $this->actingAs($this->lab)->getJson('/api/v1/lab/test-reports?search=nobody')->assertJsonCount(0, 'data');
    }

    public function test_patient_downloads_their_report_as_pdf_and_the_download_is_audited(): void
    {
        $id = $this->submit()->json('data.id');

        $response = $this->actingAs($this->patient)->get("/api/v1/test-reports/{$id}/pdf")->assertOk();

        $this->assertSame('application/pdf', $response->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF', $response->getContent());
        $this->assertStringContainsString('attachment', (string) $response->headers->get('Content-Disposition'));
        $this->assertSame(1, AccessLog::where('action', 'DOWNLOAD')->where('entity_id', $id)->count());
    }

    public function test_only_people_allowed_to_see_the_report_can_download_it(): void
    {
        $id = $this->submit()->json('data.id');

        $this->actingAs($this->lab)->get("/api/v1/test-reports/{$id}/pdf")->assertOk();
        $this->actingAs(User::factory()->patient()->create())->getJson("/api/v1/test-reports/{$id}/pdf")->assertForbidden();
        $this->actingAs(User::factory()->lab()->create())->getJson("/api/v1/test-reports/{$id}/pdf")->assertForbidden();
        $this->actingAs($this->doctor)->getJson("/api/v1/test-reports/{$id}/pdf")->assertForbidden();
    }

    public function test_older_reports_without_a_results_table_still_produce_a_pdf(): void
    {
        $report = TestReport::factory()->create(['patient_id' => $this->patient->id, 'result_text' => 'Within normal limits.']);

        $this->actingAs($this->patient)->get("/api/v1/test-reports/{$report->id}/pdf")->assertOk();
    }

    public function test_templates_offer_common_panels(): void
    {
        $this->actingAs($this->lab)->getJson('/api/v1/lab/test-templates')
            ->assertOk()
            ->assertJsonPath('data.0.code', 'cbc')
            ->assertJsonStructure(['data' => [['code', 'name', 'specimen', 'parameters' => [['parameter', 'unit', 'reference_range']]]]]);
    }

    public function test_a_patient_can_apply_to_be_lab_staff_and_lands_on_the_lab_portal(): void
    {
        $this->actingAs($this->patient)->postJson('/api/v1/staff-requests', ['role' => 'lab', 'credentials' => 'Diploma in Medical Technology (Lab)'])->assertCreated();

        $request = StaffRequest::firstOrFail();
        $this->actingAs(User::factory()->admin()->create())->postJson("/api/v1/staff-requests/{$request->id}/review", ['approve' => true])->assertOk();

        $this->assertTrue($this->patient->fresh()->hasRole(Role::Lab));
        $this->assertSame('/lab', $this->patient->fresh()->homePath());
    }
}
