<?php

namespace App\Http\Controllers\Admin;

use App\Enums\DonationStatus;
use App\Http\Controllers\Controller;
use App\Models\Tip;
use App\Payments\PaymentMethods;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TipController extends Controller
{
    public function __construct(private readonly PaymentMethods $methods) {}

    /** List tips by status (pending by default), plus counts and the confirmed total. */
    public function index(Request $request): JsonResponse
    {
        $status = $request->validate([
            'status' => ['nullable', Rule::enum(DonationStatus::class)],
        ])['status'] ?? DonationStatus::Pending->value;

        $tips = Tip::with('donation.campaign:id,title')
            ->where('status', $status)
            ->latest()
            ->limit(200)
            ->get()
            ->map(fn (Tip $t) => $this->present($t));

        return response()->json([
            'tips' => $tips,
            'pending_count' => Tip::where('status', DonationStatus::Pending)->count(),
            'confirmed_total' => (float) Tip::where('status', DonationStatus::Confirmed)->sum('amount'),
        ]);
    }

    public function confirm(Tip $tip): JsonResponse
    {
        return $this->review($tip, DonationStatus::Confirmed);
    }

    public function reject(Tip $tip): JsonResponse
    {
        return $this->review($tip, DonationStatus::Rejected);
    }

    private function review(Tip $tip, DonationStatus $status): JsonResponse
    {
        // Only move it if it is still pending, so two admins can't both act on it.
        $updated = Tip::whereKey($tip->id)
            ->where('status', DonationStatus::Pending)
            ->update(['status' => $status, 'reviewed_at' => now()]);

        abort_if($updated === 0, 409, 'This tip has already been reviewed.');

        return response()->json([
            'tip' => $this->present($tip->fresh('donation.campaign:id,title')),
            'confirmed_total' => (float) Tip::where('status', DonationStatus::Confirmed)->sum('amount'),
        ]);
    }

    private function present(Tip $t): array
    {
        return [
            'id' => $t->id,
            'amount' => (float) $t->amount,
            'method' => $t->method,
            'method_label' => $this->methods->find($t->method)?->label() ?? '—',
            'transaction_id' => $t->transaction_id,
            'status' => $t->status,
            'donation' => [
                'id' => $t->donation->id,
                'amount' => (float) $t->donation->amount,
                'donor_name' => $t->donation->donor_name,
                'status' => $t->donation->status,
            ],
            'campaign' => ['id' => $t->donation->campaign->id, 'title' => $t->donation->campaign->title],
            'created_at' => $t->created_at,
            'reviewed_at' => $t->reviewed_at,
        ];
    }
}
