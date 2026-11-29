<?php

namespace App\Payments;

use App\Support\GambianPhone;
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

    /**
     * From a user's saved numbers (['wave' => '+220 871 234 567', ...]), keep
     * those donors can use: configured methods, valid numbers, right network.
     *
     * @param  iterable<string, string>  $saved
     * @return array<string, string>
     */
    public function usableNumbers(iterable $saved): array
    {
        $usable = [];
        foreach ($saved as $key => $number) {
            $method = $this->methods[$key] ?? null;
            if ($method && GambianPhone::isCurrent($number, $method->networks())) {
                $usable[$key] = $number;
            }
        }

        return $usable;
    }

    /** Why a saved number can't be used with this method (a message), or null when it can. */
    public function numberProblem(string $key, ?string $number): ?string
    {
        return $number === null ? null : GambianPhone::problem($number, $this->get($key)->networks());
    }

    public function find(?string $key): ?PaymentMethod
    {
        return $key === null ? null : ($this->methods[$key] ?? null);
    }
}
