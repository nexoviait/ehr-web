<?php

namespace Tests\Unit;

use App\Support\ReferenceRange;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class ReferenceRangeTest extends TestCase
{
    public static function cases(): array
    {
        return [
            'below a dash range' => ['10.2', '13 - 17', 'low'],
            'inside, with thousands separator' => ['7,000', '4000-11000', 'normal'],
            'above an en-dash range' => ['12000', '4000–11000', 'high'],
            'range edge counts as normal' => ['17', '13 - 17', 'normal'],
            'worded range' => ['5.4', '3.5 to 5.0', 'high'],
            'strictly below a limit' => ['200', '< 200', 'high'],
            'at or below a limit' => ['5.6', '<= 5.6', 'normal'],
            'up to' => ['45', 'up to 40', 'high'],
            'minimum' => ['35', '> 40', 'low'],
            'at least' => ['60', '>= 60', 'normal'],
            'text result' => ['Negative', 'Negative', null],
            'text range' => ['6', 'Nil', null],
            'no range' => ['12', null, null],
            'titre is not a number range' => ['1:160', '< 1:80', null],
        ];
    }

    #[DataProvider('cases')]
    public function test_flag(string $value, ?string $range, ?string $expected): void
    {
        $this->assertSame($expected, ReferenceRange::flag($value, $range));
    }
}
