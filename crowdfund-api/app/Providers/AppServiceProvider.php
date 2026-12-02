<?php

namespace App\Providers;

use App\Payments\ModemPay;
use App\Payments\PaymentMethods;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(PaymentMethods::class, fn () => new PaymentMethods(config('payments')));
        $this->app->singleton(ModemPay::class, fn () => new ModemPay(config('payments.modempay')));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Each action gets its own counter. (Plain "throttle:5,1" shares one
        // counter per IP across all routes, so donating could block logging in.)
        // Many mobile users in The Gambia share an IP, so IP-only limits are generous
        // and logins are limited per email address as well.
        $email = fn (Request $r) => strtolower((string) $r->input('email'));

        RateLimiter::for('login', fn (Request $r) => [
            Limit::perMinute(5)->by('login:'.$email($r).'|'.$r->ip()),
            Limit::perMinute(30)->by('login-ip:'.$r->ip()),
        ]);
        RateLimiter::for('admin-login', fn (Request $r) => [
            Limit::perMinute(5)->by('admin-login:'.$email($r).'|'.$r->ip()),
            Limit::perMinute(20)->by('admin-login-ip:'.$r->ip()),
        ]);
        RateLimiter::for('register', fn (Request $r) => Limit::perMinute(10)->by('register:'.$r->ip()));
        RateLimiter::for('donate', fn (Request $r) => Limit::perMinute(60)->by('donate:'.$r->ip()));
        RateLimiter::for('create-fund', fn (Request $r) => Limit::perMinute(10)->by('create-fund:'.($r->user()?->id ?? $r->ip())));
        RateLimiter::for('report', fn (Request $r) => Limit::perMinute(10)->by('report:'.($r->user()?->id ?? $r->ip())));
        RateLimiter::for('review', fn (Request $r) => Limit::perMinute(60)->by('review:'.($r->user()?->id ?? $r->ip())));
        // Modem Pay's webhook (signed); a generous cap that still stops floods.
        RateLimiter::for('webhook', fn (Request $r) => Limit::perMinute(300)->by('webhook:'.$r->ip()));
    }
}
