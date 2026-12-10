<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** The OpenAPI document covers every API route, each with a summary and a group; only admins may read it outside local. */
class ApiDocsTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_api_route_is_documented_with_a_summary_and_group(): void
    {
        $spec = $this->actingAs(User::factory()->admin()->create())->getJson('/docs/api.json')->assertOk()->json();

        $documented = [];
        foreach ($spec['paths'] as $path => $operations) {
            foreach ($operations as $method => $op) {
                if (! is_array($op) || ! isset($op['responses'])) {
                    continue;
                }
                $documented[strtoupper($method).' '.$path] = $op;
            }
        }

        foreach (Route::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/v1/')) {
                continue;
            }
            $path = '/'.substr($route->uri(), strlen('api/v1/'));
            $method = collect($route->methods())->reject(fn ($m) => $m === 'HEAD')->first();
            $key = "{$method} {$path}";

            $this->assertArrayHasKey($key, $documented, "{$key} is missing from the API docs");
            $this->assertNotEmpty($documented[$key]['summary'] ?? null, "{$key} needs a one-line summary (a docblock on the controller method)");
            $this->assertNotEmpty($documented[$key]['tags'] ?? null, "{$key} needs a #[Group] on its controller");
        }
    }

    public function test_sign_in_routes_are_public_and_the_rest_need_a_bearer_token(): void
    {
        $spec = $this->actingAs(User::factory()->admin()->create())->getJson('/docs/api.json')->json();

        $this->assertSame([], $spec['paths']['/auth/token']['post']['security']);
        $this->assertArrayHasKey('http', $spec['components']['securitySchemes']);
        $this->assertNotSame([], $spec['paths']['/me']['get']['security'] ?? $spec['security'] ?? []);
    }

    public function test_only_administrators_read_the_docs_outside_local(): void
    {
        $this->get('/docs/api')->assertForbidden();
        $this->actingAs(User::factory()->doctor()->create())->get('/docs/api')->assertForbidden();
        $this->actingAs(User::factory()->admin()->create())->get('/docs/api')->assertOk();
    }
}
