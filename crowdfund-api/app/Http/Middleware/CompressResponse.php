<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Gzips text responses (API JSON, HTML) over 1 KB when the browser accepts it.
 * Lists of funds shrink to a fraction of their size, which helps on slow links.
 */
class CompressResponse
{
    private const MIN_BYTES = 1024;

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if ($response instanceof BinaryFileResponse || $response instanceof StreamedResponse
            || $response->headers->has('Content-Encoding')
            || ! preg_match('/\bgzip\b/', (string) $request->headers->get('Accept-Encoding'))
            || ! preg_match('#^(application/json|text/)#', (string) $response->headers->get('Content-Type'))) {
            return $response;
        }

        $content = (string) $response->getContent();
        if (strlen($content) < self::MIN_BYTES) {
            return $response;
        }

        $response->setContent(gzencode($content, 6));
        $response->headers->set('Content-Encoding', 'gzip');
        $response->headers->set('Content-Length', (string) strlen((string) $response->getContent()));
        $response->setVary('Accept-Encoding', false);

        return $response;
    }
}
