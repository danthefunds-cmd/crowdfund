<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One of a user's own mobile-money numbers (e.g. their Wave number). */
class UserPaymentNumber extends Model
{
    protected $fillable = ['method', 'number'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
