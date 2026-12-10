<?php

namespace App\Support;

use App\Models\AccessLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

/** Writes the medical-data audit trail (who touched which patient's record, and when). */
class Audit
{
    public static function record(string $action, Model $model): void
    {
        AccessLog::create([
            'actor_id' => Auth::id(),
            'action' => $action,
            'entity' => $model->getTable(),
            'entity_id' => $model->getKey(),
            'patient_id' => $model->getAttribute('patient_id'),
        ]);
    }

    /** An event not tied to a single row, e.g. a prescription-code lookup that matched nothing. */
    public static function event(string $action, string $entity, ?string $entityId = null, ?string $actorId = null): void
    {
        AccessLog::create([
            'actor_id' => $actorId ?? Auth::id(),
            'action' => $action,
            'entity' => $entity,
            'entity_id' => $entityId,
        ]);
    }
}
