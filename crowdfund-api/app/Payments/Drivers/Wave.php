<?php

namespace App\Payments\Drivers;

use App\Enums\DonationStatus;
use App\Models\Donation;
use App\Models\Tip;

/**
 * Wave.
 *
 * For now this works exactly like the other manual methods: the donor sends
 * money to the fund owner's Wave number, types in the transaction ID, and the fund
 * owner (or an admin) confirms it after seeing it in their wallet.
 *
 * This class is where Wave's API goes later. When you have API access:
 *   1. Put the API key in .env (e.g. WAVE_API_KEY) and read it in config/payments.php.
 *   2. In verify() / verifyTip(), look up the transaction ID with Wave's API and
 *      return DonationStatus::Confirmed when the amount and receiver match,
 *      DonationStatus::Rejected when it doesn't exist, or Pending if Wave
 *      can't answer right now (the owner can still review it).
 *      Donations go to $donation->recipient_number (the fund owner's number),
 *      tips to $this->config['platform_number'].
 * Nothing else in the app needs to change.
 */
class Wave extends ManualTransfer
{
    public function verify(Donation $donation): DonationStatus
    {
        // TODO: check the donation with Wave's API.
        return DonationStatus::Pending;
    }

    public function verifyTip(Tip $tip): DonationStatus
    {
        // TODO: check the tip with Wave's API.
        return DonationStatus::Pending;
    }
}
