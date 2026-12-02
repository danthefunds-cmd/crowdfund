<?php

namespace App\Payments\Drivers;

use App\Enums\DonationStatus;
use App\Models\Donation;
use App\Models\Tip;
use App\Payments\PaymentMethod;

/**
 * Donor sends money to the fund owner's number themselves and types in the
 * transaction ID. The fund owner (or an admin) checks their wallet and confirms.
 */
class ManualTransfer implements PaymentMethod
{
    public function __construct(
        protected readonly string $key,
        protected readonly array $config,
    ) {}

    public function key(): string
    {
        return $this->key;
    }

    public function label(): string
    {
        return $this->config['label'];
    }

    public function publicDetails(): array
    {
        return [
            'tip_number' => $this->acceptsTips() ? $this->config['platform_number'] : null,
            'tip_account_name' => $this->acceptsTips() ? ($this->config['platform_account_name'] ?? null) : null,
        ];
    }

    public function networks(): ?array
    {
        return $this->config['networks'] ?? null;
    }

    public function acceptsTips(): bool
    {
        return filled($this->config['platform_number'] ?? null);
    }

    public function verify(Donation $donation): DonationStatus
    {
        return DonationStatus::Pending;
    }

    public function verifyTip(Tip $tip): DonationStatus
    {
        return DonationStatus::Pending;
    }
}
