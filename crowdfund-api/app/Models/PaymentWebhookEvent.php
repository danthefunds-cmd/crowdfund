<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A webhook event already handled (see ModemPayWebhookController). */
class PaymentWebhookEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['provider', 'event_key', 'event', 'donation_id', 'outcome'];

    public function donation(): BelongsTo
    {
        return $this->belongsTo(Donation::class);
    }
}
