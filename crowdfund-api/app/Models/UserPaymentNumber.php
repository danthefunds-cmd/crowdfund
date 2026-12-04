<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One of a user's own payout numbers (e.g. their Wave number): online money is paid out to it, and it is the
 * number shown under "Other ways to pay" for donors who send money directly. */
class UserPaymentNumber extends Model
{
    protected $fillable = ['method', 'number'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
