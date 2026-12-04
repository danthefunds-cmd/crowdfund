<?php

namespace App\Support;

use App\Enums\DonationStatus;
use App\Models\Campaign;
use App\Payments\ModemPay;
use Illuminate\Support\Facades\DB;

/**
 * A fund's online money: collected (confirmed Modem Pay donations), paid out
 * to the owner (recorded payouts) and the balance still owed. Wallet
 * transfers go straight to the owner, so they are never part of this.
 */
class FundPayouts
{
    /** @return array{collected_online: float, paid_out: float, balance: float} */
    public static function summary(Campaign $campaign): array
    {
        return self::forIds([$campaign->id])[$campaign->id];
    }

    /**
     * @param  list<int>  $ids
     * @return array<int, array{collected_online: float, paid_out: float, balance: float}>
     */
    public static function forIds(array $ids): array
    {
        $collected = DB::table('donations')
            ->whereIn('campaign_id', $ids)
            ->where('payment_method', ModemPay::METHOD)
            ->where('status', DonationStatus::Confirmed->value)
            ->groupBy('campaign_id')
            ->pluck(DB::raw('SUM(amount)'), 'campaign_id');
        $paid = DB::table('payouts')->whereIn('campaign_id', $ids)->groupBy('campaign_id')->pluck(DB::raw('SUM(amount)'), 'campaign_id');

        $out = [];
        foreach ($ids as $id) {
            $c = round((float) ($collected[$id] ?? 0), 2);
            $p = round((float) ($paid[$id] ?? 0), 2);
            $out[$id] = ['collected_online' => $c, 'paid_out' => $p, 'balance' => round($c - $p, 2)];
        }

        return $out;
    }
}
