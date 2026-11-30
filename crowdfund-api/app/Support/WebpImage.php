<?php

namespace App\Support;

use GdImage;
use RuntimeException;

/**
 * Turns any JPEG, PNG or WebP into a small WebP: scaled to a maximum width and
 * re-encoded at lower quality until it fits a byte budget. Decoding and
 * re-encoding also strips metadata (e.g. GPS location from phone cameras) and
 * guarantees only real image data is kept.
 */
class WebpImage
{
    /** Refuse images that would need huge amounts of memory to decode. */
    public const MAX_PIXELS = 40_000_000;

    private const QUALITIES = [82, 76, 70, 64, 58, 52, 46, 40];

    private function __construct(private GdImage $image) {}

    /** @throws RuntimeException when the bytes are not a readable image */
    public static function fromFile(string $path): self
    {
        $info = @getimagesize($path);
        if ($info === false || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw new RuntimeException('That file could not be read as a JPEG, PNG or WebP image.');
        }
        if ($info[0] * $info[1] > self::MAX_PIXELS) {
            throw new RuntimeException('That picture is too large. Use one under 40 megapixels.');
        }

        $image = @imagecreatefromstring((string) file_get_contents($path));
        if ($image === false) {
            throw new RuntimeException('That file could not be read as an image.');
        }

        return new self(self::upright($image, $path, $info[2]));
    }

    public function width(): int
    {
        return imagesx($this->image);
    }

    /**
     * WebP bytes no wider than $maxWidth and, where possible, no bigger than
     * $maxBytes. Lowers the quality first, then the size.
     */
    public function webp(int $maxWidth, int $maxBytes, bool $keepTransparency = false): string
    {
        $width = min($maxWidth, $this->width());

        while (true) {
            $canvas = $this->scaled($width, $keepTransparency);
            foreach (self::QUALITIES as $quality) {
                ob_start();
                imagewebp($canvas, null, $quality);
                $bytes = (string) ob_get_clean();
                if (strlen($bytes) <= $maxBytes) {
                    return $bytes;
                }
            }
            if ($width <= 320) {
                return $bytes; // already tiny; give up on the budget rather than ruin the picture
            }
            $width = (int) round($width * 0.85);
        }
    }

    private function scaled(int $width, bool $keepTransparency): GdImage
    {
        $height = max(1, (int) round(imagesy($this->image) * $width / $this->width()));
        $canvas = imagecreatetruecolor($width, $height);

        if ($keepTransparency) {
            imagealphablending($canvas, false);
            imagesavealpha($canvas, true);
            imagefill($canvas, 0, 0, imagecolorallocatealpha($canvas, 0, 0, 0, 127));
        } else {
            // Photos: flatten any transparency onto white so it doesn't turn black.
            imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
        }

        imagecopyresampled($canvas, $this->image, 0, 0, 0, 0, $width, $height, $this->width(), imagesy($this->image));

        return $canvas;
    }

    /** Phone photos are often stored sideways with an EXIF "rotate me" flag; apply it. */
    private static function upright(GdImage $image, string $path, int $type): GdImage
    {
        if ($type !== IMAGETYPE_JPEG || ! function_exists('exif_read_data')) {
            return $image;
        }
        $orientation = (int) (@exif_read_data($path)['Orientation'] ?? 1);

        if (in_array($orientation, [2, 4, 5, 7], true)) {
            imageflip($image, IMG_FLIP_HORIZONTAL);
        }
        $angle = match ($orientation) {
            3, 4 => 180,
            5, 6 => 270, // imagerotate turns counter-clockwise
            7, 8 => 90,
            default => 0,
        };

        return $angle ? imagerotate($image, $angle, 0) : $image;
    }
}
