<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\Report;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->create(['password' => 'admin-password-1']);
        $this->admin->forceFill(['is_admin' => true])->save();
    }

    private function pendingFund(): Campaign
    {
        $owner = User::factory()->create();
        $owner->paymentNumbers()->create(['method' => 'wave', 'number' => '+220 871 234 567']);
        $fund = new Campaign(['title' => 'Clinic roof', 'category' => 'community', 'organizer_name' => 'Musa', 'description' => 'Repairs', 'goal_amount' => 9000]);
        $fund->owner()->associate($owner)->save();

        return $fund;
    }

    public function test_admin_login_only_works_for_admins(): void
    {
        $this->postJson('/api/admin/login', ['email' => $this->admin->email, 'password' => 'admin-password-1'])
            ->assertOk()->assertJsonStructure(['token', 'name']);

        $user = User::factory()->create(['password' => 'user-password-1']);
        $this->postJson('/api/admin/login', ['email' => $user->email, 'password' => 'user-password-1'])
            ->assertJsonValidationErrors(['email' => 'Wrong email or password.']);
    }

    public function test_admin_approves_hides_and_shows_a_fund(): void
    {
        $fund = $this->pendingFund();
        Sanctum::actingAs($this->admin);

        $this->postJson("/api/admin/funds/{$fund->id}/approve")->assertOk()->assertJsonPath('status', 'active');
        $this->getJson('/api/campaigns')->assertJsonCount(1);

        $this->postJson("/api/admin/funds/{$fund->id}/hide")->assertOk()->assertJsonPath('status', 'hidden');
        $this->getJson('/api/campaigns')->assertJsonCount(0);

        $this->postJson("/api/admin/funds/{$fund->id}/show")->assertOk()->assertJsonPath('status', 'active');
        $this->getJson('/api/admin/funds?status=active')->assertOk()->assertJsonPath('counts.active', 1);
    }

    public function test_admin_suspends_a_user_who_is_then_locked_out(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('user')->plainTextToken;
        Sanctum::actingAs($this->admin);

        $this->postJson("/api/admin/users/{$user->id}/suspend")->assertOk()->assertJsonPath('suspended', true);
        $this->assertSame(0, $user->tokens()->count()); // logged out everywhere

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/account')->assertUnauthorized();

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/users/{$user->id}/unsuspend")->assertOk()->assertJsonPath('suspended', false);
    }

    public function test_admin_cannot_suspend_themselves_or_another_admin(): void
    {
        $other = User::factory()->create();
        $other->forceFill(['is_admin' => true])->save();
        Sanctum::actingAs($this->admin);

        $this->postJson("/api/admin/users/{$this->admin->id}/suspend")->assertStatus(422);
        $this->postJson("/api/admin/users/{$other->id}/suspend")->assertStatus(422);
    }

    public function test_reports_can_hide_a_fund_or_be_dismissed(): void
    {
        $fund = $this->pendingFund();
        $fund->forceFill(['approved_at' => now()])->save();
        $reporter = User::factory()->create();
        Sanctum::actingAs($reporter);
        $this->postJson("/api/campaigns/{$fund->id}/reports", ['reason' => 'scam', 'note' => 'Same story on another site'])->assertCreated();
        $this->postJson("/api/campaigns/{$fund->id}/reports", ['reason' => 'scam'])->assertStatus(422); // already reported
        $report = Report::sole();

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/admin/reports')->assertOk()->assertJsonPath('open_count', 1);
        $this->postJson("/api/admin/reports/{$report->id}/hide-fund")->assertOk()->assertJsonPath('fund.hidden', true);
        $this->postJson("/api/admin/reports/{$report->id}/dismiss")->assertStatus(409);
        $this->postJson("/api/admin/campaigns/{$fund->id}/unhide")->assertOk()->assertJsonPath('hidden', false);
    }

    public function test_overview_counts(): void
    {
        $this->pendingFund();
        Sanctum::actingAs($this->admin);

        $this->getJson('/api/admin/overview')->assertOk()
            ->assertJsonPath('pending_funds', 1)
            ->assertJsonPath('total_users', 2);
    }
}
