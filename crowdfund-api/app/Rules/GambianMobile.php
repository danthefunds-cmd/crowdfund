<?php

namespace App\Rules;

use App\Support\GambianPhone;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Validates a 9-digit Gambian mobile number (87 / 83 / 86, with or without +220).
 * Old 7-digit numbers get a message pointing to the new format.
 *
 *   'phone' => ['nullable', 'string', new GambianMobile]
 *   'wave'  => ['nullable', 'string', new GambianMobile('Wave number')]
 */
class GambianMobile implements ValidationRule
{
    public function __construct(private readonly ?string $label = null) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || trim($value) === '') {
            return; // emptiness is handled by required / nullable
        }

        if ($problem = GambianPhone::problem($value)) {
            $fail($this->label ? "{$this->label}: {$problem}" : $problem);
        }
    }
}
