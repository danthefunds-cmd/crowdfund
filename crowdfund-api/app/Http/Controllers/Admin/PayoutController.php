<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Payout;
use App\Payments\ModemPay;
use App\Support\FundPayouts;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Payouts of money collected online (Modem Pay). Online donations land in the
 * platform's Modem Pay account, not the owner's wallet, so each fund shows
 * what was collected online, what has been paid out and the balance.
 *
 * Test mode only: recording a payout is simulated and moves no money. Real
 * payouts would need a Modem Pay business account (payouts or sub-accounts)
 * and identity checks of fund owners first.
 */
class PayoutController extends Controller
{
    /** Funds that have collected online money or had payouts, with their payouts. */
    public function index(): JsonResponse
    {
        $ids = Campaign::query()
            ->whereHas('donations', fn ($q) => $q->where('payment_method', ModemPay::METHOD)->confirmed())
            ->orWhereHas('payouts')
            ->pluck('id')
            ->all();
        $sums = FundPayouts::forIds($ids);

        $funds = Campaign::query()->whereKey($ids)->with(['owner:id,name,email', 'payouts' => fn ($q) => $q->latest('id')->with('recorder:id,name')])
            ->latest('id')->get()
            ->map(fn (Campaign $c) => [
                'fund' => ['id' => $c->id, 'title' => $c->title],
                'owner' => $c->owner ? ['id' => $c->owner->id, 'name' => $c->owner->name] : null,
                ...$sums[$c->id],
                'payouts' => $c->payouts->map(fn (Payout $p) => $this->present($p))->values(),
            ])
            ->values();

        return response()->json([
            'funds' => $funds,
            'totals' => [
                'collected_online' => round(array_sum(array_column($sums, 'collected_online')), 2),
                'paid_out' => round(array_sum(array_column($sums, 'paid_out')), 2),
                'balance' => round(array_sum(array_column($sums, 'balance')), 2),
            ],
            'simulated' => true,
        ]);
    }

    /** Record a (simulated) payout to the fund's owner. */
    public function store(Request $request, Campaign $campaign): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1', 'max:9999999999'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $payout = DB::transaction(function () use ($campaign, $data, $request) {
            // Lock the fund so two admins can't pay out the same balance twice.
            Campaign::query()->whereKey($campaign->id)->lockForUpdate()->first();
            $balance = FundPayouts::summary($campaign)['balance'];
            if (round((float) $data['amount'], 2) > $balance) {
                throw ValidationException::withMessages([
                    'amount' => 'You can pay out at most D'.number_format($balance, 2, '.', '').', the balance collected online.',
                ]);
            }

            $payout = $campaign->payouts()->make([
                'amount' => $data['amount'],
                'note' => $data['note'] ?? null,
                'simulated' => true, // test mode: no real transfer
            ]);
            $payout->recorder()->associate($request->user());
            $payout->save();

            return $payout;
        });

        return response()->json([
            'payout' => $this->present($payout->load('recorder:id,name')),
            ...FundPayouts::summary($campaign),
            'message' => 'Simulated payout recorded. No money was moved (test mode).',
        ], 201);
    }

    private function present(Payout $p): array
    {
        return [
            'id' => $p->id,
            'amount' => (float) $p->amount,
            'note' => $p->note,
            'simulated' => $p->simulated,
            'recorded_by' => $p->recorder?->name,
            'created_at' => $p->created_at,
        ];
    }
}
