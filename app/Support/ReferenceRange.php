<?php

namespace App\Support;

/**
 * Compares a lab value with its reference range the way the ranges are actually written on
 * reports: "13 - 17", "4000–11000", "3.5 to 5.0", "< 200", "<= 5.6", "> 60", "up to 40".
 * Anything that isn't a number against a numeric range (e.g. "Negative", "O+") gets no flag.
 */
final class ReferenceRange
{
    public const LOW = 'low';

    public const NORMAL = 'normal';

    public const HIGH = 'high';

    public static function flag(?string $value, ?string $range): ?string
    {
        $v = self::number($value);
        $r = trim((string) $range);
        if ($v === null || $r === '') {
            return null;
        }

        $num = '(-?[\d,]*\.?\d+)';

        if (preg_match('/^'.$num.'\s*(?:-|–|—|to)\s*'.$num.'$/iu', $r, $m)) {
            [$min, $max] = [self::number($m[1]), self::number($m[2])];

            return $v < $min ? self::LOW : ($v > $max ? self::HIGH : self::NORMAL);
        }

        if (preg_match('/^(<=?|≤|up\s*to|below|less\s+than)\s*'.$num.'$/iu', $r, $m)) {
            $max = self::number($m[2]);
            $strict = $m[1] === '<' || stripos($m[1], 'below') === 0 || stripos($m[1], 'less') === 0;

            return ($strict ? $v >= $max : $v > $max) ? self::HIGH : self::NORMAL;
        }

        if (preg_match('/^(>=?|≥|above|more\s+than)\s*'.$num.'$/iu', $r, $m)) {
            $min = self::number($m[2]);
            $strict = $m[1] === '>' || stripos($m[1], 'above') === 0 || stripos($m[1], 'more') === 0;

            return ($strict ? $v <= $min : $v < $min) ? self::LOW : self::NORMAL;
        }

        return null;
    }

    private static function number(?string $text): ?float
    {
        $clean = str_replace([',', ' '], '', trim((string) $text));

        return is_numeric($clean) ? (float) $clean : null;
    }
}
