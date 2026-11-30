<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class CompressResponseTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Route::get('/_test/big', fn () => response()->json(['items' => array_fill(0, 200, 'a fund title')]));
        Route::get('/_test/small', fn () => response()->json(['ok' => true]));
    }

    public function test_large_json_is_gzipped_when_the_browser_accepts_it(): void
    {
        $response = $this->get('/_test/big', ['Accept-Encoding' => 'gzip, deflate, br']);

        $response->assertHeader('Content-Encoding', 'gzip');
        $this->assertStringContainsString('Accept-Encoding', $response->headers->get('Vary'));
        $this->assertSame(array_fill(0, 200, 'a fund title'), json_decode(gzdecode($response->getContent()), true)['items']);
    }

    public function test_not_gzipped_without_accept_encoding_or_when_small(): void
    {
        $this->get('/_test/big')->assertHeaderMissing('Content-Encoding');
        $this->get('/_test/small', ['Accept-Encoding' => 'gzip'])->assertHeaderMissing('Content-Encoding');
    }
}
