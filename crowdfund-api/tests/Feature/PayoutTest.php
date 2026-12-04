<?php

namespace Tests\Feature;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Payout;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Payouts of online (Modem Pay) money to fund owners: simulated in test mode. */
class PayoutTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $owner;

    private Campaign $fund;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->create(['name' => 'Site Admin']);
        $this->admin->forceFill(['is_admin' => true])->save();
        $this->owner = User::factory()->create(); // no wallet numbers: online only
        $this->fund = $this->makeFund($this->owner);
    }

    private function makeFund(User $owner): Campaign
    {
        $fund = new Campaign(['title' => 'Clinic roof', 'category' => 'community', 'organizer_name' => 'Musa', 'description' => 'Repairs', 'goal_amount' => 9000]);
        $fund->owner()->associate($owner);
        $fund->forceFill(['approved_at' => now()])->save();

        return $fund;
    }

    private function donation(float $amount, string $method, DonationStatus $status, ?Campaign $fund = null): Donation
    {
        return ($fund ?? $this->fund)->donations()->create([
            'amount' => $amount, 'payment_method' => $method, 'status' => $status,
            'transaction_id' => 'T'.fake()->unique()->numerify('########'),
        ]);
    }

    public function test_only_confirmed_online_donations_count_as_collected(): void
    {
        $this->donation(500, 'modempay', DonationStatus::Confirmed);
        $this->donation(200, 'modempay', DonationStatus::Pending);
        $this->donation(300, 'modempay', DonationStatus::Rejected);
        $this->donation(1000, 'wave', DonationStatus::Confirmed); // went straight to the owner's wallet

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/admin/payouts')->assertOk()
            ->assertJsonCount(1, 'funds')
            ->assertJsonPath('funds.0.fund.id', $this->fund->id)
            ->assertJsonPath('funds.0.collected_online', 500)
            ->assertJsonPath('funds.0.paid_out', 0)
            ->assertJsonPath('funds.0.balance', 500)
            ->assertJsonPath('simulated', true);
    }

    public function test_admin_records_a_simulated_payout_and_the_balance_drops(): void
    {
        $this->donation(500, 'modempay', DonationStatus::Confirmed);
        Sanctum::actingAs($this->admin);

        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 300, 'note' => 'Test payout'])
            ->assertCreated()
            ->assertJsonPath('payout.amount', 300)
            ->assertJsonPath('payout.simulated', true)
            ->assertJsonPath('payout.recorded_by', 'Site Admin')
            ->assertJsonPath('collected_online', 500)
            ->assertJsonPath('paid_out', 300)
            ->assertJsonPath('balance', 200)
            ->assertJsonPath('message', 'Simulated payout recorded. No money was moved (test mode).');

        $this->assertSame(1, Payout::count());
        $this->getJson('/api/admin/payouts')->assertJsonPath('funds.0.payouts.0.note', 'Test payout')
            ->assertJsonPath('totals.balance', 200);
    }

    public function test_a_payout_cannot_exceed_the_balance(): void
    {
        $this->donation(500, 'modempay', DonationStatus::Confirmed);
        Sanctum::actingAs($this->admin);

        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 400])->assertCreated();
        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 100.01])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount' => 'at most D100.00']);
        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 100])->assertCreated();
        $this->assertSame(500.0, (float) Payout::sum('amount'));

        // Nothing collected online: nothing can be paid out.
        $other = $this->makeFund($this->owner);
        $this->donation(800, 'wave', DonationStatus::Confirmed, $other);
        $this->postJson("/api/admin/funds/{$other->id}/payouts", ['amount' => 1])->assertJsonValidationErrors('amount');
    }

    public function test_payout_amount_is_validated(): void
    {
        $this->donation(500, 'modempay', DonationStatus::Confirmed);
        Sanctum::actingAs($this->admin);

        foreach ([[], ['amount' => 0], ['amount' => -5], ['amount' => 'lots']] as $body) {
            $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", $body)->assertJsonValidationErrors('amount');
        }
        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 10, 'note' => str_repeat('x', 256)])
            ->assertJsonValidationErrors('note');
        $this->assertSame(0, Payout::count());
    }

    public function test_only_admins_can_see_or_record_payouts(): void
    {
        $this->donation(500, 'modempay', DonationStatus::Confirmed);

        $this->getJson('/api/admin/payouts')->assertUnauthorized();
        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 100])->assertUnauthorized();

        Sanctum::actingAs($this->owner); // even the fund's own owner
        $this->getJson('/api/admin/payouts')->assertForbidden();
        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 100])->assertForbidden();
        $this->assertSame(0, Payout::count());
    }

    public function test_the_owner_sees_collected_paid_out_and_balance_in_my_funds(): void
    {
        $this->donation(500, 'modempay', DonationStatus::Confirmed);
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/funds/{$this->fund->id}/payouts", ['amount' => 150])->assertCreated();

        Sanctum::actingAs($this->owner);
        $this->getJson('/api/account/funds')->assertOk()
            ->assertJsonPath('0.online.collected_online', 500)
            ->assertJsonPath('0.online.paid_out', 150)
            ->assertJsonPath('0.online.balance', 350);
    }
}
