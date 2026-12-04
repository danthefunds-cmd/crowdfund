<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Money collected online for a fund, paid out to its owner (simulated in test mode). */
class Payout extends Model
{
    protected $fillable = ['amount', 'note', 'simulated'];

    protected $casts = [
        'amount' => 'float',
        'simulated' => 'boolean',
    ];

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
