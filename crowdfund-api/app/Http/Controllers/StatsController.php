<?php

namespace App\Http\Controllers;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Models\Donation;
use Illuminate\Http\JsonResponse;

/**
 * Public site totals for the homepage stats band. Counts only funds the
 * public can see (approved, not hidden) and only confirmed donations.
 */
class StatsController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $confirmed = Donation::query()
            ->where('status', DonationStatus::Confirmed)
            ->whereHas('campaign', fn ($q) => $q->visible());

        return response()->json([
            'raised_total' => (float) (clone $confirmed)->sum('amount'),
            'donations_count' => (clone $confirmed)->count(),
            'active_funds' => Campaign::withStatus(Campaign::STATUS_ACTIVE)->count(),
            'goals_reached' => Campaign::withStatus(Campaign::STATUS_COMPLETED)->count(),
        ]);
    }
}
