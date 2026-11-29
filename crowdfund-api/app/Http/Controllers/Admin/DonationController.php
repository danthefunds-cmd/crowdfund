<?php

namespace App\Http\Controllers\Admin;

use App\Enums\DonationStatus;
use App\Http\Controllers\Controller;
use App\Models\Donation;
use App\Payments\PaymentMethods;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DonationController extends Controller
{
    public function __construct(private readonly PaymentMethods $methods) {}

    /**
     * ?status=pending|confirmed|rejected|all (default pending)
     * &method=wave|afrimoney|qmoney&page=N — newest first, 25 per page.
     */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', Rule::in([...array_column(DonationStatus::cases(), 'value'), 'all'])],
            'method' => ['nullable', Rule::in($this->methods->keys())],
        ]);
        $status = $data['status'] ?? DonationStatus::Pending->value;

        $donations = Donation::with(['campaign:id,title,user_id', 'campaign.owner:id,name', 'tip', 'donor:id,name,email'])
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($data['method'] ?? null, fn ($q, $m) => $q->where('payment_method', $m))
            ->latest()
            ->paginate(25);

        return response()->json([
            'donations' => $donations->getCollection()->map(fn (Donation $d) => $this->present($d)),
            'pending_count' => Donation::where('status', DonationStatus::Pending)->count(),
            'meta' => [
                'page' => $donations->currentPage(),
                'last_page' => $donations->lastPage(),
                'total' => $donations->total(),
            ],
        ]);
    }

    public function confirm(Donation $donation): JsonResponse
    {
        return $this->review($donation, DonationStatus::Confirmed);
    }

    public function reject(Donation $donation): JsonResponse
    {
        return $this->review($donation, DonationStatus::Rejected);
    }

    private function review(Donation $donation, DonationStatus $status): JsonResponse
    {
        // Only move it if it is still pending, so two admins can't both act on it.
        $updated = Donation::whereKey($donation->id)
            ->where('status', DonationStatus::Pending)
            ->update(['status' => $status, 'reviewed_at' => now()]);

        abort_if($updated === 0, 409, 'This donation has already been reviewed.');

        return response()->json($this->present($donation->fresh(['campaign:id,title,user_id', 'campaign.owner:id,name', 'tip', 'donor:id,name,email'])));
    }

    private function present(Donation $d): array
    {
        return [
            'id' => $d->id,
            'campaign' => [
                'id' => $d->campaign->id,
                'title' => $d->campaign->title,
                'owner' => $d->campaign->owner ? ['id' => $d->campaign->owner->id, 'name' => $d->campaign->owner->name] : null,
            ],
            'donor_name' => $d->donor_name,
            'donor_user' => $d->donor ? ['id' => $d->donor->id, 'name' => $d->donor->name, 'email' => $d->donor->email] : null,
            'amount' => (float) $d->amount,
            'payment_method' => $d->payment_method,
            'payment_method_label' => $this->methods->find($d->payment_method)?->label() ?? '—',
            // The fund owner's number the donor paid (null for older donations paid to the platform).
            'recipient_number' => $d->recipient_number,
            'transaction_id' => $d->transaction_id,
            'status' => $d->status,
            'tip' => $d->tip ? [
                'amount' => (float) $d->tip->amount,
                'transaction_id' => $d->tip->transaction_id,
                'status' => $d->tip->status,
            ] : null,
            'created_at' => $d->created_at,
            'reviewed_at' => $d->reviewed_at,
        ];
    }
}
