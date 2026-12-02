<?php

use App\Http\Controllers\OnlineDonationController;
use Illuminate\Support\Facades\Route;

/*
| The React site, built by `npm run build` in crowdfund-ui into public/app.
| Serving it from here puts the site and the API (/api) on one address, so a
| single tunnel or domain covers both. The site uses hash URLs (#/fund/12),
| so "/" is the only page route needed; its files load from /app/assets.
*/
Route::get('/', function () {
    $index = public_path('app/index.html');

    abort_unless(is_file($index), 503, 'The site has not been built yet. Run "npm run build" in crowdfund-ui.');

    return response()->file($index, [
        'Content-Type' => 'text/html; charset=UTF-8',
        // Always check for a new build; the files it loads have hashed names and can be cached.
        'Cache-Control' => 'no-cache',
    ]);
});

// Modem Pay sends the donor back here after checkout; this only redirects to the fund page.
Route::get('payments/modempay/{result}/{donation}', [OnlineDonationController::class, 'returned'])
    ->whereIn('result', ['done', 'cancelled'])
    ->whereNumber('donation');
