<?php

namespace App\Models;

use App\Enums\DonationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An optional tip to the platform, paid separately alongside a donation. */
class Tip extends Model
{
    protected $fillable = ['amount', 'method', 'transaction_id', 'status'];

    protected $attributes = [
        'status' => 'pending',
    ];

    protected $casts = [
        'amount' => 'float',
        'status' => DonationStatus::class,
        'reviewed_at' => 'datetime',
    ];

    public function donation(): BelongsTo
    {
        return $this->belongsTo(Donation::class);
    }
}
