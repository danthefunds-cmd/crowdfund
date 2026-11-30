<?php

/*
| Router for `php artisan serve` (Laravel uses this file instead of its own when it
| exists). It serves the built site, photos and uploads with:
|
|   - long cache headers: files with a content hash in their name (the built site in
|     /app/assets, uploaded fund photos) never change, so browsers and Cloudflare may
|     keep them for a year; everything else is checked again each time;
|   - gzip for text files (the .gz copies made by `npm run build`, or compressed on
|     the fly), which matters a lot over a slow tunnel;
|   - ETag / 304 Not Modified, so unchanged files are not sent again.
|
| Everything that is not a file goes to Laravel, exactly like the default router.
| On a real server (nginx, Apache, Caddy) configure the same rules there.
*/

$publicPath = getcwd();
$uri = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '');

if ($uri !== '/' && is_file($publicPath.$uri)) {
    return serveStatic($publicPath, $uri);
}

$formattedDateTime = date('D M j H:i:s Y');
$remoteAddress = $_SERVER['REMOTE_ADDR'].':'.$_SERVER['REMOTE_PORT'];
file_put_contents('php://stdout', "[$formattedDateTime] $remoteAddress [{$_SERVER['REQUEST_METHOD']}] URI: $uri\n");

require_once $publicPath.'/index.php';

/** @return bool false hands the request back to PHP's own file server */
function serveStatic(string $publicPath, string $uri): bool
{
    $file = realpath($publicPath.$uri);
    $allowedRoots = array_filter([realpath($publicPath), realpath($publicPath.'/../storage/app/public')]);
    $inside = $file !== false && array_filter($allowedRoots, fn ($root) => str_starts_with($file, $root.DIRECTORY_SEPARATOR));

    // Never hand out PHP source, dotfiles or anything outside public/ and the uploads folder.
    if (! $inside || str_ends_with($file, '.php') || str_contains($uri, '/.')) {
        http_response_code(404);

        return true;
    }

    $types = [
        'js' => 'text/javascript; charset=UTF-8', 'css' => 'text/css; charset=UTF-8',
        'html' => 'text/html; charset=UTF-8', 'json' => 'application/json', 'txt' => 'text/plain; charset=UTF-8',
        'svg' => 'image/svg+xml', 'webp' => 'image/webp', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
        'png' => 'image/png', 'gif' => 'image/gif', 'ico' => 'image/x-icon',
        'woff2' => 'font/woff2', 'woff' => 'font/woff',
    ];
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    if (! isset($types[$ext])) {
        return false;
    }
    $compressible = in_array($ext, ['js', 'css', 'html', 'json', 'txt', 'svg'], true);

    // Hashed build files and uploaded photos (random names, never overwritten) are safe to keep for a year.
    $forever = preg_match('#^/app/assets/#', $uri) || preg_match('#^/storage/(funds|screenshots)/#', $uri);
    header('Cache-Control: '.($forever ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate'));
    header('Content-Type: '.$types[$ext]);
    header('X-Content-Type-Options: nosniff');
    if ($compressible) {
        header('Vary: Accept-Encoding');
    }

    $mtime = filemtime($file);
    $etag = '"'.dechex($mtime).'-'.dechex(filesize($file)).'"';
    header('ETag: '.$etag);
    header('Last-Modified: '.gmdate('D, d M Y H:i:s', $mtime).' GMT');
    if (trim($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
        http_response_code(304);

        return true;
    }

    $body = null;
    if ($compressible && preg_match('/\bgzip\b/', $_SERVER['HTTP_ACCEPT_ENCODING'] ?? '')) {
        $gz = $file.'.gz';
        $body = is_file($gz) && filemtime($gz) >= $mtime
            ? file_get_contents($gz)
            : (filesize($file) <= 2_000_000 ? gzencode((string) file_get_contents($file), 6) : null);
        if ($body !== null) {
            header('Content-Encoding: gzip');
        }
    }
    $length = $body !== null ? strlen($body) : filesize($file);
    header('Content-Length: '.$length);

    if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') {
        $body !== null ? print ($body) : readfile($file);
    }

    return true;
}
