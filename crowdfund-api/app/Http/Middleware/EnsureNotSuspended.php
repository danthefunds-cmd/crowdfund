<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Blocks suspended users from every logged-in action (even with a token issued before suspension). */
class EnsureNotSuspended
{
    public const MESSAGE = 'This account has been suspended. Please contact the Crowdfund team.';

    public function handle(Request $request, Closure $next): Response
    {
        abort_if($request->user()?->isSuspended(), 403, self::MESSAGE);

        return $next($request);
    }
}
