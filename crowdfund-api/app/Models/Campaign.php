<?php

namespace App\Models;

use App\Enums\DonationStatus;
use App\Payments\PaymentMethods;
use App\Support\FundImage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class Campaign extends Model
{
    public const STATUS_PENDING = 'pending';     // waiting for admin approval

    public const STATUS_ACTIVE = 'active';       // live, still raising

    public const STATUS_COMPLETED = 'completed'; // live, confirmed donations reached the goal

    public const STATUS_HIDDEN = 'hidden';       // hidden by an admin

    /** Fund categories. Keep in sync with CATEGORIES in crowdfund-ui/src/site.js. */
    public const CATEGORIES = [
        'medical' => 'Medical',
        'education' => 'Education',
        'emergency' => 'Emergency',
        'community' => 'Community',
        'farming' => 'Farming',
        'funeral' => 'Funeral & memorial',
        'business' => 'Small business',
        'other' => 'Other',
    ];

    protected $fillable = ['title', 'category', 'organizer_name', 'description', 'goal_amount', 'image_path'];

    protected $casts = [
        'goal_amount' => 'float',
        'hidden_at' => 'datetime',
        'approved_at' => 'datetime',
    ];

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class);
    }

    /** Online money paid out to the owner (simulated in test mode). */
    public function payouts(): HasMany
    {
        return $this->hasMany(Payout::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(Report::class, 'fund_id');
    }

    /** Funds the public can see: approved and not hidden. */
    public function scopeVisible(Builder $query): void
    {
        $query->whereNotNull('approved_at')->whereNull('hidden_at');
    }

    /** SQL for the confirmed total raised by a fund (used in status filters). */
    public static function raisedSql(): string
    {
        return "(select coalesce(sum(d.amount), 0) from donations d where d.campaign_id = campaigns.id and d.status = '"
            .DonationStatus::Confirmed->value."')";
    }

    /** Filter by one of the STATUS_* values (same priority as status()). */
    public function scopeWithStatus(Builder $query, string $status): void
    {
        match ($status) {
            self::STATUS_HIDDEN => $query->whereNotNull('hidden_at'),
            self::STATUS_PENDING => $query->whereNull('hidden_at')->whereNull('approved_at'),
            self::STATUS_COMPLETED => $query->visible()->whereRaw(self::raisedSql().' >= campaigns.goal_amount'),
            self::STATUS_ACTIVE => $query->visible()->whereRaw(self::raisedSql().' < campaigns.goal_amount'),
            default => null,
        };
    }

    public function isHidden(): bool
    {
        return $this->hidden_at !== null;
    }

    public function isApproved(): bool
    {
        return $this->approved_at !== null;
    }

    public function isPublic(): bool
    {
        return $this->isApproved() && ! $this->isHidden();
    }

    /** Needs raised_amount loaded (withSum/loadSum) to tell active from completed. */
    public function status(): string
    {
        return match (true) {
            $this->isHidden() => self::STATUS_HIDDEN,
            ! $this->isApproved() => self::STATUS_PENDING,
            (float) ($this->raised_amount ?? 0) >= (float) $this->goal_amount => self::STATUS_COMPLETED,
            default => self::STATUS_ACTIVE,
        };
    }

    /**
     * The owner's own numbers that donors pay into, keyed by method, e.g.
     * ['wave' => '+220 871 234 567']. Only configured methods, accepted
     * numbers and the right network for each method (e.g. 87 for AfriMoney)
     * are included, so a fund offers exactly the methods donors can use.
     *
     * @return array<string, string>
     */
    public function donationNumbers(PaymentMethods $methods): array
    {
        return $methods->usableNumbers($this->owner?->paymentNumbers->pluck('number', 'method') ?? []);
    }

    public function imageUrl(): ?string
    {
        return $this->image_path ? Storage::disk('public')->url($this->image_path) : null;
    }

    /** The 600px version for fund cards; falls back to the full photo for older uploads. */
    public function cardImageUrl(): ?string
    {
        $card = FundImage::cardPath($this->image_path);

        return $card ? Storage::disk('public')->url($card) : $this->imageUrl();
    }

    /** Adds raised_amount (confirmed) and donations_count (confirmed) to a query. */
    public function scopeWithTotals(Builder $query): void
    {
        $query
            ->withSum(['donations as raised_amount' => fn ($q) => $q->confirmed()], 'amount')
            ->withCount(['donations' => fn ($q) => $q->confirmed()]);
    }

    public function loadTotals(): static
    {
        return $this
            ->loadSum(['donations as raised_amount' => fn ($q) => $q->confirmed()], 'amount')
            ->loadCount(['donations' => fn ($q) => $q->confirmed()]);
    }
}
