<?php

namespace App\Rules;

use App\Support\GambianPhone;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Validates a Gambian mobile number (9-digit 87 / 83 / 86, or 7-digit Gamcel 9),
 * optionally limited to some networks.
 *
 *   'phone'     => ['nullable', 'string', new GambianMobile]
 *   'afrimoney' => ['nullable', 'string', new GambianMobile('AfriMoney number', ['africell'])]
 */
class GambianMobile implements ValidationRule
{
    /** @param  list<string>|null  $networks  allowed networks; null = any accepted network */
    public function __construct(
        private readonly ?string $label = null,
        private readonly ?array $networks = null,
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || trim($value) === '') {
            return; // emptiness is handled by required / nullable
        }

        if ($problem = GambianPhone::problem($value, $this->networks)) {
            $fail($this->label ? "{$this->label}: {$problem}" : $problem);
        }
    }
}
