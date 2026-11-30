<?php

namespace Tests\Unit;

use App\Support\FundImage;
use App\Support\WebpImage;
use PHPUnit\Framework\TestCase;
use RuntimeException;

class WebpImageTest extends TestCase
{
    private array $files = [];

    protected function tearDown(): void
    {
        array_map('unlink', array_filter($this->files, 'is_file'));
        parent::tearDown();
    }

    private function photo(int $w, int $h): string
    {
        $img = imagecreatetruecolor($w, $h);
        mt_srand(1);
        for ($y = 0; $y < $h; $y += 4) {
            imagefilledrectangle($img, 0, $y, $w, $y + 3, imagecolorallocate($img, 40 + $y % 200, 120, 200 - $y % 150));
        }
        for ($i = 0; $i < 800; $i++) {
            imagefilledellipse($img, mt_rand(0, $w), mt_rand(0, $h), mt_rand(20, 200), mt_rand(20, 200), imagecolorallocate($img, mt_rand(0, 255), mt_rand(0, 255), mt_rand(0, 255)));
        }
        $path = $this->files[] = tempnam(sys_get_temp_dir(), 'img').'.jpg';
        imagejpeg($img, $path, 92);

        return $path;
    }

    public function test_large_photo_is_scaled_to_the_width_and_fits_the_budget(): void
    {
        $image = WebpImage::fromFile($this->photo(3000, 2000));

        foreach ([[FundImage::FULL_WIDTH, FundImage::MAX_BYTES], [FundImage::CARD_WIDTH, FundImage::CARD_MAX_BYTES]] as [$width, $budget]) {
            $bytes = $image->webp($width, $budget);
            $size = getimagesizefromstring($bytes);

            $this->assertSame(IMAGETYPE_WEBP, $size[2]);
            $this->assertSame($width, $size[0]);
            $this->assertLessThanOrEqual($budget, strlen($bytes));
        }
    }

    public function test_small_photo_is_not_enlarged(): void
    {
        $bytes = WebpImage::fromFile($this->photo(400, 300))->webp(1200, 100 * 1024);

        $this->assertSame(400, getimagesizefromstring($bytes)[0]);
    }

    public function test_something_that_is_not_an_image_is_rejected(): void
    {
        $path = $this->files[] = tempnam(sys_get_temp_dir(), 'img');
        file_put_contents($path, '<?php echo "not an image";');

        $this->expectException(RuntimeException::class);
        WebpImage::fromFile($path);
    }

    public function test_card_path_sits_next_to_the_full_photo(): void
    {
        $this->assertSame('funds/abc-600.webp', FundImage::cardPath('funds/abc.webp'));
        $this->assertNull(FundImage::cardPath('funds/old.jpg'));
        $this->assertNull(FundImage::cardPath(null));
    }
}
