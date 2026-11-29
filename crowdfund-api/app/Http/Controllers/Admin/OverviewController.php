<?php

namespace App\Http\Controllers\Admin;

use App\Enums\DonationStatus;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Report;
use App\Models\Tip;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class OverviewController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'total_users' => User::count(),
            'suspended_users' => User::whereNotNull('suspended_at')->count(),
            'total_funds' => Campaign::count(),
            'active_funds' => Campaign::withStatus(Campaign::STATUS_ACTIVE)->count(),
            'completed_funds' => Campaign::withStatus(Campaign::STATUS_COMPLETED)->count(),
            'pending_funds' => Campaign::withStatus(Campaign::STATUS_PENDING)->count(),
            'confirmed_donations_total' => (float) Donation::where('status', DonationStatus::Confirmed)->sum('amount'),
            'confirmed_donations_count' => Donation::where('status', DonationStatus::Confirmed)->count(),
            'pending_donations_count' => Donation::where('status', DonationStatus::Pending)->count(),
            'confirmed_tips_total' => (float) Tip::where('status', DonationStatus::Confirmed)->sum('amount'),
            'pending_tips_count' => Tip::where('status', DonationStatus::Pending)->count(),
            'open_reports' => Report::where('status', Report::OPEN)->count(),
        ]);
    }
}
