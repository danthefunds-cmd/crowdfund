<?php

namespace App\Support;

/**
 * Gambian mobile numbers.
 *
 * Since PURA's migration of 4 September 2026 numbers are 9 digits:
 * 87 (Africell), 83 (QCell) or 86 (Comium) + 7 digits. Gamcel has not
 * migrated yet, so its 7-digit numbers starting with 9 are also accepted.
 * The +220 / 00220 / 220 country code is optional; spaces, dashes, dots
 * and brackets are ignored.
 *
 * Stored and shown as "+220 871 234 567" (Gamcel: "+220 912 3456").
 *
 * Keep in sync with gambianMobile() in crowdfund-ui/src/lib.js.
 */
class GambianPhone
{
    /** 9-digit prefixes and their networks. */
    public const PREFIXES = ['87' => 'africell', '83' => 'qcell', '86' => 'comium'];

    /** Gamcel still uses 7-digit numbers starting with this digit. */
    public const GAMCEL_PREFIX = '9';

    public const NETWORK_NAMES = ['africell' => 'Africell', 'qcell' => 'QCell', 'comium' => 'Comium', 'gamcel' => 'Gamcel'];

    public const OLD_NUMBER_MESSAGE = 'Use the new 9-digit number, e.g. 87 XXX XXXX';

    public const WRONG_PREFIX_MESSAGE = 'Gambian mobile numbers start with 87 (Africell), 83 (QCell), 86 (Comium) or 9 (Gamcel).';

    public const INVALID_MESSAGE = 'Enter a Gambian mobile number, e.g. 87 XXX XXXX.';

    /** Returns the number as "+220 871 234 567" / "+220 912 3456", or null if it isn't accepted. */
    public static function normalize(?string $input): ?string
    {
        $parsed = self::parse($input);
        if ($parsed['problem'] !== null) {
            return null;
        }
        $d = $parsed['local'];

        return strlen($d) === 9
            ? '+220 '.substr($d, 0, 3).' '.substr($d, 3, 3).' '.substr($d, 6)
            : '+220 '.substr($d, 0, 3).' '.substr($d, 3);
    }

    /** The network ("africell", "qcell", "comium", "gamcel") of an accepted number, else null. */
    public static function network(?string $input): ?string
    {
        return self::parse($input)['network'];
    }

    /**
     * Why the input isn't accepted (a message for the user), or null when it is.
     * $networks limits which networks are allowed, e.g. ['africell'] for AfriMoney; null = any.
     */
    public static function problem(?string $input, ?array $networks = null): ?string
    {
        $parsed = self::parse($input);
        if ($parsed['problem'] !== null) {
            return $parsed['problem'];
        }
        if ($networks !== null && ! in_array($parsed['network'], $networks, true)) {
            return self::networkMessage($networks);
        }

        return null;
    }

    /** True when a stored number is accepted (and on one of $networks, when given). */
    public static function isCurrent(?string $stored, ?array $networks = null): bool
    {
        return self::problem($stored, $networks) === null;
    }

    /** e.g. "Use an Africell number starting with 87." */
    public static function networkMessage(array $networks): string
    {
        $parts = array_map(function (string $n) {
            $prefix = $n === 'gamcel' ? self::GAMCEL_PREFIX : array_search($n, self::PREFIXES, true);

            return self::NETWORK_NAMES[$n].' number starting with '.$prefix;
        }, $networks);
        $first = self::NETWORK_NAMES[$networks[0]] ?? '';
        $article = in_array(strtoupper($first[0] ?? ''), ['A', 'E', 'I', 'O', 'U'], true) ? 'an' : 'a';

        return 'Use '.$article.' '.implode(' or ', $parts).'.';
    }

    /** @return array{local: ?string, network: ?string, problem: ?string} */
    private static function parse(?string $input): array
    {
        $fail = fn (string $problem) => ['local' => null, 'network' => null, 'problem' => $problem];

        $compact = preg_replace('/[\s\-\.\(\)]/', '', trim((string) $input));
        if (! preg_match('/^(?:\+220|00220)?(\d+)$/', $compact, $m)) {
            return $fail(self::INVALID_MESSAGE);
        }
        $d = $m[1];

        // "220" written without + or 00 in front of a 9-digit (12) or 7-digit (10) number.
        if (in_array(strlen($d), [10, 12], true) && str_starts_with($d, '220')) {
            $d = substr($d, 3);
        }

        if (strlen($d) === 9) {
            $network = self::PREFIXES[substr($d, 0, 2)] ?? null;

            return $network ? ['local' => $d, 'network' => $network, 'problem' => null] : $fail(self::WRONG_PREFIX_MESSAGE);
        }
        if (strlen($d) === 7) {
            return str_starts_with($d, self::GAMCEL_PREFIX)
                ? ['local' => $d, 'network' => 'gamcel', 'problem' => null]
                : $fail(self::OLD_NUMBER_MESSAGE);
        }

        return $fail(self::INVALID_MESSAGE);
    }
}
