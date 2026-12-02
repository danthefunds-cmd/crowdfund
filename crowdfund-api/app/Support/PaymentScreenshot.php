<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * A donor's optional screenshot of their payment, saved as a small WebP on
 * the private disk (storage/app/private/screenshots). It can show wallet
 * numbers and balances, so it is never public: only the fund owner, admins
 * and the donor can open it, through the API.
 */
class PaymentScreenshot
{
    public const DISK = 'local';

    public const MAX_WIDTH = 1080; // a phone screenshot's own width; keeps the text readable

    public const MAX_BYTES = 150 * 1024;

    public static function store(UploadedFile $file): string
    {
        try {
            $bytes = WebpImage::fromFile((string) $file->getRealPath())->webp(self::MAX_WIDTH, self::MAX_BYTES);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['screenshot' => $e->getMessage()]);
        }

        $path = 'screenshots/'.Str::uuid().'.webp';
        Storage::disk(self::DISK)->put($path, $bytes);

        return $path;
    }

    public static function delete(?string $path): void
    {
        if ($path) {
            Storage::disk(self::DISK)->delete($path);
        }
    }
}
