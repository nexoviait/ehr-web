<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/** Signs an account out of its other browsers and devices. */
final class Sessions
{
    /**
     * Revoke API tokens and delete browser sessions, keeping (optionally) the ones in use now so
     * the person making the change stays signed in.
     */
    public static function endAll(User $user, ?string $keepSessionId = null, int|string|null $keepTokenId = null): void
    {
        $user->tokens()->when($keepTokenId !== null, fn ($q) => $q->whereKeyNot($keepTokenId))->delete();

        if (config('session.driver') === 'database') {
            DB::table(config('session.table', 'sessions'))
                ->where('user_id', $user->getKey())
                ->when($keepSessionId !== null, fn ($q) => $q->where('id', '!=', $keepSessionId))
                ->delete();
        }
    }
}
