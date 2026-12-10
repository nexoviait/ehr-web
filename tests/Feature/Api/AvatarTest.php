<?php

namespace Tests\Feature\Api;

use App\Models\CareAssignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AvatarTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->user = User::factory()->patient()->create();
    }

    private function upload(UploadedFile $file)
    {
        return $this->actingAs($this->user)->post('/api/v1/profile/avatar', ['avatar' => $file], ['Accept' => 'application/json']);
    }

    public function test_upload_crops_to_a_256_square_and_exposes_url(): void
    {
        $url = $this->upload(UploadedFile::fake()->image('me.jpg', 800, 600))
            ->assertOk()
            ->json('data.avatar_url');

        $this->assertNotNull($url);
        $path = $this->user->fresh()->avatar_path;
        Storage::disk('local')->assertExists($path);
        [$w, $h] = getimagesizefromstring(Storage::disk('local')->get($path));
        $this->assertSame([256, 256], [$w, $h]);
        $this->actingAs($this->user)->getJson('/api/v1/me')->assertJsonPath('data.avatar_url', $url);
    }

    public function test_replacing_deletes_the_old_file(): void
    {
        $this->upload(UploadedFile::fake()->image('a.png', 300, 300));
        $old = $this->user->fresh()->avatar_path;

        $this->upload(UploadedFile::fake()->image('b.png', 300, 300))->assertOk();

        Storage::disk('local')->assertMissing($old);
        Storage::disk('local')->assertExists($this->user->fresh()->avatar_path);
    }

    public function test_rejects_non_images_and_large_files(): void
    {
        $this->upload(UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'))->assertUnprocessable()->assertJsonValidationErrors('avatar');
        $this->upload(UploadedFile::fake()->image('big.jpg', 400, 400)->size(6 * 1024))->assertUnprocessable()->assertJsonValidationErrors('avatar');
    }

    public function test_remove_avatar(): void
    {
        $this->upload(UploadedFile::fake()->image('a.jpg', 300, 300));
        $path = $this->user->fresh()->avatar_path;

        $this->actingAs($this->user)->deleteJson('/api/v1/profile/avatar')->assertOk()->assertJsonPath('data.avatar_url', null);

        Storage::disk('local')->assertMissing($path);
        $this->assertNull($this->user->fresh()->avatar_path);
    }

    public function test_avatar_image_requires_sign_in_and_404s_without_photo(): void
    {
        $this->upload(UploadedFile::fake()->image('a.jpg', 300, 300));
        $this->app['auth']->forgetGuards();

        $this->getJson("/api/v1/users/{$this->user->id}/avatar")->assertUnauthorized();

        // A patient's photo: their own doctor may see it (unrelated users may not; see SecurityHardeningTest).
        $viewer = User::factory()->doctor()->create();
        CareAssignment::create(['doctor_id' => $viewer->id, 'patient_id' => $this->user->id]);
        $this->actingAs($viewer)->get("/api/v1/users/{$this->user->id}/avatar")
            ->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg');
        $this->actingAs($viewer)->get("/api/v1/users/{$viewer->id}/avatar")->assertNotFound();
    }
}
