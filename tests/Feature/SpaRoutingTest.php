<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SpaRoutingTest extends TestCase
{
    use RefreshDatabase;

    public function test_client_side_routes_serve_the_spa_shell(): void
    {
        $this->withoutVite()->get('/doctor/patients')->assertOk()->assertSee('id="app"', false);
    }

    /** A missing JS chunk must 404, not return the HTML shell (browsers then fail to import it). */
    public function test_missing_build_asset_returns_404_not_the_spa_shell(): void
    {
        $this->get('/build/assets/Dashboard-old.js')->assertNotFound();
    }

    public function test_missing_file_with_extension_returns_404(): void
    {
        $this->get('/favicon-missing.png')->assertNotFound();
    }
}
