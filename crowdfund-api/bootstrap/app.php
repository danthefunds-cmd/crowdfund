<?php

use App\Http\Middleware\CompressResponse;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // A local tunnel (e.g. cloudflared) or reverse proxy connects from this machine. Trust its
        // X-Forwarded-* headers so Laravel sees each visitor's real IP (used by the rate limits)
        // and the https scheme.
        $middleware->trustProxies(at: ['127.0.0.1', '::1']);

        // Gzip JSON and HTML responses; matters over a slow tunnel.
        $middleware->append(CompressResponse::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
