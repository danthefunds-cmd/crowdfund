<?php

namespace App\Http\Controllers;

use App\Enums\DonationStatus;
use App\Models\Donation;
use App\Payments\ModemPay;
use App\Support\DonationView;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * "Donations waiting for you": donations to the logged-in user's own funds.
 * Donors pay the owner's wallet directly, so the owner is the one who can
 * see whether the money arrived, and confirms or rejects each donation.
 *
 * Online (Modem Pay) payments are not sent to the owner's wallet, so the
 * owner can't check them: Modem Pay's webhook confirms those, and they are
 * left out of the waiting list until then.
 */
class IncomingDonationController extends Controller
{
    /** ?status=pending (default)|confirmed|rejected|all, newest first. */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', Rule::in([...array_column(DonationStatus::cases(), 'value'), 'all'])],
        ]);
        $status = $data['status'] ?? DonationStatus::Pending->value;
        $owner = $request->user();

        $donations = Donation::query()
            ->toFundsOf($owner)
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->where(fn ($q) => $q->where('status', '!=', DonationStatus::Pending)->orWhere('payment_method', '!=', ModemPay::METHOD))
            ->with(DonationView::REVIEWER_RELATIONS)
            ->latest()
            ->latest('id')
            ->limit(100)
            ->get();

        return response()->json([
            'donations' => $donations->map(fn (Donation $d) => DonationView::forReviewer($d))->values(),
            'pending_count' => Donation::query()->toFundsOf($owner)->where('status', DonationStatus::Pending)
                ->where('payment_method', '!=', ModemPay::METHOD)->count(),
        ]);
    }

    public function confirm(Request $request, Donation $donation): JsonResponse
    {
        return $this->review($request, $donation, DonationStatus::Confirmed);
    }

    public function reject(Request $request, Donation $donation): JsonResponse
    {
        return $this->review($request, $donation, DonationStatus::Rejected);
    }

    private function review(Request $request, Donation $donation, DonationStatus $to): JsonResponse
    {
        $note = $request->validate(['note' => ['nullable', 'string', 'max:255']])['note'] ?? null;

        // Only the fund's owner. (Admins use the admin pages.)
        abort_unless($donation->campaign()->where('user_id', $request->user()->id)->exists(), 403, 'You can only confirm or reject donations to your own funds.');
        abort_if($donation->payment_method === ModemPay::METHOD, 409, 'Online payments are confirmed by Modem Pay, not by hand.');
        abort_unless($donation->review($to, $request->user(), Donation::ACTOR_OWNER, $note), 409, 'This donation has already been confirmed or rejected.');

        return response()->json(DonationView::forReviewer($donation->load(DonationView::REVIEWER_RELATIONS)));
    }
}
