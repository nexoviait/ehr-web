<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AdminUserListTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-01-01 10:00:00');
        $this->admin = User::factory()->admin()->create(['name' => 'Zara Admin']);
        Carbon::setTestNow('2026-02-01 10:00:00');
        $amina = User::factory()->patient()->create(['name' => 'Amina Khatun']);
        $amina->profile->update(['phone' => '+8801711223344']);
        Carbon::setTestNow('2026-03-01 10:00:00');
        User::factory()->doctor()->create(['name' => 'Bashir Uddin']);
        Carbon::setTestNow();
    }

    private function names(string $query): array
    {
        return collect($this->actingAs($this->admin)->getJson('/api/v1/admin/users?'.$query)->assertOk()->json('data'))->pluck('name')->all();
    }

    public function test_search_matches_phone_number(): void
    {
        $this->assertSame(['Amina Khatun'], $this->names('search=01711223'));
    }

    public function test_sort_by_name_and_join_date(): void
    {
        $this->assertSame(['Amina Khatun', 'Bashir Uddin', 'Zara Admin'], $this->names('sort=name'));
        $this->assertSame(['Zara Admin', 'Bashir Uddin', 'Amina Khatun'], $this->names('sort=-name'));
        $this->assertSame(['Bashir Uddin', 'Amina Khatun', 'Zara Admin'], $this->names('sort=-created_at'));
        $this->assertSame(['Zara Admin', 'Amina Khatun', 'Bashir Uddin'], $this->names('sort=created_at'));
    }

    public function test_invalid_sort_rejected(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/admin/users?sort=password')->assertUnprocessable();
    }
}
