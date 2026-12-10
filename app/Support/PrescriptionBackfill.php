<?php

namespace App\Support;

use App\Models\Prescription;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Gives legacy prescriptions a pharmacy code and an expiry date.
 *
 * It repeatedly takes the next batch of rows that still miss either value, so no row
 * can be skipped (no cursor/ordering assumptions). Used by migrations.
 */
class PrescriptionBackfill
{
    public static function pending(): Builder
    {
        return DB::table('prescriptions')->where(fn (Builder $q) => $q->whereNull('code')->orWhereNull('expires_at'));
    }

    public static function run(int $chunk = 500): void
    {
        while (($rows = self::pending()->limit($chunk)->get(['id', 'code', 'expires_at', 'created_at']))->isNotEmpty()) {
            foreach ($rows as $row) {
                DB::table('prescriptions')->where('id', $row->id)->update([
                    'code' => $row->code ?? Prescription::generateCode(),
                    'expires_at' => $row->expires_at ?? Validity::expiresAt($row->created_at ?? now()),
                ]);
            }
        }
    }
}
