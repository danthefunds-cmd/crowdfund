<?php

namespace App\Models;

use App\Enums\DonationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One line of a donation's history. Written by Donation, never updated. */
class DonationStatusChange extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'actor', 'from_status', 'to_status', 'note'];

    protected $casts = [
        'from_status' => DonationStatus::class,
        'to_status' => DonationStatus::class,
        'created_at' => 'datetime',
    ];

    public function donation(): BelongsTo
    {
        return $this->belongsTo(Donation::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
