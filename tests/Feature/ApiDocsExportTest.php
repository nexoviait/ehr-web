<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/** `php artisan api:docs` turns the OpenAPI file into a Postman collection, an environment and a PDF guide. */
class ApiDocsExportTest extends TestCase
{
    use RefreshDatabase;

    private string $out;

    protected function setUp(): void
    {
        parent::setUp();
        $this->out = storage_path('framework/testing/api-docs');
        File::deleteDirectory($this->out);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->out);
        parent::tearDown();
    }

    public function test_it_builds_a_postman_collection_environment_and_pdf_from_the_spec(): void
    {
        $this->artisan('api:docs', ['--skip-export' => true, '--output' => $this->out])->assertSuccessful();

        $spec = json_decode(File::get(base_path('docs/api/openapi.json')), true);
        $operations = collect($spec['paths'])->sum(fn ($ops) => collect($ops)->only(['get', 'post', 'put', 'patch', 'delete'])->count());

        // Collection: one request per operation, in folders, bearer auth, the token saved on sign-in.
        $collection = json_decode(File::get("{$this->out}/EHR-BD.postman_collection.json"), true);
        $this->assertSame('https://schema.getpostman.com/json/collection/v2.1.0/collection.json', $collection['info']['schema']);
        $this->assertSame('bearer', $collection['auth']['type']);
        $requests = collect($collection['item'])->flatMap(fn ($folder) => $folder['item']);
        $this->assertCount($operations, $requests);
        $this->assertGreaterThanOrEqual(10, count($collection['item']));

        $signIn = $requests->first(fn ($r) => $r['request']['method'] === 'POST' && $r['request']['url']['raw'] === '{{base_url}}/auth/token');
        $this->assertNotNull($signIn);
        $this->assertSame('noauth', $signIn['request']['auth']['type']);
        $this->assertStringContainsString("pm.environment.set('token'", implode("\n", $signIn['event'][0]['script']['exec']));
        $this->assertStringContainsString('{{email}}', $signIn['request']['body']['raw']);

        $patient = $requests->first(fn ($r) => $r['request']['url']['raw'] === '{{base_url}}/patients/:patient');
        $this->assertSame('patient', $patient['request']['url']['variable'][0]['key']);

        // Environment with the variables the collection uses.
        $env = json_decode(File::get("{$this->out}/EHR-BD.postman_environment.json"), true);
        $this->assertEqualsCanonicalizing(['base_url', 'email', 'password', 'token'], collect($env['values'])->pluck('key')->all());

        // PDF guide.
        $pdf = File::get("{$this->out}/EHR-BD-API-Guide.pdf");
        $this->assertStringStartsWith('%PDF', $pdf);
        $this->assertGreaterThan(50_000, strlen($pdf));
    }
}
