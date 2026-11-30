<?php

namespace App\Console\Commands;

use App\Models\Campaign;
use App\Support\FundImage;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * php artisan images:compress-funds
 *
 * Converts fund photos uploaded before photos were saved as small WebP files
 * (1200px + a 600px card version). Old files are kept unless
 * --delete-originals is given.
 */
#[Signature('images:compress-funds {--delete-originals : Remove each old file after it is converted}')]
#[Description('Convert older fund photos to small WebP files')]
class CompressFundImages extends Command
{
    public function handle(): int
    {
        $disk = Storage::disk('public');
        $done = 0;

        Campaign::query()->whereNotNull('image_path')->where('image_path', 'not like', '%.webp')->each(function (Campaign $c) use ($disk, &$done) {
            $old = $c->image_path;
            if (! $disk->exists($old)) {
                $this->warn("Fund {$c->id}: {$old} is missing, skipped.");

                return;
            }
            $oldSize = $disk->size($old);
            try {
                $new = FundImage::storeFromPath($disk->path($old));
            } catch (ValidationException $e) {
                $this->warn("Fund {$c->id}: ".$e->getMessage());

                return;
            }
            $c->forceFill(['image_path' => $new])->saveQuietly();
            if ($this->option('delete-originals')) {
                $disk->delete($old);
            }
            $this->line(sprintf('Fund %d: %s (%.0f KB) -> %s (%.0f KB) + card (%.0f KB)',
                $c->id, $old, $oldSize / 1024, $new, $disk->size($new) / 1024, $disk->size(FundImage::cardPath($new)) / 1024));
            $done++;
        });

        $this->info("Converted {$done} photo(s).");

        return self::SUCCESS;
    }
}
