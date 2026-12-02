<?php

namespace App\Http\Controllers;

use App\Enums\DonationStatus;
use App\Http\Middleware\EnsureNotSuspended;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Tip;
use App\Payments\PaymentMethods;
use App\Rules\GambianMobile;
use App\Support\DonationView;
use App\Support\GambianPhone;
use App\Support\PaymentScreenshot;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Validator;
use Symfony\Component\HttpFoundation\Response;

class DonationController extends Controller
{
    /** How far back a payment time may be. */
    public const MAX_PAYMENT_AGE_DAYS = 30;

    /**
     * Record a donation paid to the fund owner's own number, plus an optional
     * tip to the platform paid as a separate transfer. The donor gives the
     * transaction ID, amount, method, the wallet number they paid from and
     * when they paid, and may add a screenshot. It stays Pending until the
     * fund owner (or an admin) confirms it; only Confirmed donations count.
     */
    public function store(Request $request, Campaign $campaign, PaymentMethods $methods): JsonResponse
    {
        abort_unless($campaign->isPublic(), 404);

        // Optional login: guests can donate; a logged-in donor is linked to the donation.
        $donor = auth('sanctum')->user();
        abort_if($donor?->isSuspended(), 403, EnsureNotSuspended::MESSAGE);

        $request->merge([
            'transaction_id' => Donation::normalizeTransactionId($request->input('transaction_id')),
            'tip_transaction_id' => Donation::normalizeTransactionId($request->input('tip_transaction_id')) ?: null,
            'donor_name' => trim((string) $request->input('donor_name')) ?: null,
            'sender_number' => trim((string) $request->input('sender_number')),
            'tip_amount' => $request->input('tip_amount') ?: 0,
        ]);

        $method = $methods->find($request->input('payment_method'));
        // Donors pay the fund owner's own number, so only the owner's methods are allowed.
        $campaign->loadMissing('owner.paymentNumbers');
        $ownerNumbers = $campaign->donationNumbers($methods);
        $wantsTip = (float) $request->input('tip_amount') > 0;
        $now = Carbon::now();

        $validator = validator($request->all(), [
            'donor_name' => ['nullable', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:1', 'max:9999999999'],
            'payment_method' => ['required', 'string', Rule::in(array_keys($ownerNumbers))],
            // Unique across every donation and tip, whatever the method.
            'transaction_id' => [
                'required', 'string', 'max:100',
                Rule::unique('donations', 'transaction_id'),
                Rule::unique('tips', 'transaction_id'),
            ],
            'sender_number' => ['required', 'string', new GambianMobile('Your wallet number', $method?->networks())],
            'paid_at' => [
                'required', 'date',
                'before_or_equal:'.$now->copy()->addMinutes(10)->toIso8601String(), // allow a phone clock a little fast
                'after_or_equal:'.$now->copy()->subDays(self::MAX_PAYMENT_AGE_DAYS)->toIso8601String(),
            ],
            // Optional; the website shrinks it first. Re-encoded on the server either way.
            'screenshot' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'tip_amount' => ['numeric', 'min:0', 'max:1000000'],
            'tip_transaction_id' => [
                Rule::requiredIf($wantsTip), 'nullable', 'string', 'max:100', 'different:transaction_id',
                Rule::unique('tips', 'transaction_id'),
                Rule::unique('donations', 'transaction_id'),
            ],
        ], [
            'transaction_id.required' => 'Enter the transaction ID from your payment confirmation message.',
            'transaction_id.unique' => 'This transaction ID has already been used.',
            'sender_number.required' => 'Enter the wallet number you paid from.',
            'paid_at.required' => 'Enter when you made the payment.',
            'paid_at.date' => 'Enter when you made the payment.',
            'paid_at.before_or_equal' => 'The payment time can\'t be in the future.',
            'paid_at.after_or_equal' => 'The payment time must be within the last '.self::MAX_PAYMENT_AGE_DAYS.' days.',
            'screenshot.mimes' => 'The screenshot must be a JPG, PNG or WebP image.',
            'screenshot.max' => 'The screenshot must be smaller than 2 MB.',
            'screenshot.uploaded' => 'The screenshot could not be uploaded. Try a smaller picture.',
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
        $screenshot = $request->hasFile('screenshot') ? PaymentScreenshot::store($request->file('screenshot')) : null;

        try {
            [$donation, $tip] = DB::transaction(function () use ($campaign, $data, $wantsTip, $donor, $ownerNumbers, $screenshot) {
                $donation = $campaign->donations()->make([
                    'donor_name' => $data['donor_name'] ?? null,
                    'amount' => $data['amount'],
                    'payment_method' => $data['payment_method'],
                    'recipient_number' => $ownerNumbers[$data['payment_method']],
                    'sender_number' => GambianPhone::normalize($data['sender_number']),
                    'paid_at' => Carbon::parse($data['paid_at'])->utc(),
                    'screenshot_path' => $screenshot,
                    'transaction_id' => $data['transaction_id'],
                ]);
                $donation->donor()->associate($donor);
                $donation->save();
                $donation->logCreated($donor);

                $tip = $wantsTip ? $donation->tip()->create([
                    'amount' => $data['tip_amount'],
                    'method' => $data['payment_method'],
                    'transaction_id' => $data['tip_transaction_id'],
                ]) : null;

                return [$donation, $tip];
            });
        } catch (UniqueConstraintViolationException) {
            // Two submissions of the same ID at the same moment: the database refuses the second.
            PaymentScreenshot::delete($screenshot);
            throw ValidationException::withMessages([
                'transaction_id' => 'This transaction ID has already been used.',
            ]);
        }

        // Manual methods return Pending; an API-backed driver could confirm here.
        $verified = $method->verify($donation);
        if ($verified !== DonationStatus::Pending) {
            $donation->review($verified, null, Donation::ACTOR_SYSTEM, 'Checked with '.$method->label());
        }
        if ($tip && ($tipStatus = $method->verifyTip($tip)) !== $tip->status) {
            $tip->update(['status' => $tipStatus]);
        }

        return response()->json([
            ...DonationView::forDonor($donation->load('campaign:id,title')),
            'tip' => $tip ? [
                'amount' => (float) $tip->amount,
                'transaction_id' => $tip->transaction_id,
                'status' => $tip->status,
            ] : null,
        ], 201);
    }

    /** My donations: everything the logged-in user gave while logged in, newest first. */
    public function mine(Request $request): JsonResponse
    {
        $donations = Donation::query()
            ->whereBelongsTo($request->user(), 'donor')
            ->with('campaign:id,title')
            ->latest()
            ->latest('id')
            ->limit(200)
            ->get();

        return response()->json($donations->map(fn (Donation $d) => DonationView::forDonor($d))->values());
    }

    /** The payment screenshot: only for the fund owner, admins and the donor. */
    public function screenshot(Request $request, Donation $donation): Response
    {
        $user = $request->user();
        $allowed = $user->is_admin
            || $donation->campaign()->where('user_id', $user->id)->exists()
            || ($donation->user_id !== null && $donation->user_id === $user->id);

        abort_unless($allowed && $donation->screenshot_path, 404);

        $disk = Storage::disk(PaymentScreenshot::DISK);
        abort_unless($disk->exists($donation->screenshot_path), 404);

        return response()->file($disk->path($donation->screenshot_path), [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'private, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
