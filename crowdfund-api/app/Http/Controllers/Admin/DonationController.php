<?php

namespace App\Http\Controllers\Admin;

use App\Enums\DonationStatus;
use App\Http\Controllers\Controller;
use App\Models\Donation;
use App\Payments\PaymentMethods;
use App\Support\DonationView;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DonationController extends Controller
{
    private const RELATIONS = [...DonationView::REVIEWER_RELATIONS, 'campaign.owner:id,name', 'tip', 'donor:id,name,email'];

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

        $donations = Donation::with(self::RELATIONS)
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

    public function confirm(Request $request, Donation $donation): JsonResponse
    {
        return $this->review($request, $donation, DonationStatus::Confirmed);
    }

    public function reject(Request $request, Donation $donation): JsonResponse
    {
        return $this->review($request, $donation, DonationStatus::Rejected);
    }

    private function review(Request $request, Donation $donation, DonationStatus $status): JsonResponse
    {
        $note = $request->validate(['note' => ['nullable', 'string', 'max:255']])['note'] ?? null;

        // Only moves it if it is still pending, so two people can't both act on it. Logged.
        abort_unless($donation->review($status, $request->user(), Donation::ACTOR_ADMIN, $note), 409, 'This donation has already been reviewed.');

        return response()->json($this->present($donation->load(self::RELATIONS)));
    }

    private function present(Donation $d): array
    {
        return [
            ...DonationView::forReviewer($d),
            'campaign' => [
                'id' => $d->campaign->id,
                'title' => $d->campaign->title,
                'owner' => $d->campaign->owner ? ['id' => $d->campaign->owner->id, 'name' => $d->campaign->owner->name] : null,
            ],
            'donor_user' => $d->donor ? ['id' => $d->donor->id, 'name' => $d->donor->name, 'email' => $d->donor->email] : null,
            'tip' => $d->tip ? [
                'amount' => (float) $d->tip->amount,
                'transaction_id' => $d->tip->transaction_id,
                'status' => $d->tip->status,
            ] : null,
        ];
    }
}
