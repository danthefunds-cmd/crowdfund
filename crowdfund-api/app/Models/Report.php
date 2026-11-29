<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A user's report that a fund may be a scam, fake or inappropriate. */
class Report extends Model
{
    public const REASONS = [
        'scam' => 'Scam',
        'fake_story' => 'Fake story',
        'inappropriate' => 'Inappropriate',
        'other' => 'Other',
    ];

    public const OPEN = 'open';
    public const DISMISSED = 'dismissed';
    public const FUND_HIDDEN = 'fund_hidden';

    protected $fillable = ['reason', 'note'];

    protected $attributes = [
        'status' => self::OPEN,
    ];

    protected $casts = [
        'reviewed_at' => 'datetime',
    ];

    public function fund(): BelongsTo
    {
        return $this->belongsTo(Campaign::class, 'fund_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
