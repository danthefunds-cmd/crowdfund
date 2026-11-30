<?php

namespace App\Console\Commands;

use App\Support\WebpImage;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use RuntimeException;

/**
 * php artisan images:webp photo.jpg out.webp --width=1200 --max-kb=100
 *
 * Converts one image to a small WebP, e.g. a new slideshow photo for
 * crowdfund-ui/src/assets/hero (make a -1200 and a -600 version).
 */
#[Signature('images:webp {source} {destination} {--width=1200 : Largest width in pixels} {--max-kb=100 : Aim for at most this many KB} {--keep-transparency}')]
#[Description('Convert an image to a compressed WebP')]
class WebpConvert extends Command
{
    public function handle(): int
    {
        try {
            $bytes = WebpImage::fromFile($this->argument('source'))
                ->webp((int) $this->option('width'), (int) $this->option('max-kb') * 1024, (bool) $this->option('keep-transparency'));
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        file_put_contents($this->argument('destination'), $bytes);
        $size = getimagesizefromstring($bytes);
        $this->info(sprintf('%s: %dx%d, %.1f KB', $this->argument('destination'), $size[0], $size[1], strlen($bytes) / 1024));

        return self::SUCCESS;
    }
}
