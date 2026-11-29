<?php

namespace App\Payments;

use App\Enums\DonationStatus;
use App\Models\Donation;
use App\Models\Tip;

/**
 * One way of paying (Wave, AfriMoney, ...). Every driver implements this,
 * so the rest of the app never needs to know how a payment is checked.
 */
interface PaymentMethod
{
    /** Short id stored on donations, e.g. "wave". */
    public function key(): string;

    /** Name shown to donors, e.g. "Wave". */
    public function label(): string;

    /**
     * What the donor needs to see to pay: the fundraiser number/name for the
     * donation, and the platform's own number/name for an optional tip.
     */
    public function publicDetails(): array;

    /** Whether this method can take tips (a platform number is configured). */
    public function acceptsTips(): bool;

    /**
     * Called right after a donation is recorded. Return Pending for manual
     * review, or Confirmed/Rejected if the driver can check it itself.
     */
    public function verify(Donation $donation): DonationStatus;

    /** Same as verify(), for a tip sent to the platform's number. */
    public function verifyTip(Tip $tip): DonationStatus;
}
