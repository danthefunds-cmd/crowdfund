<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FundTest extends TestCase
{
    use RefreshDatabase;

    private function fund(array $overrides = []): array
    {
        return ['title' => 'Help Awa finish nursing school', 'category' => 'education', 'organizer_name' => 'Awa',
            'description' => 'Fees for the final year.', 'goal_amount' => 25000, ...$overrides];
    }

    private function owner(): User
    {
        $user = User::factory()->create();
        $user->paymentNumbers()->create(['method' => 'wave', 'number' => '+220 871 234 567']);

        return $user;
    }

    // ---- Mobile-money numbers on My account ---------------------------------------------------

    public function test_saving_numbers_checks_the_network_for_each_method(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->putJson('/api/account/payment-numbers', ['wave' => '861234567', 'afrimoney' => '87 123 4567', 'qmoney' => '+220 831234567'])
            ->assertOk()
            ->assertJsonPath('payment_numbers.0.number', '+220 861 234 567')
            ->assertJsonPath('payment_numbers.1.number', '+220 871 234 567')
            ->assertJsonPath('payment_numbers.2.number', '+220 831 234 567');

        $this->putJson('/api/account/payment-numbers', ['afrimoney' => '831234567'])
            ->assertJsonValidationErrors(['afrimoney' => 'AfriMoney number: Use an Africell number starting with 87.']);
        $this->putJson('/api/account/payment-numbers', ['qmoney' => '871234567'])
            ->assertJsonValidationErrors(['qmoney' => 'QMoney number: Use a QCell number starting with 83.']);
        $this->putJson('/api/account/payment-numbers', ['wave' => '7123456'])
            ->assertJsonValidationErrors(['wave' => 'Use the new 9-digit number']);
        // Gamcel 7-digit numbers work for Wave.
        $this->putJson('/api/account/payment-numbers', ['wave' => '9123456'])->assertOk()
            ->assertJsonPath('payment_numbers.0.number', '+220 912 3456');
    }

    // ---- Starting a fund ----------------------------------------------------------------------

    public function test_a_logged_in_owner_with_a_number_can_start_a_fund_that_waits_for_approval(): void
    {
        Storage::fake('public');
        Sanctum::actingAs($this->owner());

        $this->postJson('/api/campaigns', $this->fund(['image' => UploadedFile::fake()->image('photo.jpg', 2000, 1500)]))
            ->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('raised_amount', 0);

        $fund = Campaign::sole();
        Storage::disk('public')->assertExists([$fund->image_path, 'funds/'.basename($fund->image_path, '.webp').'-600.webp']);
        // Not public until an admin approves it.
        $this->getJson('/api/campaigns')->assertOk()->assertJsonCount(0);
    }

    public function test_starting_a_fund_needs_a_login_and_a_mobile_money_number(): void
    {
        $this->postJson('/api/campaigns', $this->fund())->assertUnauthorized();

        Sanctum::actingAs(User::factory()->create()); // no numbers saved
        $this->postJson('/api/campaigns', $this->fund())->assertJsonValidationErrors(['payment_numbers' => 'Add a payout number']);
        $this->assertSame(0, Campaign::count());
    }

    public function test_fund_fields_are_validated(): void
    {
        Sanctum::actingAs($this->owner());

        $this->postJson('/api/campaigns', $this->fund(['title' => '']))->assertJsonValidationErrors('title');
        $this->postJson('/api/campaigns', $this->fund(['category' => 'lottery']))->assertJsonValidationErrors('category');
        $this->postJson('/api/campaigns', $this->fund(['goal_amount' => 0]))->assertJsonValidationErrors('goal_amount');
        $this->postJson('/api/campaigns', $this->fund(['description' => '']))->assertJsonValidationErrors('description');
        $this->postJson('/api/campaigns', $this->fund(['image' => UploadedFile::fake()->create('cv.pdf', 20, 'application/pdf')]))
            ->assertJsonValidationErrors('image');
        $this->assertSame(0, Campaign::count());
    }

    public function test_a_pending_fund_is_visible_only_to_its_owner_and_admins(): void
    {
        $owner = $this->owner();
        Sanctum::actingAs($owner);
        $id = $this->postJson('/api/campaigns', $this->fund())->json('id');

        $this->getJson("/api/campaigns/{$id}")->assertOk()->assertJsonPath('is_owner', true);
        Sanctum::actingAs(User::factory()->create());
        $this->getJson("/api/campaigns/{$id}")->assertNotFound();
        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        Sanctum::actingAs($admin);
        $this->getJson("/api/campaigns/{$id}")->assertOk();
    }

    public function test_donations_are_refused_while_a_fund_is_not_public(): void
    {
        Sanctum::actingAs($this->owner());
        $id = $this->postJson('/api/campaigns', $this->fund())->json('id');

        $this->postJson("/api/campaigns/{$id}/donations", [
            'amount' => 100, 'payment_method' => 'wave', 'transaction_id' => 'TX-1',
            'sender_number' => '831111222', 'paid_at' => now()->toIso8601String(),
        ])->assertNotFound();
    }

    public function test_my_funds_lists_every_status_with_confirmed_totals(): void
    {
        $owner = $this->owner();
        Sanctum::actingAs($owner);
        $this->postJson('/api/campaigns', $this->fund(['title' => 'First']))->assertCreated();
        $this->postJson('/api/campaigns', $this->fund(['title' => 'Second']))->assertCreated();

        $this->getJson('/api/account/funds')->assertOk()->assertJsonCount(2)
            ->assertJsonPath('0.status', 'pending')
            ->assertJsonPath('0.pending_donations_count', 0);
    }
}
