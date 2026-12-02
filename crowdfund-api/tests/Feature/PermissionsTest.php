<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class PermissionsTest extends TestCase
{
    use RefreshDatabase;

    public static function memberRoutes(): array
    {
        return [
            ['GET', '/api/account'],
            ['GET', '/api/account/funds'],
            ['GET', '/api/account/donations'],
            ['GET', '/api/account/incoming-donations'],
            ['PUT', '/api/account/profile'],
            ['PUT', '/api/account/payment-numbers'],
            ['POST', '/api/campaigns'],
            ['GET', '/api/auth/me'],
        ];
    }

    public static function adminRoutes(): array
    {
        return [
            ['GET', '/api/admin/overview'],
            ['GET', '/api/admin/users'],
            ['GET', '/api/admin/funds'],
            ['GET', '/api/admin/donations'],
            ['GET', '/api/admin/tips'],
            ['GET', '/api/admin/reports'],
        ];
    }

    #[DataProvider('memberRoutes')]
    public function test_guests_must_log_in(string $method, string $uri): void
    {
        $this->json($method, $uri)->assertUnauthorized();
    }

    #[DataProvider('adminRoutes')]
    public function test_admin_pages_need_an_admin(string $method, string $uri): void
    {
        $this->json($method, $uri)->assertUnauthorized();

        Sanctum::actingAs(User::factory()->create());
        $this->json($method, $uri)->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        Sanctum::actingAs($admin);
        $this->json($method, $uri)->assertOk();
    }

    public function test_suspended_users_are_blocked_even_with_a_valid_token(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['suspended_at' => now()])->save();
        Sanctum::actingAs($user);

        $this->getJson('/api/account')->assertForbidden();
    }

    public function test_public_pages_need_no_login(): void
    {
        $this->getJson('/api/campaigns')->assertOk();
        $this->getJson('/api/payment-methods')->assertOk();
        $this->getJson('/api/stats')->assertOk();
    }
}
