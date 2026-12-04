<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\Admin;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CampaignController;
use App\Http\Controllers\DonationController;
use App\Http\Controllers\IncomingDonationController;
use App\Http\Controllers\ModemPayWebhookController;
use App\Http\Controllers\OnlineDonationController;
use App\Http\Controllers\PaymentMethodController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\StatsController;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureNotSuspended;
use Illuminate\Support\Facades\Route;

// Logged in and not suspended.
$member = ['auth:sanctum', EnsureNotSuspended::class];

// Public (donating works for guests; a logged-in donor is linked to the donation)
Route::apiResource('campaigns', CampaignController::class)->only(['index', 'show']);
Route::post('campaigns/{campaign}/donations', [DonationController::class, 'store'])->middleware('throttle:donate');
Route::post('campaigns/{campaign}/donations/online', [OnlineDonationController::class, 'store'])->middleware('throttle:donate');
Route::get('payment-methods', [PaymentMethodController::class, 'index']);
Route::get('stats', StatsController::class);

// Modem Pay webhook (test mode): signed by Modem Pay, no login. See ModemPayWebhookController.
Route::post('webhooks/modempay', ModemPayWebhookController::class)->middleware('throttle:webhook');

// User accounts
Route::prefix('auth')->group(function () use ($member) {
    Route::post('register', [AuthController::class, 'register'])->middleware('throttle:register');
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:login');

    Route::middleware($member)->group(function () {
        Route::get('me', [AuthController::class, 'me']);
        Route::post('logout', [AuthController::class, 'logout']);
    });
});

// Logged-in users
Route::middleware($member)->group(function () {
    Route::post('campaigns', [CampaignController::class, 'store'])->middleware('throttle:create-fund');
    Route::post('campaigns/{campaign}/reports', [ReportController::class, 'store'])->middleware('throttle:report');

    Route::prefix('account')->group(function () {
        Route::get('/', [AccountController::class, 'show']);
        Route::get('funds', [AccountController::class, 'funds']);
        Route::put('profile', [AccountController::class, 'updateProfile']);
        Route::put('payment-numbers', [AccountController::class, 'updateNumbers']);

        // My donations (gifts I made while logged in)
        Route::get('donations', [DonationController::class, 'mine']);

        // Donations to my funds, waiting for me to confirm or reject
        Route::get('incoming-donations', [IncomingDonationController::class, 'index']);
        Route::post('incoming-donations/{donation}/confirm', [IncomingDonationController::class, 'confirm'])->middleware('throttle:review');
        Route::post('incoming-donations/{donation}/reject', [IncomingDonationController::class, 'reject'])->middleware('throttle:review');
    });

    // Payment screenshot: fund owner, admins and the donor only
    Route::get('donations/{donation}/screenshot', [DonationController::class, 'screenshot']);
});

// Admin
Route::prefix('admin')->group(function () use ($member) {
    Route::post('login', [Admin\AuthController::class, 'login'])->middleware('throttle:admin-login');

    Route::middleware([...$member, EnsureAdmin::class])->group(function () {
        Route::post('logout', [Admin\AuthController::class, 'logout']);

        Route::get('overview', Admin\OverviewController::class);

        Route::get('users', [Admin\UserController::class, 'index']);
        Route::get('users/{user}', [Admin\UserController::class, 'show']);
        Route::post('users/{user}/suspend', [Admin\UserController::class, 'suspend']);
        Route::post('users/{user}/unsuspend', [Admin\UserController::class, 'unsuspend']);

        Route::get('funds', [Admin\FundController::class, 'index']);
        Route::post('funds/{campaign}/approve', [Admin\FundController::class, 'approve']);
        Route::post('funds/{campaign}/hide', [Admin\FundController::class, 'hide']);
        Route::post('funds/{campaign}/show', [Admin\FundController::class, 'show']);

        Route::get('donations', [Admin\DonationController::class, 'index']);
        Route::post('donations/{donation}/confirm', [Admin\DonationController::class, 'confirm']);
        Route::post('donations/{donation}/reject', [Admin\DonationController::class, 'reject']);

        Route::get('tips', [Admin\TipController::class, 'index']);
        Route::post('tips/{tip}/confirm', [Admin\TipController::class, 'confirm']);
        Route::post('tips/{tip}/reject', [Admin\TipController::class, 'reject']);

        Route::get('reports', [Admin\ReportController::class, 'index']);
        Route::post('reports/{report}/hide-fund', [Admin\ReportController::class, 'hideFund']);
        Route::post('reports/{report}/dismiss', [Admin\ReportController::class, 'dismiss']);
        Route::post('campaigns/{campaign}/unhide', [Admin\ReportController::class, 'unhideFund']);

        // Online money paid out to fund owners (simulated in test mode)
        Route::get('payouts', [Admin\PayoutController::class, 'index']);
        Route::post('funds/{campaign}/payouts', [Admin\PayoutController::class, 'store']);
    });
});
