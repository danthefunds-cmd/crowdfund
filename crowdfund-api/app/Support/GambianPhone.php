<?php

namespace App\Support;

/**
 * Gambian mobile numbers, 9 digits since PURA's migration of 4 September 2026:
 * 87 (Africell), 83 (QCell) or 86 (Comium) + 7 digits, optionally with the
 * +220 / 00220 / 220 country code. Spaces, dashes, dots and brackets are ignored.
 *
 * Stored and shown as "+220 871 234 567".
 *
 * Keep in sync with gambianMobile() in crowdfund-ui/src/lib.js.
 */
class GambianPhone
{
    public const PREFIXES = ['87' => 'Africell', '83' => 'QCell', '86' => 'Comium'];

    public const OLD_NUMBER_MESSAGE = 'Use the new 9-digit number, e.g. 87 XXX XXXX';

    public const WRONG_PREFIX_MESSAGE = 'Gambian mobile numbers start with 87 (Africell), 83 (QCell) or 86 (Comium).';

    public const INVALID_MESSAGE = 'Enter a 9-digit Gambian mobile number, e.g. 87 XXX XXXX.';

    /** Returns the number as "+220 871 234 567", or null if it isn't a valid 9-digit Gambian mobile number. */
    public static function normalize(?string $input): ?string
    {
        $local = self::localDigits($input);

        if ($local === null || ! self::hasValidPrefix($local) || strlen($local) !== 9) {
            return null;
        }

        return '+220 '.substr($local, 0, 3).' '.substr($local, 3, 3).' '.substr($local, 6);
    }

    /** Why the input isn't accepted (a message for the user), or null when it is valid. */
    public static function problem(?string $input): ?string
    {
        $local = self::localDigits($input);

        return match (true) {
            $local === null => self::INVALID_MESSAGE,
            strlen($local) === 7 => self::OLD_NUMBER_MESSAGE,
            strlen($local) !== 9 => self::INVALID_MESSAGE,
            ! self::hasValidPrefix($local) => self::WRONG_PREFIX_MESSAGE,
            default => null,
        };
    }

    /** True when a stored number is in the current 9-digit format (old 7-digit numbers stop working after 30 Nov 2026). */
    public static function isCurrent(?string $stored): bool
    {
        return self::normalize($stored) !== null;
    }

    /** The local digits without the country code, or null if the input has anything other than digits and separators. */
    private static function localDigits(?string $input): ?string
    {
        $compact = preg_replace('/[\s\-\.\(\)]/', '', trim((string) $input));

        if (! preg_match('/^(?:\+220|00220)?(\d+)$/', $compact, $m)) {
            return null;
        }
        $digits = $m[1];

        // "220" written without + or 00 in front of a new (12) or old (10) number.
        if (in_array(strlen($digits), [10, 12], true) && str_starts_with($digits, '220')) {
            $digits = substr($digits, 3);
        }

        return $digits;
    }

    private static function hasValidPrefix(string $local): bool
    {
        return isset(self::PREFIXES[substr($local, 0, 2)]);
    }
}
