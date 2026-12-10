<?php

namespace Tests\Feature\Api;

use App\Models\AccessLog;
use App\Models\TestReport;
use App\Models\User;
use App\Support\SiteSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Administrators brand the site (name, logo, favicon) and edit its public text and letterhead. */
class SiteSettingsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->admin = User::factory()->admin()->create();
    }

    public function test_anyone_can_read_the_public_site_settings_with_sensible_defaults(): void
    {
        $this->getJson('/api/v1/site')
            ->assertOk()
            ->assertJsonPath('data.site_name', config('app.name'))
            ->assertJsonPath('data.clinic_name', config('ehr.clinic.name'))
            ->assertJsonPath('data.logo_url', null)
            ->assertJsonPath('data.favicon_url', null)
            ->assertJsonStructure(['data' => ['site_name', 'site_tagline', 'login_headline', 'login_subtitle', 'help_desk_title', 'help_desk_phone', 'phone', 'email', 'address']]);
    }

    public function test_admin_updates_the_text_and_everyone_sees_it(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings', [
            'site_name' => 'Popular Diagnostic',
            'login_headline' => 'Care records you can trust.',
            'help_desk_title' => 'Call us any time',
            'help_desk_phone' => '+8809612345678',
            'clinic_name' => 'Popular Diagnostic Centre Ltd.',
            'address' => 'House 16, Road 2, Dhanmondi, Dhaka',
            'email' => 'info@popular.test',
            'website' => 'https://popular.test',
            'receipt_footer' => 'Thank you for choosing us.',
        ])->assertOk()->assertJsonPath('data.site_name', 'Popular Diagnostic');

        $this->getJson('/api/v1/site')
            ->assertJsonPath('data.site_name', 'Popular Diagnostic')
            ->assertJsonPath('data.login_headline', 'Care records you can trust.')
            ->assertJsonPath('data.help_desk_phone', '+8809612345678');

        // The letterhead used by PDFs follows the settings.
        $clinic = app(SiteSettings::class)->clinic();
        $this->assertSame('Popular Diagnostic Centre Ltd.', $clinic['name']);
        $this->assertSame('House 16, Road 2, Dhanmondi, Dhaka', $clinic['address']);
        $this->assertSame('Thank you for choosing us.', app(SiteSettings::class)->get('receipt_footer'));

        // The change is in the audit log.
        $this->assertTrue(AccessLog::where(['actor_id' => $this->admin->id, 'action' => 'UPDATE', 'entity' => 'settings'])->exists());
    }

    public function test_settings_are_validated(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings', [
            'site_name' => '',
            'email' => 'not-an-email',
            'website' => 'javascript:alert(1)',
            'login_headline' => str_repeat('x', 500),
        ])->assertUnprocessable()->assertJsonValidationErrors(['site_name', 'email', 'website', 'login_headline']);
    }

    public function test_a_blank_optional_field_falls_back_to_nothing_not_the_default(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings', ['site_name' => 'X', 'phone' => ''])->assertOk();

        $this->getJson('/api/v1/site')->assertJsonPath('data.phone', null);
    }

    public function test_only_administrators_change_settings(): void
    {
        $this->putJson('/api/v1/admin/settings', ['site_name' => 'Hacked'])->assertUnauthorized();
        $this->actingAs(User::factory()->doctor()->create())->putJson('/api/v1/admin/settings', ['site_name' => 'Hacked'])->assertForbidden();
        $this->actingAs(User::factory()->doctor()->create())->getJson('/api/v1/admin/settings')->assertForbidden();
        $this->actingAs(User::factory()->doctor()->create())
            ->postJson('/api/v1/admin/settings/logo', ['file' => UploadedFile::fake()->image('logo.png', 200, 80)])->assertForbidden();
    }

    public function test_admin_uploads_replaces_and_removes_the_logo(): void
    {
        $first = $this->actingAs($this->admin)
            ->postJson('/api/v1/admin/settings/logo', ['file' => UploadedFile::fake()->image('logo.png', 400, 120)])
            ->assertOk()->json('data.logo_url');
        $this->assertNotNull($first);
        $oldPath = app(SiteSettings::class)->get('logo_path');
        Storage::disk('local')->assertExists($oldPath);

        // Served publicly (the login page shows it before anyone signs in).
        $this->get($first)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');

        $second = $this->actingAs($this->admin)
            ->postJson('/api/v1/admin/settings/logo', ['file' => UploadedFile::fake()->image('new.webp', 400, 120)])
            ->assertOk()->json('data.logo_url');
        $this->assertNotSame($first, $second);
        Storage::disk('local')->assertMissing($oldPath);

        $this->actingAs($this->admin)->deleteJson('/api/v1/admin/settings/logo')->assertOk()->assertJsonPath('data.logo_url', null);
        $this->getJson('/api/v1/site')->assertJsonPath('data.logo_url', null);
        $this->get('/api/v1/site/logo')->assertNotFound();
    }

    public function test_admin_uploads_the_report_signature_and_it_is_never_public(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings', [
            'signatory_name' => 'Dr. Farhana Islam',
            'signatory_title' => 'MBBS, M.Phil (Pathology) · Consultant Pathologist',
        ])->assertOk()->assertJsonPath('data.signatory_name', 'Dr. Farhana Islam');

        $preview = $this->actingAs($this->admin)
            ->postJson('/api/v1/admin/settings/signature', ['file' => UploadedFile::fake()->image('sign.png', 400, 120)])
            ->assertOk()->json('data.signature_preview');
        $this->assertStringStartsWith('data:image/png;base64,', $preview);

        // A signature could be copied onto forged reports: no public URL, not in the public settings.
        $this->getJson('/api/v1/site')->assertOk()->assertJsonMissingPath('data.signature_preview')->assertJsonMissingPath('data.signature_url');
        $this->get('/api/v1/site/signature')->assertNotFound();
        $this->assertSame(0, substr_count($this->getJson('/api/v1/site')->getContent(), 'base64'));

        $this->actingAs($this->admin)->deleteJson('/api/v1/admin/settings/signature')->assertOk()->assertJsonPath('data.signature_preview', null);
    }

    public function test_only_administrators_upload_the_signature_and_it_must_be_an_image(): void
    {
        $this->actingAs(User::factory()->lab()->create())
            ->postJson('/api/v1/admin/settings/signature', ['file' => UploadedFile::fake()->image('sign.png', 400, 120)])->assertForbidden();

        $svg = UploadedFile::fake()->createWithContent('sign.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/signature', ['file' => $svg])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_the_lab_report_carries_the_signature_and_the_signatory(): void
    {
        $settings = app(SiteSettings::class);
        $settings->update(['signatory_name' => 'Dr. Farhana Islam', 'signatory_title' => 'Consultant Pathologist']);
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/signature', ['file' => UploadedFile::fake()->image('sign.png', 400, 120)]);

        $report = TestReport::factory()->create();
        $html = view('pdf.test-report', ['report' => $report->load(TestReport::RESPONSE_RELATIONS), 'patient' => $report->patient, 'tz' => config('app.clinic_timezone')])->render();

        $this->assertStringContainsString('Dr. Farhana Islam', $html);
        $this->assertStringContainsString('Consultant Pathologist', $html);
        $this->assertStringContainsString('class="signature" src="data:image/png;base64,', $html);
    }

    public function test_logo_must_be_a_raster_image_of_reasonable_size(): void
    {
        $svg = UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/logo', ['file' => $svg])->assertUnprocessable()->assertJsonValidationErrors('file');

        $big = UploadedFile::fake()->image('logo.png', 400, 120)->size(3000);
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/logo', ['file' => $big])->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_admin_uploads_a_favicon_and_the_page_shell_uses_it_and_the_site_name(): void
    {
        $url = $this->actingAs($this->admin)
            ->postJson('/api/v1/admin/settings/favicon', ['file' => UploadedFile::fake()->image('icon.png', 64, 64)])
            ->assertOk()->json('data.favicon_url');
        $this->get($url)->assertOk();

        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings', ['site_name' => 'Popular Diagnostic'])->assertOk();

        $this->withoutVite()->get('/login')
            ->assertOk()
            ->assertSee('<title>Popular Diagnostic</title>', false)
            ->assertSee($url, false);
    }

    public function test_favicon_must_be_square_and_small(): void
    {
        $this->actingAs($this->admin)
            ->postJson('/api/v1/admin/settings/favicon', ['file' => UploadedFile::fake()->image('wide.png', 300, 60)])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
    }
}
