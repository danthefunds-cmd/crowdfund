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
     * The platform's own number/name for an optional tip. (Donations go to
     * the fund owner's own number, which comes from their account.)
     */
    public function publicDetails(): array;

    /**
     * Mobile networks whose numbers this method works with, e.g. ['africell']
     * for AfriMoney; null when any accepted Gambian network works (Wave).
     *
     * @return list<string>|null
     */
    public function networks(): ?array;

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
