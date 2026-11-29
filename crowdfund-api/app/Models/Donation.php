<?php

namespace App\Models;

use App\Enums\DonationStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Donation extends Model
{
    protected $fillable = ['donor_name', 'amount', 'payment_method', 'recipient_number', 'transaction_id', 'status'];

    protected $attributes = [
        'status' => 'pending',
    ];

    protected $casts = [
        'amount' => 'float',
        'status' => DonationStatus::class,
        'reviewed_at' => 'datetime',
    ];

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    /** The donor's account, when they donated while logged in. */
    public function donor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function tip(): HasOne
    {
        return $this->hasOne(Tip::class);
    }

    /** Only confirmed donations count toward a campaign's total. */
    public function scopeConfirmed(Builder $query): void
    {
        $query->where('status', DonationStatus::Confirmed);
    }
}
