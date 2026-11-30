<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Saves a fund photo as two small WebP files on the public disk:
 *
 *   funds/<uuid>.webp      up to 1200px wide, for the fund page
 *   funds/<uuid>-600.webp  up to 600px wide, for fund cards
 *
 * The full one aims for under 100 KB and the card one for under 60 KB. File names are never reused, so browsers and
 * Cloudflare may cache them forever.
 */
class FundImage
{
    public const FULL_WIDTH = 1200;

    public const CARD_WIDTH = 600;

    public const MAX_BYTES = 97 * 1024;

    public const CARD_MAX_BYTES = 60 * 1024;

    public static function store(UploadedFile $file): string
    {
        return self::storeFromPath((string) $file->getRealPath(), 'image');
    }

    /** @return string the full-size path; the card path is cardPath() of it */
    public static function storeFromPath(string $source, string $field = 'image'): string
    {
        try {
            $image = WebpImage::fromFile($source);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages([$field => $e->getMessage()]);
        }

        $path = 'funds/'.Str::uuid().'.webp';
        $disk = Storage::disk('public');
        $disk->put($path, $image->webp(self::FULL_WIDTH, self::MAX_BYTES));
        $disk->put(self::cardPath($path), $image->webp(self::CARD_WIDTH, self::CARD_MAX_BYTES));

        return $path;
    }

    /** The card-size version of a stored photo, or null for older photos saved without one. */
    public static function cardPath(?string $path): ?string
    {
        return $path && str_ends_with($path, '.webp')
            ? substr($path, 0, -5).'-'.self::CARD_WIDTH.'.webp'
            : null;
    }
}
