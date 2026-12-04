<?php

namespace App\Payments;

use App\Models\Donation;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Modem Pay (https://docs.modempay.com), TEST MODE ONLY.
 *
 * The donor pays on Modem Pay's hosted checkout page. Modem Pay then calls our
 * webhook (POST /api/webhooks/modempay), signed with the webhook secret, and
 * the donation is confirmed only on a "charge.succeeded" event.
 *
 * Keys come from .env (MODEMPAY_SECRET_KEY, MODEMPAY_PUBLIC_KEY,
 * MODEMPAY_WEBHOOK_SECRET). Only sk_test_ keys are accepted: with a live key
 * the "Pay online" option stays off.
 */
class ModemPay
{
    public const METHOD = 'modempay';

    public const LABEL = 'Modem Pay';

    public function __construct(private readonly array $config) {}

    /** Online payments are on only with a test secret key. */
    public function enabled(): bool
    {
        return str_starts_with((string) ($this->config['secret_key'] ?? ''), 'sk_test_');
    }

    public function webhookConfigured(): bool
    {
        return filled($this->config['webhook_secret'] ?? null);
    }

    public function minAmount(): float
    {
        return (float) ($this->config['min_amount'] ?? 10);
    }

    /**
     * Create a payment intent for a donation (POST /v1/payments).
     *
     * @return array{payment_link: string, intent_secret: ?string}
     *
     * @throws RuntimeException when Modem Pay refuses or can't be reached
     */
    public function createPaymentIntent(Donation $donation, string $title, string $returnUrl, string $cancelUrl): array
    {
        if (! $this->enabled()) {
            throw new RuntimeException('Modem Pay is not set up with a test key.');
        }

        try {
            $response = $this->send($donation, $title, $returnUrl, $cancelUrl);
        } catch (ConnectionException $e) {
            // No answer at all (timeout, DNS, network down): same clean failure as a refusal.
            throw new RuntimeException('Modem Pay could not be reached: '.mb_substr($e->getMessage(), 0, 200), 0, $e);
        }

        $link = $response->json('data.payment_link');
        if (! $response->successful() || $response->json('status') === false || ! self::isCheckoutLink($link)) {
            // Modem Pay's own reason helps diagnose refusals; keys never appear in its replies, but strip them anyway.
            $reason = $response->json('message') ?? $response->json('error.message') ?? $response->json('error');
            $reason = is_string($reason) ? str_replace([(string) $this->config['secret_key'], (string) ($this->config['public_key'] ?? '')], '<key>', mb_substr($reason, 0, 300)) : null;

            throw new RuntimeException('Modem Pay did not create the payment (HTTP '.$response->status().')'.($reason ? ': '.$reason : '.'));
        }

        return ['payment_link' => $link, 'intent_secret' => $response->json('data.intent_secret')];
    }

    private function send(Donation $donation, string $title, string $returnUrl, string $cancelUrl): Response
    {
        return Http::baseUrl($this->config['api_url'])
            ->withToken($this->config['secret_key'])
            ->acceptJson()
            ->timeout((int) ($this->config['timeout'] ?? 15))
            ->post('/payments', [
                'data' => [
                    'amount' => (float) $donation->amount,
                    'currency' => config('payments.currency.code'),
                    'title' => mb_substr($title, 0, 100),
                    'description' => 'Donation #'.$donation->id,
                    'customer_name' => $donation->donor_name,
                    'metadata' => [
                        'donation_id' => $donation->id,
                        'reference' => $donation->online_reference,
                    ],
                    'return_url' => $returnUrl,
                    'cancel_url' => $cancelUrl,
                ],
            ]);
    }

    /**
     * The docs: the x-modem-signature header is the hex HMAC-SHA512 of the raw
     * request body, keyed with the webhook secret.
     */
    public function signatureIsValid(string $rawBody, string $signature): bool
    {
        if (! $this->webhookConfigured() || $signature === '') {
            return false;
        }

        $expected = hash_hmac('sha512', $rawBody, $this->config['webhook_secret']);

        return hash_equals($expected, strtolower(trim($signature)));
    }

    /**
     * Why a webhook signature didn't match, for the log. Only yes/no answers and
     * lengths: never the secret, the signature or the body.
     *
     * @return array<string, bool|int|string>
     */
    public function signatureDiagnosis(string $rawBody, string $signature): array
    {
        $secret = (string) ($this->config['webhook_secret'] ?? '');
        $sig = trim($signature);
        $bare = str_contains($sig, '=') && ! str_ends_with($sig, '=') ? substr($sig, strpos($sig, '=') + 1) : $sig; // "sha512=..." style
        $variants = [
            'hex_sha512' => hash_hmac('sha512', $rawBody, $secret),
            'base64_sha512' => base64_encode(hash_hmac('sha512', $rawBody, $secret, true)),
            'hex_sha256' => hash_hmac('sha256', $rawBody, $secret),
            'base64_sha256' => base64_encode(hash_hmac('sha256', $rawBody, $secret, true)),
        ];
        $out = [
            'header_present' => $sig !== '',
            'header_length' => strlen($sig),
            'header_is_hex' => $sig !== '' && ctype_xdigit($sig),
            'header_has_prefix' => $bare !== $sig,
            'body_length' => strlen($rawBody),
        ];
        foreach ($variants as $name => $expected) {
            $out["matches_{$name}"] = hash_equals(strtolower($expected), strtolower($bare)) || hash_equals($expected, $bare);
        }

        // The secret in other forms Modem Pay might use (hex-signature check only).
        $out['secret_is_hex'] = $secret !== '' && ctype_xdigit($secret);
        $secrets = [
            'secret_hex_decoded' => ctype_xdigit($secret) && strlen($secret) % 2 === 0 ? hex2bin($secret) : null,
            'secret_base64_decoded' => base64_decode($secret, true) ?: null,
            'secret_without_2_char_prefix' => substr($secret, 2),
            'secret_trimmed' => trim($secret),
        ];
        foreach ($secrets as $name => $alt) {
            $out["matches_{$name}"] = $alt !== null && $alt !== $secret && hash_equals(hash_hmac('sha512', $rawBody, $alt), strtolower($bare));
        }

        return $out;
    }

    /** Only send donors to Modem Pay's own https checkout. */
    private static function isCheckoutLink(mixed $url): bool
    {
        if (! is_string($url) || ! str_starts_with($url, 'https://')) {
            return false;
        }
        $host = (string) parse_url($url, PHP_URL_HOST);

        return $host === 'modempay.com' || str_ends_with($host, '.modempay.com');
    }
}
