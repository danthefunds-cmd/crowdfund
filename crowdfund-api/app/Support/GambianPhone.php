<?php

namespace App\Support;

/**
 * Gambian mobile numbers: 7 digits, optionally with the +220 / 00220 / 220
 * country code. Spaces, dashes, dots and brackets are ignored.
 */
class GambianPhone
{
    /** Returns the number as "+220 123 4567", or null if it isn't a valid Gambian number. */
    public static function normalize(?string $input): ?string
    {
        $digits = preg_replace('/[\s\-\.\(\)]/', '', (string) $input);

        if (! preg_match('/^(?:\+220|00220|220)?(\d{7})$/', $digits, $m)) {
            return null;
        }

        $local = $m[1];

        return '+220 '.substr($local, 0, 3).' '.substr($local, 3);
    }
}
