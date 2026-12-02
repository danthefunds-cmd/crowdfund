<?php

namespace App\Support;

use App\Models\Donation;
use App\Models\DonationStatusChange;
use App\Payments\ModemPay;
use App\Payments\PaymentMethods;

/** What each audience sees of a donation. */
class DonationView
{
    /** The donor's own view (My donations). */
    public static function forDonor(Donation $d): array
    {
        return [
            'id' => $d->id,
            'campaign' => $d->campaign ? ['id' => $d->campaign->id, 'title' => $d->campaign->title] : null,
            'donor_name' => $d->donor_name,
            'amount' => (float) $d->amount,
            'payment_method' => $d->payment_method,
            'payment_method_label' => self::methodLabel($d->payment_method),
            'recipient_number' => $d->recipient_number,
            'sender_number' => $d->sender_number,
            'transaction_id' => $d->transaction_id,
            'paid_at' => $d->paid_at,
            'has_screenshot' => $d->screenshot_path !== null,
            'status' => $d->status,
            'created_at' => $d->created_at,
            'reviewed_at' => $d->reviewed_at,
        ];
    }

    /**
     * For whoever checks the payment (fund owner or admin): everything needed
     * to find it in a wallet, plus the history of status changes.
     */
    public static function forReviewer(Donation $d): array
    {
        return [
            ...self::forDonor($d),
            'history' => $d->statusChanges->map(fn (DonationStatusChange $c) => [
                'from' => $c->from_status,
                'to' => $c->to_status,
                'actor' => $c->actor,
                'by' => $c->user?->name,
                'note' => $c->note,
                'at' => $c->created_at,
            ])->values(),
        ];
    }

    /** Relations forReviewer() reads; eager-load them to avoid one query per row. */
    public const REVIEWER_RELATIONS = ['campaign:id,title,user_id', 'statusChanges.user:id,name'];

    /** "Wave", "Modem Pay", ... for a donation's payment_method. */
    public static function methodLabel(?string $key): string
    {
        if ($key === ModemPay::METHOD) {
            return ModemPay::LABEL;
        }

        return ($key ? app(PaymentMethods::class)->find($key)?->label() : null) ?? '—';
    }
}
