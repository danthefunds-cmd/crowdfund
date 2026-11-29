<?php

namespace App\Http\Controllers;

use App\Http\Middleware\EnsureNotSuspended;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Tip;
use App\Payments\PaymentMethods;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Validator;

class DonationController extends Controller
{
    /**
     * Record a donation (paid to the fund owner's own number), plus an
     * optional tip to the platform paid as a separate transfer. Both stay Pending until verified; tips never count
     * toward the fund's total.
     */
    public function store(Request $request, Campaign $campaign, PaymentMethods $methods): JsonResponse
    {
        abort_unless($campaign->isPublic(), 404);

        // Optional login: guests can donate; a logged-in donor is linked to the donation.
        $donor = auth('sanctum')->user();
        abort_if($donor?->isSuspended(), 403, EnsureNotSuspended::MESSAGE);

        $request->merge([
            'transaction_id' => trim((string) $request->input('transaction_id')),
            'tip_transaction_id' => trim((string) $request->input('tip_transaction_id')) ?: null,
            'donor_name' => trim((string) $request->input('donor_name')) ?: null,
            'tip_amount' => $request->input('tip_amount') ?: 0,
        ]);

        $method = $methods->find($request->input('payment_method'));
        // Donors pay the fund owner's own number, so only the owner's methods are allowed.
        $campaign->loadMissing('owner.paymentNumbers');
        $ownerNumbers = $campaign->donationNumbers($methods);
        $wantsTip = (float) $request->input('tip_amount') > 0;

        $validator = validator($request->all(), [
            'donor_name' => ['nullable', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:1', 'max:9999999999'],
            'payment_method' => ['required', 'string', Rule::in(array_keys($ownerNumbers))],
            'transaction_id' => [
                'required', 'string', 'max:100',
                Rule::unique('donations')->where('payment_method', $request->input('payment_method')),
                Rule::unique('tips')->where('method', $request->input('payment_method')),
            ],
            'tip_amount' => ['numeric', 'min:0', 'max:1000000'],
            'tip_transaction_id' => [
                Rule::requiredIf($wantsTip), 'nullable', 'string', 'max:100', 'different:transaction_id',
                Rule::unique('tips', 'transaction_id')->where('method', $request->input('payment_method')),
                Rule::unique('donations', 'transaction_id')->where('payment_method', $request->input('payment_method')),
            ],
        ], [
            'transaction_id.unique' => 'This transaction ID has already been used.',
            'tip_transaction_id.unique' => 'This tip transaction ID has already been used.',
            'tip_transaction_id.required' => 'Please enter the transaction ID for your tip, or set the tip to D0.',
            'tip_transaction_id.different' => 'The tip needs its own transaction ID (it is a separate payment).',
            'payment_method.in' => $ownerNumbers
                ? 'This fund can\'t take that payment method. Please choose another one.'
                : 'This fund can\'t take donations right now: the organizer hasn\'t added a mobile-money number.',
        ]);

        $validator->after(function (Validator $v) use ($wantsTip, $method, $request) {
            if ($wantsTip && (float) $request->input('tip_amount') < 1) {
                $v->errors()->add('tip_amount', 'A tip must be at least D1, or D0 for no tip.');
            }
            if ($wantsTip && $method && ! $method->acceptsTips()) {
                $v->errors()->add('tip_amount', "Tips aren't available with {$method->label()} right now.");
            }
        });

        $data = $validator->validate();

        try {
            [$donation, $tip] = DB::transaction(function () use ($campaign, $data, $wantsTip, $donor, $ownerNumbers) {
                $donation = $campaign->donations()->make([
                    'donor_name' => $data['donor_name'] ?? null,
                    'amount' => $data['amount'],
                    'payment_method' => $data['payment_method'],
                    'recipient_number' => $ownerNumbers[$data['payment_method']],
                    'transaction_id' => $data['transaction_id'],
                ]);
                $donation->donor()->associate($donor);
                $donation->save();

                $tip = $wantsTip ? $donation->tip()->create([
                    'amount' => $data['tip_amount'],
                    'method' => $data['payment_method'],
                    'transaction_id' => $data['tip_transaction_id'],
                ]) : null;

                return [$donation, $tip];
            });
        } catch (UniqueConstraintViolationException) {
            // Two submissions of the same ID at the same moment.
            throw ValidationException::withMessages([
                'transaction_id' => 'This transaction ID has already been used.',
            ]);
        }

        // Manual methods return Pending; an API-backed driver could confirm here.
        $this->applyStatus($donation, $method->verify($donation));
        if ($tip) {
            $this->applyStatus($tip, $method->verifyTip($tip));
        }

        return response()->json([
            'id' => $donation->id,
            'campaign_id' => $campaign->id,
            'donor_name' => $donation->donor_name,
            'amount' => (float) $donation->amount,
            'payment_method' => $donation->payment_method,
            'recipient_number' => $donation->recipient_number,
            'transaction_id' => $donation->transaction_id,
            'status' => $donation->status,
            'tip' => $tip ? [
                'amount' => (float) $tip->amount,
                'transaction_id' => $tip->transaction_id,
                'status' => $tip->status,
            ] : null,
            'created_at' => $donation->created_at,
        ], 201);
    }

    private function applyStatus(Donation|Tip $payment, $status): void
    {
        if ($status !== $payment->status) {
            $payment->update(['status' => $status]);
        }
    }
}
