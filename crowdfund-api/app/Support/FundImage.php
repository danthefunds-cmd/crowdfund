<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Saves an uploaded fund photo. The image is decoded and re-encoded as JPEG,
 * which strips metadata (e.g. GPS location from phone cameras) and guarantees
 * that only real image data is stored. Large images are scaled down.
 */
class FundImage
{
    private const MAX_WIDTH = 1600;

    public static function store(UploadedFile $file): string
    {
        $source = @imagecreatefromstring((string) file_get_contents($file->getRealPath()));
        if ($source === false) {
            throw ValidationException::withMessages(['image' => 'That file could not be read as an image.']);
        }

        $width = imagesx($source);
        $height = imagesy($source);
        if ($width > self::MAX_WIDTH) {
            $scaled = imagescale($source, self::MAX_WIDTH, (int) round($height * self::MAX_WIDTH / $width));
            imagedestroy($source);
            $source = $scaled;
        }

        // Flatten transparency onto white so PNGs don't turn black.
        $canvas = imagecreatetruecolor(imagesx($source), imagesy($source));
        imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
        imagecopy($canvas, $source, 0, 0, 0, 0, imagesx($source), imagesy($source));
        imagedestroy($source);

        ob_start();
        imagejpeg($canvas, null, 85);
        $jpeg = ob_get_clean();
        imagedestroy($canvas);

        $path = 'funds/'.Str::uuid().'.jpg';
        Storage::disk('public')->put($path, $jpeg);

        return $path;
    }
}
