<?php

namespace App\Support;

/**
 * Taka amounts are stored as decimal(12,2) and calculated in whole paisa, so totals never drift
 * by a fraction of a paisa the way float arithmetic would.
 */
final class Money
{
    public static function toPaisa(string|int|float|null $taka): int
    {
        return (int) round(((float) ($taka ?? 0)) * 100);
    }

    /** "1234.50" — the exact decimal string the database column holds. */
    public static function toTaka(int $paisa): string
    {
        $sign = $paisa < 0 ? '-' : '';
        $paisa = abs($paisa);

        return $sign.intdiv($paisa, 100).'.'.str_pad((string) ($paisa % 100), 2, '0', STR_PAD_LEFT);
    }
}
