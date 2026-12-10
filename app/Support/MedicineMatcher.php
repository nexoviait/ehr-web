<?php

namespace App\Support;

use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Finds catalogue medicines for a prescribed line. Doctors write a brand ("Napa 500mg") or a
 * generic ("Paracetamol 500mg"); either should find every product that can fill it, best first:
 * same name and strength, then same generic, then in-stock before out-of-stock.
 */
final class MedicineMatcher
{
    /** @return Collection<int, Medicine> each with `on_hand` */
    public static function for(string $medication, int $limit = 5): Collection
    {
        $clean = mb_strtolower(trim(preg_replace('/\([^)]*\)/u', ' ', $medication)));
        $strength = preg_match('/(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|ml|iu|%)/u', $clean, $m) ? $m[1].$m[2] : null;
        $namePart = trim(preg_replace('/\s+/', ' ', $strength ? mb_substr($clean, 0, mb_strpos($clean, $m[0])) : $clean));
        $first = explode(' ', $namePart)[0] ?? '';

        if (mb_strlen($first) < 3) {
            return collect();
        }

        $escape = fn (string $s) => str_replace(['%', '_'], ['\%', '\_'], $s);

        return Medicine::query()
            ->withStock()
            ->where('is_active', true)
            ->where(fn (Builder $q) => $q->where('name', 'like', $escape($first).'%')
                ->orWhere('generic_name', 'like', $escape($first).'%')
                ->orWhere('name', 'like', $escape($namePart).'%')
                ->orWhere('generic_name', 'like', '%'.$escape($namePart).'%'))
            // A generic like Paracetamol matches hundreds of catalogue products: keep the ones on the shelf.
            ->orderByDesc('on_hand')
            ->limit(50)
            ->get()
            ->map(function (Medicine $medicine) use ($namePart, $first, $strength) {
                $name = mb_strtolower($medicine->name);
                $generic = mb_strtolower((string) $medicine->generic_name);
                $ownStrength = str_replace(' ', '', mb_strtolower((string) $medicine->strength));

                $medicine->setAttribute('match_score',
                    ($name === $namePart ? 50 : 0)
                    + ($generic === $namePart ? 40 : 0)
                    + (str_starts_with($name, $first) ? 20 : 0)
                    + (str_starts_with($generic, $first) ? 15 : 0)
                    + ($strength !== null && $ownStrength === $strength ? 25 : 0)
                    + ((int) $medicine->on_hand > 0 ? 10 : 0));

                return $medicine;
            })
            ->sortByDesc('match_score')
            ->take($limit)
            ->values();
    }
}
