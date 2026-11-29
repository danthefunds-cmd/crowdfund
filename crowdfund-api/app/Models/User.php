<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

// is_admin and suspended_at are deliberately NOT fillable: only set directly by trusted code.
#[Fillable(['name', 'email', 'password', 'phone'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_admin' => 'boolean',
            'suspended_at' => 'datetime',
        ];
    }

    /** The user's own Wave / AfriMoney / QMoney numbers. */
    public function paymentNumbers(): HasMany
    {
        return $this->hasMany(UserPaymentNumber::class);
    }

    /** Funds this user started. */
    public function funds(): HasMany
    {
        return $this->hasMany(Campaign::class, 'user_id');
    }

    /** Donations this user made while logged in. */
    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class, 'user_id');
    }

    public function isSuspended(): bool
    {
        return $this->suspended_at !== null;
    }
}
