<?php

namespace App\Payments;

use InvalidArgumentException;

/** Builds the configured payment methods from config/payments.php. */
class PaymentMethods
{
    /** @var array<string, PaymentMethod> */
    private array $methods = [];

    public function __construct(array $config)
    {
        foreach ($config['methods'] as $key => $methodConfig) {
            $driver = $config['drivers'][$methodConfig['driver']]
                ?? throw new InvalidArgumentException("Unknown payment driver [{$methodConfig['driver']}] for [{$key}].");

            $this->methods[$key] = new $driver($key, $methodConfig);
        }
    }

    /** @return array<string, PaymentMethod> */
    public function all(): array
    {
        return $this->methods;
    }

    /** @return list<string> */
    public function keys(): array
    {
        return array_keys($this->methods);
    }

    public function get(string $key): PaymentMethod
    {
        return $this->methods[$key]
            ?? throw new InvalidArgumentException("Unknown payment method [{$key}].");
    }

    public function find(?string $key): ?PaymentMethod
    {
        return $key === null ? null : ($this->methods[$key] ?? null);
    }
}
