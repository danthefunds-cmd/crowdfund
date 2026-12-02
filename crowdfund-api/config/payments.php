<?php

use App\Payments\Drivers\ManualTransfer;
use App\Payments\Drivers\Wave;

/*
|--------------------------------------------------------------------------
| Payment methods
|--------------------------------------------------------------------------
|
| Each method names a "driver" (a class in app/Payments/Drivers).
|
| Donors pay the fund owner's own number (saved on the owner's account), so
| there are no fundraiser numbers here. The numbers below are only the
| platform's own numbers for optional tips.
|
| - "manual": collects the donor's transaction ID and leaves the donation
|   Pending until the fund owner (or an admin) confirms it.
| - "wave": Wave's own driver. It works like "manual" today, and is where
|   Wave's API will be added later (see app/Payments/Drivers/Wave.php).
|
*/

return [

    'currency' => [
        'code' => 'GMD',
        'symbol' => 'D',
    ],

    /*
    | Modem Pay: optional "Pay online with Modem Pay", TEST MODE ONLY (see
    | app/Payments/ModemPay.php). It turns on only when MODEMPAY_SECRET_KEY is
    | a test key (sk_test_...). The webhook needs MODEMPAY_WEBHOOK_SECRET.
    */
    'modempay' => [
        'secret_key' => env('MODEMPAY_SECRET_KEY'),
        'public_key' => env('MODEMPAY_PUBLIC_KEY'),
        'webhook_secret' => env('MODEMPAY_WEBHOOK_SECRET'),
        'api_url' => env('MODEMPAY_API_URL', 'https://api.modempay.com/v1'),
        'min_amount' => 10, // Modem Pay's minimum, in GMD
        'timeout' => 15,
    ],

    'drivers' => [
        'manual' => ManualTransfer::class,
        'wave' => Wave::class,
    ],

    'methods' => [
        'wave' => [
            'label' => 'Wave',
            'driver' => 'wave',
            // No 'networks': Wave works with any accepted Gambian network.
            // Platform's own number for optional tips.
            'platform_number' => env('PLATFORM_WAVE'),
            'platform_account_name' => env('PLATFORM_WAVE_NAME', 'Crowdfund'),
        ],
        'afrimoney' => [
            'label' => 'AfriMoney',
            'driver' => 'manual',
            // AfriMoney runs on Africell, so owners need an 87 number.
            'networks' => ['africell'],
            // Platform's own number for optional tips.
            'platform_number' => env('PLATFORM_AFRIMONEY'),
            'platform_account_name' => env('PLATFORM_AFRIMONEY_NAME', 'Crowdfund'),
        ],
        'qmoney' => [
            'label' => 'QMoney',
            'driver' => 'manual',
            // QMoney runs on QCell, so owners need an 83 number.
            'networks' => ['qcell'],
            // Platform's own number for optional tips.
            'platform_number' => env('PLATFORM_QMONEY'),
            'platform_account_name' => env('PLATFORM_QMONEY_NAME', 'Crowdfund'),
        ],
    ],

];
