<?php

namespace App\Http\Controllers;

use App\Http\Middleware\EnsureNotSuspended;
use App\Models\Campaign;
use App\Models\Donation;
use App\Payments\ModemPay;
use App\Support\DonationView;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * "Pay online with Modem Pay" (test mode only). Creates a Pending donation and a
 * Modem Pay payment intent, and returns the checkout link to send the donor to.
 * The donation is confirmed later by the signed webhook, only when Modem Pay
 * reports a successful charge (see ModemPayWebhookController).
 */
class OnlineDonationController extends Controller
{
    public function store(Request $request, Campaign $campaign, ModemPay $modemPay): JsonResponse
    {
        abort_unless($campaign->isPublic(), 404);
        abort_unless($modemPay->enabled(), 404, 'Online payment is not available.');

        $donor = auth('sanctum')->user();
        abort_if($donor?->isSuspended(), 403, EnsureNotSuspended::MESSAGE);

        $request->merge(['donor_name' => trim((string) $request->input('donor_name')) ?: null]);
        $min = $modemPay->minAmount();
        $data = $request->validate([
            'donor_name' => ['nullable', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:'.$min, 'max:1000000'],
        ], [
            'amount.min' => 'Online payments must be at least D'.rtrim(rtrim(number_format($min, 2, '.', ''), '0'), '.').'.',
        ]);

        $donation = DB::transaction(function () use ($campaign, $data, $donor) {
            $donation = $campaign->donations()->make([
                'donor_name' => $data['donor_name'] ?? null,
                'amount' => $data['amount'],
                'payment_method' => ModemPay::METHOD,
            ]);
            $donation->online_reference = Str::random(40);
            $donation->donor()->associate($donor);
            $donation->save();
            $donation->logCreated($donor, Donation::ACTOR_DONOR, 'Started an online payment with Modem Pay (test mode).');

            return $donation;
        });

        try {
            $intent = $modemPay->createPaymentIntent(
                $donation,
                $campaign->title,
                url("payments/modempay/done/{$donation->id}"),
                url("payments/modempay/cancelled/{$donation->id}"),
            );
        } catch (Throwable $e) {
            // Refused, unreachable or anything unexpected: never leave a pending donation behind.
            Log::warning('Modem Pay payment intent failed', ['donation' => $donation->id, 'error' => $e->getMessage()]);
            $donation->delete();

            return response()->json(['message' => 'Online payment is not available right now. Please try again, or pay with a mobile-money transfer.'], 502);
        }

        $donation->forceFill(['online_intent' => $intent['intent_secret']])->save();

        return response()->json([
            ...DonationView::forDonor($donation->load('campaign:id,title')),
            'payment_link' => $intent['payment_link'],
        ], 201);
    }

    /**
     * Where Modem Pay sends the donor back. It only redirects to the fund page:
     * the donation's status is changed by the signed webhook, never by this visit.
     */
    public function returned(string $result, Donation $donation): RedirectResponse
    {
        return redirect('/#/fund/'.$donation->campaign_id.'?payment='.($result === 'done' ? 'done' : 'cancelled'));
    }
}
