<?php

namespace App\Support;

/**
 * Works out how many units a prescription line needs, from the dose and duration as doctors in
 * Bangladesh write them: "1+0+1" × "5 days" = 10. Also understands "1 tablet twice daily",
 * halves ("½+0+½", "1/2+0+1/2"), weeks and months. Anything open-ended ("when needed",
 * "after each loose stool", "Continue") has no fixed count and returns null; the pharmacist decides.
 */
final class DoseCalculator
{
    public static function quantity(string $dosage, string $duration): ?int
    {
        $perDay = self::perDay($dosage);
        $days = self::days($duration);

        return $perDay !== null && $days !== null ? (int) ceil($perDay * $days - 1e-9) : null;
    }

    public static function perDay(string $dosage): ?float
    {
        $text = mb_strtolower(trim($dosage));

        if (preg_match('/\b(when|as|if)\s+(needed|required)\b|\bsos\b|\bprn\b|\bafter each\b|\bstat\b/u', $text)) {
            return null;
        }

        // Morning + noon + night (+ bedtime): "1+0+1", "½+0+½", "1/2+0+1/2".
        if (preg_match('/^\s*([\d.\/½¼¾]+(?:\s*\+\s*[\d.\/½¼¾]+)+)/u', $text, $m)) {
            $total = 0.0;
            foreach (explode('+', $m[1]) as $part) {
                $value = self::number(trim($part));
                if ($value === null) {
                    return null;
                }
                $total += $value;
            }

            return $total > 0 ? $total : null;
        }

        // "1 tablet twice daily", "2 tablets 3 times a day", "1 capsule daily".
        $perDose = preg_match('/^\s*([\d.\/½¼¾]+)/u', $text, $m) ? (self::number($m[1]) ?? 1.0) : 1.0;
        $times = match (true) {
            (bool) preg_match('/\b(four times|4 times|qid|qds)\b/', $text) => 4,
            (bool) preg_match('/\b(thrice|three times|3 times|tds|tid)\b/', $text) => 3,
            (bool) preg_match('/\b(twice|two times|2 times|bd|bid)\b/', $text) => 2,
            (bool) preg_match('/\bevery\s+(\d+)\s*(hours|hrs|h)\b/', $text, $h) && (int) $h[1] > 0 => intdiv(24, (int) $h[1]),
            (bool) preg_match('/\b(once|daily|a day|per day|at night|in the morning|od)\b/', $text) => 1,
            default => null,
        };

        return $times === null ? null : $perDose * $times;
    }

    public static function days(string $duration): ?int
    {
        $text = mb_strtolower(trim($duration));

        if (preg_match('/^(\d+)\s*(d|day|days)?$/', $text, $m)) {
            return (int) $m[1] ?: null;
        }
        if (preg_match('/(\d+)\s*(week|weeks|wk|wks)\b/', $text, $m)) {
            return (int) $m[1] * 7;
        }
        if (preg_match('/(\d+)\s*(month|months|mo)\b/', $text, $m)) {
            return (int) $m[1] * 30;
        }
        if (preg_match('/(\d+)\s*(day|days)\b/', $text, $m)) {
            return (int) $m[1];
        }

        return null; // "Continue", "until next visit", …
    }

    private static function number(string $token): ?float
    {
        $token = strtr($token, ['½' => '.5', '¼' => '.25', '¾' => '.75']);
        if (preg_match('/^(\d+)\/(\d+)$/', $token, $m) && (int) $m[2] > 0) {
            return (int) $m[1] / (int) $m[2];
        }
        if (str_starts_with($token, '.')) {
            $token = '0'.$token;
        }

        return is_numeric($token) ? (float) $token : null;
    }
}
