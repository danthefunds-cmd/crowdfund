<?php

namespace App\Models;

use App\Enums\DonationStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;

class Donation extends Model
{
    /** Who changed a status (stored in donation_status_changes.actor). */
    public const ACTOR_DONOR = 'donor';

    public const ACTOR_OWNER = 'owner';

    public const ACTOR_ADMIN = 'admin';

    public const ACTOR_SYSTEM = 'system';

    protected $fillable = [
        'donor_name', 'amount', 'payment_method', 'recipient_number',
        'sender_number', 'paid_at', 'screenshot_path', 'transaction_id', 'status',
    ];

    protected $attributes = [
        'status' => 'pending',
    ];

    protected $casts = [
        'amount' => 'float',
        'status' => DonationStatus::class,
        'paid_at' => 'datetime',
        'reviewed_at' => 'datetime',
    ];

    /**
     * Transaction IDs are compared without spaces and case, so "t12 ab" and
     * "T12AB" are the same payment.
     */
    public static function normalizeTransactionId(?string $id): string
    {
        return strtoupper((string) preg_replace('/\s+/u', '', (string) $id));
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    /** The donor's account, when they donated while logged in. */
    public function donor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** Who confirmed or rejected it (null for the system or older donations). */
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function tip(): HasOne
    {
        return $this->hasOne(Tip::class);
    }

    public function statusChanges(): HasMany
    {
        return $this->hasMany(DonationStatusChange::class)->orderBy('id');
    }

    /** Only confirmed donations count toward a campaign's total. */
    public function scopeConfirmed(Builder $query): void
    {
        $query->where('status', DonationStatus::Confirmed);
    }

    /** Pending donations to funds owned by $owner. */
    public function scopeToFundsOf(Builder $query, User $owner): void
    {
        $query->whereHas('campaign', fn ($q) => $q->where('user_id', $owner->id));
    }

    public function isPending(): bool
    {
        return $this->status === DonationStatus::Pending;
    }

    /** Write the first history line (null -> pending) for a donation just created. */
    public function logCreated(?User $by, string $actor = self::ACTOR_DONOR, ?string $note = null): void
    {
        $this->statusChanges()->create([
            'user_id' => $by?->id,
            'actor' => $actor,
            'from_status' => null,
            'to_status' => $this->status,
            'note' => $note,
        ]);
    }

    /**
     * Move a pending donation to Confirmed or Rejected, and log who did it.
     * Only a donation that is still pending moves, so two people (or a
     * person and a payment provider) can never both act on it.
     *
     * @return bool false when it was no longer pending
     */
    public function review(DonationStatus $to, ?User $by, string $actor, ?string $note = null): bool
    {
        $moved = DB::transaction(function () use ($to, $by, $actor, $note) {
            $updated = static::whereKey($this->id)
                ->where('status', DonationStatus::Pending)
                ->update(['status' => $to, 'reviewed_at' => now(), 'reviewed_by' => $by?->id]);

            if ($updated === 0) {
                return false;
            }

            $this->statusChanges()->create([
                'user_id' => $by?->id,
                'actor' => $actor,
                'from_status' => DonationStatus::Pending,
                'to_status' => $to,
                'note' => $note,
            ]);

            return true;
        });

        $this->refresh();

        return $moved;
    }
}
