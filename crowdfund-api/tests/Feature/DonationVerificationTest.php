<?php

namespace Tests\Feature;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class DonationVerificationTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Campaign $fund;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');

        $this->owner = User::factory()->create(['name' => 'Fatou Owner']);
        $this->owner->paymentNumbers()->create(['method' => 'wave', 'number' => '+220 871 234 567']);
        $this->owner->paymentNumbers()->create(['method' => 'afrimoney', 'number' => '+220 871 234 567']);
        $this->fund = $this->makeFund($this->owner);
    }

    private function makeFund(User $owner, int $goal = 10000): Campaign
    {
        $fund = new Campaign(['title' => 'School fees', 'category' => 'education', 'organizer_name' => $owner->name, 'description' => 'Help', 'goal_amount' => $goal]);
        $fund->owner()->associate($owner);
        $fund->forceFill(['approved_at' => now()])->save();

        return $fund;
    }

    private function donation(array $overrides = []): array
    {
        return [
            'amount' => 500,
            'payment_method' => 'wave',
            'transaction_id' => 'T'.fake()->unique()->numerify('##########'),
            'sender_number' => '+220 831 111 222',
            'paid_at' => now()->subMinutes(5)->toIso8601String(),
            'donor_name' => 'Lamin',
            ...$overrides,
        ];
    }

    private function donate(array $overrides = [], ?Campaign $fund = null)
    {
        return $this->postJson('/api/campaigns/'.($fund ?? $this->fund)->id.'/donations', $this->donation($overrides));
    }

    // ---- Duplicate transaction IDs ------------------------------------------------------------

    public function test_a_transaction_id_can_only_be_used_once_across_all_donations(): void
    {
        $this->donate(['transaction_id' => 'ABC123'])->assertCreated();

        // Same fund, another fund, another method, other spacing and case: all refused.
        $otherFund = $this->makeFund($this->owner);
        foreach ([
            [['transaction_id' => 'ABC123'], null],
            [['transaction_id' => 'ABC123'], $otherFund],
            [['transaction_id' => 'ABC123', 'payment_method' => 'afrimoney', 'sender_number' => '871 999 888'], null],
            [['transaction_id' => ' abc 123 '], null],
        ] as [$overrides, $fund]) {
            $this->donate($overrides, $fund)
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['transaction_id' => 'already been used']);
        }

        $this->assertSame(1, Donation::count());
        $this->assertSame('ABC123', Donation::first()->transaction_id);
    }

    public function test_the_database_itself_refuses_a_duplicate_transaction_id(): void
    {
        $make = fn (string $method) => $this->fund->donations()->create(['amount' => 1, 'payment_method' => $method, 'transaction_id' => 'SAME-ID']);
        $make('wave');

        $this->expectException(UniqueConstraintViolationException::class);
        $make('qmoney');
    }

    // ---- Missing and wrong fields -------------------------------------------------------------

    public static function missingFields(): array
    {
        return [
            'transaction ID' => ['transaction_id'],
            'amount' => ['amount'],
            'method' => ['payment_method'],
            'sender wallet number' => ['sender_number'],
            'payment time' => ['paid_at'],
        ];
    }

    #[DataProvider('missingFields')]
    public function test_each_required_field_is_checked(string $field): void
    {
        $data = $this->donation();
        unset($data[$field]);

        $this->postJson("/api/campaigns/{$this->fund->id}/donations", $data)
            ->assertUnprocessable()
            ->assertJsonValidationErrors($field);
        $this->assertSame(0, Donation::count());
    }

    public function test_blank_values_and_bad_values_are_refused(): void
    {
        $this->donate(['transaction_id' => '   '])->assertJsonValidationErrors('transaction_id');
        $this->donate(['amount' => 0])->assertJsonValidationErrors('amount');
        $this->donate(['payment_method' => 'qmoney'])->assertJsonValidationErrors('payment_method'); // owner has no QMoney number
        $this->donate(['sender_number' => '7123456'])->assertJsonValidationErrors(['sender_number' => '9-digit']);
        // AfriMoney wallets are Africell (87) numbers.
        $this->donate(['payment_method' => 'afrimoney', 'sender_number' => '831 111 222'])->assertJsonValidationErrors('sender_number');
        $this->donate(['paid_at' => now()->addHour()->toIso8601String()])->assertJsonValidationErrors(['paid_at' => 'future']);
        $this->donate(['paid_at' => now()->subDays(40)->toIso8601String()])->assertJsonValidationErrors('paid_at');
        $this->donate(['paid_at' => 'yesterday-ish'])->assertJsonValidationErrors('paid_at');

        $this->assertSame(0, Donation::count());
    }

    public function test_a_valid_donation_is_stored_pending_with_all_details(): void
    {
        $paidAt = now()->subMinutes(30)->startOfSecond();
        $this->donate(['transaction_id' => 'w-77 a', 'sender_number' => '831111222', 'paid_at' => $paidAt->toIso8601String()])
            ->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('transaction_id', 'W-77A')
            ->assertJsonPath('sender_number', '+220 831 111 222')
            ->assertJsonPath('recipient_number', '+220 871 234 567');

        $d = Donation::sole();
        $this->assertTrue($d->paid_at->equalTo($paidAt));
        $this->assertSame(500.0, $d->amount);
        $this->assertSame('wave', $d->payment_method);
    }

    // ---- Repeat donations ---------------------------------------------------------------------

    public function test_one_user_may_give_to_the_same_fund_many_times_with_different_ids(): void
    {
        $donor = User::factory()->create();
        Sanctum::actingAs($donor);

        foreach (['FIRST-1', 'SECOND-2', 'THIRD-3'] as $id) {
            $this->donate(['transaction_id' => $id])->assertCreated();
        }

        $this->assertSame(3, $this->fund->donations()->whereBelongsTo($donor, 'donor')->count());

        // All three show on My donations, and someone else's don't.
        $this->getJson('/api/account/donations')->assertOk()->assertJsonCount(3)
            ->assertJsonPath('0.campaign.title', 'School fees');
        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/account/donations')->assertOk()->assertJsonCount(0);
    }

    // ---- Who may confirm ----------------------------------------------------------------------

    private function pendingDonation(array $overrides = []): Donation
    {
        $this->donate($overrides)->assertCreated();

        return Donation::latest('id')->first();
    }

    public function test_the_fund_owner_can_confirm_and_reject(): void
    {
        $a = $this->pendingDonation();
        $b = $this->pendingDonation();
        Sanctum::actingAs($this->owner);

        $this->postJson("/api/account/incoming-donations/{$a->id}/confirm")->assertOk()->assertJsonPath('status', 'confirmed');
        $this->postJson("/api/account/incoming-donations/{$b->id}/reject", ['note' => 'Not in my wallet'])->assertOk()->assertJsonPath('status', 'rejected');

        $this->assertSame($this->owner->id, $a->fresh()->reviewed_by);
        // Already reviewed: can't be flipped.
        $this->postJson("/api/account/incoming-donations/{$a->id}/reject")->assertStatus(409);
        $this->assertSame(DonationStatus::Confirmed, $a->fresh()->status);
    }

    public function test_nobody_else_can_confirm_through_the_owner_route(): void
    {
        $donor = User::factory()->create();
        Sanctum::actingAs($donor);
        $this->donate()->assertCreated();
        $d = Donation::sole();

        // The donor themselves.
        $this->postJson("/api/account/incoming-donations/{$d->id}/confirm")->assertForbidden();
        // The owner of a different fund.
        $otherOwner = User::factory()->create();
        $this->makeFund($otherOwner);
        Sanctum::actingAs($otherOwner);
        $this->postJson("/api/account/incoming-donations/{$d->id}/confirm")->assertForbidden();
        // Even an admin uses the admin route, not the owner's.
        Sanctum::actingAs(User::factory()->create()->forceFill(['is_admin' => true]));
        $this->postJson("/api/account/incoming-donations/{$d->id}/confirm")->assertForbidden();

        $this->assertSame(DonationStatus::Pending, $d->fresh()->status);
    }

    public function test_guests_and_suspended_owners_cannot_confirm(): void
    {
        $d = $this->pendingDonation();

        $this->postJson("/api/account/incoming-donations/{$d->id}/confirm")->assertUnauthorized();

        $this->owner->forceFill(['suspended_at' => now()])->save();
        Sanctum::actingAs($this->owner);
        $this->postJson("/api/account/incoming-donations/{$d->id}/confirm")->assertForbidden();

        $this->assertSame(DonationStatus::Pending, $d->fresh()->status);
    }

    public function test_admins_confirm_through_the_admin_route_and_owners_cannot_use_it(): void
    {
        $d = $this->pendingDonation();

        Sanctum::actingAs($this->owner);
        $this->postJson("/api/admin/donations/{$d->id}/confirm")->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/donations/{$d->id}/confirm")->assertOk()->assertJsonPath('status', 'confirmed');
    }

    public function test_the_waiting_list_shows_only_pending_donations_to_my_own_funds(): void
    {
        $mine = $this->pendingDonation();
        $confirmed = $this->pendingDonation();
        $confirmed->review(DonationStatus::Confirmed, $this->owner, Donation::ACTOR_OWNER);

        $otherOwner = User::factory()->create();
        $otherOwner->paymentNumbers()->create(['method' => 'wave', 'number' => '+220 861 234 567']);
        $this->donate([], $this->makeFund($otherOwner))->assertCreated();

        Sanctum::actingAs($this->owner);
        $this->getJson('/api/account/incoming-donations')->assertOk()
            ->assertJsonCount(1, 'donations')
            ->assertJsonPath('donations.0.id', $mine->id)
            ->assertJsonPath('donations.0.sender_number', '+220 831 111 222')
            ->assertJsonPath('pending_count', 1);
    }

    // ---- Totals and history -------------------------------------------------------------------

    public function test_only_confirmed_donations_count_toward_totals(): void
    {
        $this->pendingDonation(['amount' => 100])->review(DonationStatus::Confirmed, $this->owner, Donation::ACTOR_OWNER);
        $this->pendingDonation(['amount' => 200])->review(DonationStatus::Rejected, $this->owner, Donation::ACTOR_OWNER);
        $this->pendingDonation(['amount' => 400]);

        $this->getJson("/api/campaigns/{$this->fund->id}")->assertOk()
            ->assertJsonPath('raised_amount', 100)
            ->assertJsonPath('donations_count', 1)
            ->assertJsonCount(1, 'recent_donations');
        $this->getJson('/api/stats')->assertJsonPath('raised_total', 100)->assertJsonPath('donations_count', 1);
    }

    public function test_every_status_change_is_logged_with_who_when_and_from_to(): void
    {
        $donor = User::factory()->create();
        Sanctum::actingAs($donor);
        $this->donate()->assertCreated();
        $d = Donation::sole();

        Sanctum::actingAs($this->owner);
        $this->postJson("/api/account/incoming-donations/{$d->id}/reject", ['note' => 'No such payment'])->assertOk();

        $log = $d->statusChanges()->get();
        $this->assertCount(2, $log);
        $this->assertNull($log[0]->from_status);
        $this->assertSame(DonationStatus::Pending, $log[0]->to_status);
        $this->assertSame([$donor->id, 'donor'], [$log[0]->user_id, $log[0]->actor]);
        $this->assertSame([DonationStatus::Pending, DonationStatus::Rejected], [$log[1]->from_status, $log[1]->to_status]);
        $this->assertSame([$this->owner->id, 'owner', 'No such payment'], [$log[1]->user_id, $log[1]->actor, $log[1]->note]);
        $this->assertNotNull($log[1]->created_at);

        // The owner sees the history too.
        $this->getJson('/api/account/incoming-donations?status=all')
            ->assertJsonPath('donations.0.history.1.to', 'rejected')
            ->assertJsonPath('donations.0.history.1.by', 'Fatou Owner');
    }

    // ---- Screenshots --------------------------------------------------------------------------

    public function test_a_screenshot_is_compressed_and_stored_privately(): void
    {
        $donor = User::factory()->create();
        Sanctum::actingAs($donor);
        $this->donate(['screenshot' => UploadedFile::fake()->image('pay.png', 1500, 3000)])->assertCreated()
            ->assertJsonPath('has_screenshot', true);

        $path = Donation::sole()->screenshot_path;
        Storage::disk('local')->assertExists($path);
        $this->assertSame([], Storage::disk('public')->allFiles()); // never on the public disk
        $size = getimagesizefromstring(Storage::disk('local')->get($path));
        $this->assertSame([IMAGETYPE_WEBP, 1080], [$size[2], $size[0]]);
        $this->assertLessThanOrEqual(150 * 1024, Storage::disk('local')->size($path));
    }

    public function test_screenshots_must_be_small_images(): void
    {
        $this->donate(['screenshot' => UploadedFile::fake()->create('notes.pdf', 50, 'application/pdf')])
            ->assertJsonValidationErrors('screenshot');
        $this->donate(['screenshot' => UploadedFile::fake()->create('fake.jpg', 10, 'image/jpeg')]) // not really an image
            ->assertJsonValidationErrors('screenshot');
        $this->donate(['screenshot' => UploadedFile::fake()->image('huge.jpg')->size(3000)])
            ->assertJsonValidationErrors(['screenshot' => '2 MB']);

        $this->assertSame(0, Donation::count());
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_only_the_owner_an_admin_and_the_donor_can_open_a_screenshot(): void
    {
        $donor = User::factory()->create();
        Sanctum::actingAs($donor);
        $this->donate(['screenshot' => UploadedFile::fake()->image('pay.jpg', 600, 1200)])->assertCreated();
        $url = '/api/donations/'.Donation::sole()->id.'/screenshot';

        $this->getJson($url)->assertOk()->assertHeader('Content-Type', 'image/webp');
        Sanctum::actingAs($this->owner);
        $this->getJson($url)->assertOk();
        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        Sanctum::actingAs($admin);
        $this->getJson($url)->assertOk();

        Sanctum::actingAs(User::factory()->create());
        $this->getJson($url)->assertNotFound();
    }
}
