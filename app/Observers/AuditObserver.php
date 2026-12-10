<?php

namespace App\Observers;

use App\Support\Audit;
use Illuminate\Database\Eloquent\Model;

class AuditObserver
{
    public function created(Model $model): void
    {
        Audit::record('INSERT', $model);
    }

    public function updated(Model $model): void
    {
        Audit::record('UPDATE', $model);
    }
}
