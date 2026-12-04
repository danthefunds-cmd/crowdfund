<?php

namespace Tests\Feature;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\PaymentWebhookEvent;
use App\Models\User;
use App\Payments\ModemPay;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * "Pay online with Modem Pay" (test mode) and its webhook. No real Modem Pay
 * calls are made: the API is faked and the keys below are made up.
 */
class ModemPayTest extends TestCase
{
    use RefreshDatabase;

    private const WEBHOOK_SECRET = 'whsec_made_up_for_tests';

    private const CHECKOUT = 'https://test.checkout.modempay.com/6b63ccef-0232-4be1-b53d-be6823767874';

    private User $owner;

    private Campaign $fund;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->useModemPay('sk_test_made_up', self::WEBHOOK_SECRET);

        $this->owner = User::factory()->create(['name' => 'Fatou Owner']);
        $this->owner->paymentNumbers()->create(['method' => 'wave', 'number' => '+220 871 234 567']);
        $this->fund = new Campaign(['title' => 'School fees', 'category' => 'education', 'organizer_name' => 'Fatou', 'description' => 'Help', 'goal_amount' => 10000]);
        $this->fund->owner()->associate($this->owner);
        $this->fund->forceFill(['approved_at' => now()])->save();
    }

    private function useModemPay(?string $secretKey, ?string $webhookSecret): void
    {
        $this->app->instance(ModemPay::class, new ModemPay([
            ...config('payments.modempay'),
            'secret_key' => $secretKey,
            'webhook_secret' => $webhookSecret,
        ]));
    }

    private function fakeModemPay(): void
    {
        Http::fake(['api.modempay.com/v1/payments' => Http::response([
            'status' => true,
            'message' => 'Payment intent created successfully. Please proceed to complete the payment.',
            'data' => [
                'intent_secret' => 'intent_secret_abc',
                'payment_link' => self::CHECKOUT,
                'amount' => 450,
                'currency' => 'GMD',
                'status' => 'requires_payment_method',
            ],
        ])]);
    }

    /** Start an online donation and return it. */
    private function startOnlineDonation(float $amount = 450): Donation
    {
        $this->fakeModemPay();
        $id = $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => $amount, 'donor_name' => 'Lamin'])
            ->assertCreated()
            ->json('id');

        return Donation::findOrFail($id);
    }

    /** A webhook body shaped like the docs' sample, for this donation. */
    private function event(Donation $donation, string $event = 'charge.succeeded', array $payload = []): array
    {
        return [
            'event' => $event,
            'payload' => [
                'id' => '23419194-7324-4c2b-a74b-d8fba736e692',
                'type' => 'payment',
                'amount' => (float) $donation->amount,
                'currency' => 'GMD',
                'status' => 'completed',
                'transaction_reference' => 'MP-REF-1001',
                'payment_intent_id' => '273ac751-369d-4198-8340-da480208bded',
                'metadata' => ['donation_id' => $donation->id, 'reference' => $donation->online_reference],
                'test_mode' => true,
                ...$payload,
            ],
        ];
    }

    private function sendWebhook(array $body, ?string $signature = null)
    {
        $raw = json_encode($body);
        $signature ??= hash_hmac('sha512', $raw, self::WEBHOOK_SECRET);

        return $this->call('POST', '/api/webhooks/modempay', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MODEM_SIGNATURE' => $signature,
        ], $raw);
    }

    private function raised(): float
    {
        return (float) $this->getJson("/api/campaigns/{$this->fund->id}")->json('raised_amount');
    }

    // ---- Creating the payment ------------------------------------------------------------------

    public function test_pay_online_creates_a_pending_donation_and_returns_the_checkout_link(): void
    {
        $this->getJson("/api/campaigns/{$this->fund->id}")
            ->assertJsonPath('online_payment.key', 'modempay')
            ->assertJsonPath('online_payment.test_mode', true);

        $this->fakeModemPay();
        $response = $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 450, 'donor_name' => 'Lamin'])
            ->assertCreated()
            ->assertJsonPath('payment_link', self::CHECKOUT)
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('payment_method_label', 'Modem Pay');

        $donation = Donation::findOrFail($response->json('id'));
        $this->assertSame('modempay', $donation->payment_method);
        $this->assertSame('intent_secret_abc', $donation->online_intent);
        $this->assertSame(40, strlen($donation->online_reference));

        // The request matches the docs: Bearer secret key, fields inside "data", our metadata.
        Http::assertSent(fn (HttpRequest $r) => $r->method() === 'POST'
            && $r->url() === 'https://api.modempay.com/v1/payments'
            && $r->hasHeader('Authorization', 'Bearer sk_test_made_up')
            && $r['data']['amount'] == 450
            && $r['data']['currency'] === 'GMD'
            && $r['data']['metadata'] === ['donation_id' => $donation->id, 'reference' => $donation->online_reference]
            && str_ends_with($r['data']['return_url'], "/payments/modempay/done/{$donation->id}"));

        // Not counted yet.
        $this->assertSame(0.0, $this->raised());
    }

    public function test_funds_whose_owner_has_no_wallet_number_still_take_online_donations(): void
    {
        $owner = User::factory()->create(); // no wallet numbers at all
        $fund = new Campaign(['title' => 'Clinic roof', 'category' => 'community', 'organizer_name' => 'Musa', 'description' => 'Repairs', 'goal_amount' => 9000]);
        $fund->owner()->associate($owner);
        $fund->forceFill(['approved_at' => now()])->save();

        $this->getJson("/api/campaigns/{$fund->id}")
            ->assertJsonPath('payment_methods', [])
            ->assertJsonPath('online_payment.key', 'modempay');

        $this->fakeModemPay();
        $this->postJson("/api/campaigns/{$fund->id}/donations/online", ['amount' => 100])
            ->assertCreated()
            ->assertJsonPath('payment_link', self::CHECKOUT)
            ->assertJsonPath('recipient_number', null); // the donor never sees a number
    }

    public function test_online_payment_is_off_without_a_test_key_and_live_keys_are_refused(): void
    {
        foreach ([null, '', 'sk_live_made_up'] as $key) {
            $this->useModemPay($key, self::WEBHOOK_SECRET);
            $this->getJson("/api/campaigns/{$this->fund->id}")->assertJsonPath('online_payment', null);
            $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 450])->assertNotFound();
        }
        Http::assertNothingSent();
        $this->assertSame(0, Donation::count());
    }

    public function test_online_amount_must_be_at_least_the_modem_pay_minimum(): void
    {
        $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 5])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount' => 'at least D10']);
        $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount']);
        Http::assertNothingSent();
    }

    public function test_if_modem_pay_fails_no_donation_is_left_behind(): void
    {
        Http::fake(['api.modempay.com/*' => Http::response(['status' => false, 'message' => 'Invalid key'], 401)]);

        $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 450])->assertStatus(502);
        $this->assertSame(0, Donation::count());
    }

    public function test_if_modem_pay_cannot_be_reached_no_donation_is_left_behind(): void
    {
        // Seen for real: the connection to api.modempay.com timed out.
        Http::fake(fn () => throw new ConnectionException('cURL error 28: Connection timed out after 10002 milliseconds'));

        $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 450])
            ->assertStatus(502)
            ->assertJsonPath('message', 'Online payment is not available right now. Please try again, or pay with a mobile-money transfer.');
        $this->assertSame(0, Donation::count());
    }

    public function test_modem_pays_reason_for_refusing_is_logged(): void
    {
        // Seen for real: a restricted test key without the payments:write permission.
        Http::fake(['api.modempay.com/*' => Http::response(['status' => false, 'message' => "This API key does not have the 'payments:write' permission required for this request."], 403)]);
        Log::spy();

        $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 450])->assertStatus(502);

        Log::shouldHaveReceived('warning')->once()->withArgs(fn ($msg, $ctx) => str_contains($ctx['error'], 'HTTP 403') && str_contains($ctx['error'], 'payments:write'));
        $this->assertSame(0, Donation::count());
    }

    public function test_a_checkout_link_outside_modem_pay_is_refused(): void
    {
        Http::fake(['api.modempay.com/*' => Http::response(['status' => true, 'data' => ['payment_link' => 'https://evil.example/pay']])]);

        $this->postJson("/api/campaigns/{$this->fund->id}/donations/online", ['amount' => 450])->assertStatus(502);
        $this->assertSame(0, Donation::count());
    }

    // ---- Webhook: signature --------------------------------------------------------------------

    public function test_a_webhook_with_a_bad_signature_changes_nothing(): void
    {
        $donation = $this->startOnlineDonation();
        $body = $this->event($donation);

        $this->sendWebhook($body, hash_hmac('sha512', json_encode($body), 'wrong-secret'))->assertStatus(400);
        $this->sendWebhook($body, '')->assertStatus(400);
        $this->sendWebhook($body, 'not-hex')->assertStatus(400);
        // Signed body, then changed (e.g. a bigger amount): the signature no longer matches.
        $signature = hash_hmac('sha512', json_encode($body), self::WEBHOOK_SECRET);
        $body['payload']['amount'] = 99999;
        $this->sendWebhook($body, $signature)->assertStatus(400);

        $this->assertSame(DonationStatus::Pending, $donation->fresh()->status);
        $this->assertSame(0, PaymentWebhookEvent::count());
        $this->assertSame(0.0, $this->raised());
    }

    public function test_the_webhook_refuses_everything_until_its_secret_is_set(): void
    {
        $donation = $this->startOnlineDonation();
        $this->useModemPay('sk_test_made_up', null);

        $this->sendWebhook($this->event($donation))->assertStatus(503);
        $this->assertSame(DonationStatus::Pending, $donation->fresh()->status);
    }

    // ---- Webhook: success, duplicates, failures ------------------------------------------------

    public function test_a_successful_charge_confirms_the_donation(): void
    {
        $donation = $this->startOnlineDonation();

        $this->sendWebhook($this->event($donation))->assertOk()->assertJsonPath('status', 'confirmed');

        $donation->refresh();
        $this->assertSame(DonationStatus::Confirmed, $donation->status);
        $this->assertSame('MP-REF-1001', $donation->transaction_id);
        // Admin user page labels it too.
        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        Sanctum::actingAs($admin);
        $this->getJson("/api/admin/users/{$this->owner->id}")->assertJsonPath('donations_received.0.method_label', 'Modem Pay');
        $this->assertNotNull($donation->paid_at);
        $this->assertNull($donation->reviewed_by);
        $this->assertSame(450.0, $this->raised());

        $log = $donation->statusChanges->last();
        $this->assertSame(Donation::ACTOR_SYSTEM, $log->actor);
        $this->assertSame(DonationStatus::Pending, $log->from_status);
        $this->assertSame(DonationStatus::Confirmed, $log->to_status);
        $this->assertStringContainsString('Modem Pay', $log->note);
    }

    public function test_a_duplicate_webhook_is_handled_only_once(): void
    {
        $donation = $this->startOnlineDonation();
        $body = $this->event($donation);

        $this->sendWebhook($body)->assertOk()->assertJsonPath('status', 'confirmed');
        $this->sendWebhook($body)->assertOk()->assertJsonPath('status', 'duplicate');
        $this->sendWebhook($body)->assertOk()->assertJsonPath('status', 'duplicate');

        $this->assertSame(1, PaymentWebhookEvent::count());
        // Created + confirmed: two history lines, not four.
        $this->assertSame(2, $donation->statusChanges()->count());
        $this->assertSame(450.0, $this->raised());
    }

    public function test_a_failed_payment_does_not_confirm_and_an_expired_one_is_rejected(): void
    {
        $donation = $this->startOnlineDonation();

        $this->sendWebhook($this->event($donation, 'charge.failed', ['status' => 'failed']))
            ->assertOk()
            ->assertJsonPath('status', 'failed_left_pending');
        $this->assertSame(DonationStatus::Pending, $donation->fresh()->status);
        $this->assertSame(0.0, $this->raised());

        $this->sendWebhook($this->event($donation, 'payment_intent.expired', ['id' => 'intent-1']))
            ->assertOk()
            ->assertJsonPath('status', 'rejected');
        $this->assertSame(DonationStatus::Rejected, $donation->fresh()->status);

        // A late "succeeded" can't revive a rejected donation.
        $this->sendWebhook($this->event($donation))->assertOk()->assertJsonPath('status', 'ignored_already_reviewed');
        $this->assertSame(DonationStatus::Rejected, $donation->fresh()->status);
        $this->assertSame(0.0, $this->raised());
    }

    public function test_a_wrong_amount_live_payment_or_unknown_reference_never_confirms(): void
    {
        $donation = $this->startOnlineDonation();

        $this->sendWebhook($this->event($donation, payload: ['id' => 'a', 'amount' => 10]))
            ->assertJsonPath('status', 'amount_mismatch_left_pending');
        $this->sendWebhook($this->event($donation, payload: ['id' => 'b', 'currency' => 'USD']))
            ->assertJsonPath('status', 'amount_mismatch_left_pending');
        $this->sendWebhook($this->event($donation, payload: ['id' => 'c', 'test_mode' => false]))
            ->assertJsonPath('status', 'ignored_live_mode');
        $this->sendWebhook($this->event($donation, payload: ['id' => 'd', 'metadata' => ['donation_id' => $donation->id, 'reference' => 'guessed']]))
            ->assertJsonPath('status', 'ignored_unknown_donation');

        $this->assertSame(DonationStatus::Pending, $donation->fresh()->status);
        $this->assertSame(0.0, $this->raised());
    }

    public function test_the_webhook_never_touches_manual_wallet_donations(): void
    {
        $this->postJson("/api/campaigns/{$this->fund->id}/donations", [
            'amount' => 450, 'payment_method' => 'wave', 'transaction_id' => 'WAVE1',
            'sender_number' => '+220 831 111 222', 'paid_at' => now()->subMinute()->toIso8601String(),
        ])->assertCreated();
        $manual = Donation::firstOrFail();
        $manual->forceFill(['online_reference' => 'x'])->save(); // even with a matching reference

        $this->sendWebhook($this->event($manual))->assertOk()->assertJsonPath('status', 'ignored_unknown_donation');
        $this->assertSame(DonationStatus::Pending, $manual->fresh()->status);
    }

    // ---- The owner-confirms flow stays for wallet transfers ------------------------------------

    public function test_owners_confirm_wallet_transfers_but_not_online_payments(): void
    {
        $online = $this->startOnlineDonation();
        $this->postJson("/api/campaigns/{$this->fund->id}/donations", [
            'amount' => 300, 'payment_method' => 'wave', 'transaction_id' => 'WAVE2',
            'sender_number' => '+220 831 111 222', 'paid_at' => now()->subMinute()->toIso8601String(),
        ])->assertCreated();

        Sanctum::actingAs($this->owner);
        $this->getJson('/api/account/incoming-donations')
            ->assertJsonCount(1, 'donations')
            ->assertJsonPath('donations.0.transaction_id', 'WAVE2')
            ->assertJsonPath('pending_count', 1);

        $this->postJson("/api/account/incoming-donations/{$online->id}/confirm")->assertStatus(409);
        $this->assertSame(DonationStatus::Pending, $online->fresh()->status);

        $wave = Donation::where('transaction_id', 'WAVE2')->firstOrFail();
        $this->postJson("/api/account/incoming-donations/{$wave->id}/confirm")->assertOk()->assertJsonPath('status', 'confirmed');
    }

    public function test_returning_from_checkout_only_redirects_and_changes_nothing(): void
    {
        $donation = $this->startOnlineDonation();

        $this->get("/payments/modempay/done/{$donation->id}")->assertRedirect("/#/fund/{$this->fund->id}?payment=done");
        $this->get("/payments/modempay/cancelled/{$donation->id}")->assertRedirect("/#/fund/{$this->fund->id}?payment=cancelled");
        $this->get("/payments/modempay/other/{$donation->id}")->assertNotFound();
        $this->assertSame(DonationStatus::Pending, $donation->fresh()->status);
    }
}
