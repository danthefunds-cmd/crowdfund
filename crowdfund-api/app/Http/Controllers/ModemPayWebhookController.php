<?php

namespace App\Http\Controllers;

use App\Enums\DonationStatus;
use App\Models\Donation;
use App\Models\PaymentWebhookEvent;
use App\Payments\ModemPay;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * POST /api/webhooks/modempay
 *
 * 1. Checks the x-modem-signature header (hex HMAC-SHA512 of the raw body with
 *    MODEMPAY_WEBHOOK_SECRET). Wrong or missing: 400, nothing changes.
 * 2. Handles each event once: the event name + Modem Pay's payment id is stored
 *    with a unique key, so a repeated delivery returns 200 and does nothing.
 * 3. Confirms the donation only on "charge.succeeded" for a test-mode payment
 *    whose amount and currency match. Cancelled or expired payments are
 *    rejected; a failed charge leaves it Pending (the donor can try again on
 *    the checkout page). Manual donations are untouched: owners still confirm those.
 */
class ModemPayWebhookController extends Controller
{
    private const REJECT_EVENTS = [
        'charge.cancelled' => 'Modem Pay: the payment was cancelled.',
        'payment_intent.cancelled' => 'Modem Pay: the payment was cancelled.',
        'payment_intent.expired' => 'Modem Pay: the payment link expired before payment.',
    ];

    public function __invoke(Request $request, ModemPay $modemPay): JsonResponse
    {
        if (! $modemPay->webhookConfigured()) {
            // 5xx so Modem Pay retries once the secret is set.
            return response()->json(['message' => 'Webhook secret is not set.'], 503);
        }

        $raw = $request->getContent();
        if (! $modemPay->signatureIsValid($raw, (string) $request->header('x-modem-signature'))) {
            Log::warning('Modem Pay webhook refused: invalid signature', [
                ...$modemPay->signatureDiagnosis($raw, (string) $request->header('x-modem-signature')),
                // Header names only (no values), to spot a differently named signature header.
                'signature_like_headers' => implode(',', array_values(array_filter(array_keys($request->headers->all()), fn ($h) => preg_match('/sign|modem|hmac|webhook/i', $h)))),
            ]);

            return response()->json(['message' => 'Invalid signature.'], 400);
        }

        $body = json_decode($raw, true);
        $event = $body['event'] ?? null;
        $payload = $body['payload'] ?? null;
        if (! is_string($event) || ! is_array($payload) || ! is_scalar($payload['id'] ?? null) || (string) $payload['id'] === '') {
            Log::warning('Modem Pay webhook refused: malformed event', [
                'top_level_keys' => is_array($body) ? implode(',', array_keys($body)) : gettype($body),
                'payload_keys' => is_array($payload) ? implode(',', array_keys($payload)) : gettype($payload),
            ]);

            return response()->json(['message' => 'Malformed event.'], 400);
        }

        try {
            $outcome = DB::transaction(function () use ($event, $payload) {
                // Inserted first: a duplicate delivery fails here and changes nothing.
                $record = PaymentWebhookEvent::create([
                    'provider' => ModemPay::METHOD,
                    'event_key' => mb_substr($event.':'.$payload['id'], 0, 191),
                    'event' => mb_substr($event, 0, 64),
                    'outcome' => 'received',
                ]);

                $donation = $this->findDonation($payload);
                $outcome = $this->handle($event, $payload, $donation);
                $record->update(['donation_id' => $donation?->id, 'outcome' => $outcome]);

                return $outcome;
            });
        } catch (UniqueConstraintViolationException) {
            return response()->json(['status' => 'duplicate']);
        }

        return response()->json(['status' => $outcome]);
    }

    /** The donation named in the metadata we sent, if its secret reference matches. */
    private function findDonation(array $payload): ?Donation
    {
        $meta = is_array($payload['metadata'] ?? null) ? $payload['metadata'] : [];
        $id = $meta['donation_id'] ?? null;
        $reference = $meta['reference'] ?? null;
        if (! is_numeric($id) || ! is_string($reference) || $reference === '') {
            return null;
        }

        return Donation::query()
            ->whereKey((int) $id)
            ->where('payment_method', ModemPay::METHOD)
            ->where('online_reference', $reference)
            ->lockForUpdate()
            ->first();
    }

    private function handle(string $event, array $payload, ?Donation $donation): string
    {
        if (! $donation) {
            return 'ignored_unknown_donation';
        }
        // Test mode only: a live payment never changes anything here.
        if (filter_var($payload['test_mode'] ?? false, FILTER_VALIDATE_BOOL) !== true) {
            return 'ignored_live_mode';
        }
        if (! $donation->isPending()) {
            return 'ignored_already_reviewed';
        }

        if ($event === 'charge.succeeded') {
            return $this->confirm($donation, $payload);
        }
        if ($event === 'charge.failed') {
            return 'failed_left_pending';
        }
        if (isset(self::REJECT_EVENTS[$event])) {
            $donation->review(DonationStatus::Rejected, null, Donation::ACTOR_SYSTEM, self::REJECT_EVENTS[$event]);

            return 'rejected';
        }

        return 'ignored_event';
    }

    private function confirm(Donation $donation, array $payload): string
    {
        $amount = is_numeric($payload['amount'] ?? null) ? round((float) $payload['amount'], 2) : null;
        $currency = strtoupper((string) ($payload['currency'] ?? ''));
        if ($amount !== round((float) $donation->amount, 2) || $currency !== config('payments.currency.code')) {
            return 'amount_mismatch_left_pending';
        }

        $reference = Donation::normalizeTransactionId(is_scalar($payload['transaction_reference'] ?? null) ? (string) $payload['transaction_reference'] : '');
        $reference = mb_substr($reference, 0, 100);
        $fill = ['paid_at' => now()];
        if ($reference !== '' && ! Donation::where('transaction_id', $reference)->exists()) {
            $fill['transaction_id'] = $reference;
        }
        $donation->forceFill($fill)->save();

        $donation->review(
            DonationStatus::Confirmed, null, Donation::ACTOR_SYSTEM,
            'Paid online with Modem Pay (test mode)'.($reference !== '' ? ". Reference: {$reference}" : '.'),
        );

        return 'confirmed';
    }
}
