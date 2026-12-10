<?php

namespace Tests\Unit;

use App\Support\DoseCalculator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class DoseCalculatorTest extends TestCase
{
    public static function cases(): array
    {
        return [
            'BD shorthand twice' => ['1+0+1', '5 days', 10],
            'three times a week' => ['1+1+1', '1 week', 21],
            'once at night for a month' => ['0+0+1', '1 month', 30],
            'four doses' => ['1+1+1+1', '3 days', 12],
            'half tablets round up' => ['½+0+½', '7 days', 7],
            'slash halves' => ['1/2+0+1/2', '5 days', 5],
            'two tablets per dose' => ['2+0+2', '10 days', 40],
            'words: twice daily' => ['1 tablet twice daily', '7 days', 14],
            'words: once daily' => ['1 tablet daily', '14 days', 14],
            'words: thrice' => ['1 capsule thrice daily', '5 days', 15],
            'words: 3 times' => ['1 tablet 3 times a day', '2 weeks', 42],
            'months' => ['1+0+0', '3 months', 90],
            'as needed has no fixed count' => ['2 puffs when needed', '1 month', null],
            'event-based has no fixed count' => ['1 sachet after each loose stool', '3 days', null],
            'open-ended course' => ['1+0+1', 'Continue', null],
            'bare number of days' => ['1+0+1', '7', 14],
        ];
    }

    #[DataProvider('cases')]
    public function test_quantity(string $dosage, string $duration, ?int $expected): void
    {
        $this->assertSame($expected, DoseCalculator::quantity($dosage, $duration));
    }
}
