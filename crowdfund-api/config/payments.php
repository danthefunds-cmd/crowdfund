<?php

/*
|--------------------------------------------------------------------------
| Payment methods
|--------------------------------------------------------------------------
|
| Each method names a "driver" (a class in app/Payments/Drivers).
|
| - "manual": shows the platform's number, collects the donor's transaction
|   ID and leaves the donation Pending for an admin to review.
| - "wave": Wave's own driver. It works like "manual" today, and is where
|   Wave's API will be added later (see app/Payments/Drivers/Wave.php).
|
*/

return [

    'currency' => [
        'code' => 'GMD',
        'symbol' => 'D',
    ],

    'drivers' => [
        'manual' => App\Payments\Drivers\ManualTransfer::class,
        'wave' => App\Payments\Drivers\Wave::class,
    ],

    'methods' => [
        'wave' => [
            'label' => 'Wave',
            'driver' => 'wave',
            'number' => env('PAYMENT_WAVE_NUMBER'),
            'account_name' => env('PAYMENT_WAVE_NAME'),
            // Platform's own number for optional tips (separate from the fundraiser number).
            'platform_number' => env('PLATFORM_WAVE'),
            'platform_account_name' => env('PLATFORM_WAVE_NAME', 'Crowdfund'),
        ],
        'afrimoney' => [
            'label' => 'AfriMoney',
            'driver' => 'manual',
            'number' => env('PAYMENT_AFRIMONEY_NUMBER'),
            'account_name' => env('PAYMENT_AFRIMONEY_NAME'),
            // Platform's own number for optional tips (separate from the fundraiser number).
            'platform_number' => env('PLATFORM_AFRIMONEY'),
            'platform_account_name' => env('PLATFORM_AFRIMONEY_NAME', 'Crowdfund'),
        ],
        'qmoney' => [
            'label' => 'QMoney',
            'driver' => 'manual',
            'number' => env('PAYMENT_QMONEY_NUMBER'),
            'account_name' => env('PAYMENT_QMONEY_NAME'),
            // Platform's own number for optional tips (separate from the fundraiser number).
            'platform_number' => env('PLATFORM_QMONEY'),
            'platform_account_name' => env('PLATFORM_QMONEY_NAME', 'Crowdfund'),
        ],
    ],

];
