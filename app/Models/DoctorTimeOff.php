<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/** Dates a doctor does not see patients (inclusive range, clinic calendar). */
class DoctorTimeOff extends Model
{
    use HasUuids;

    protected $table = 'doctor_time_off';

    protected $fillable = ['doctor_id', 'starts_on', 'ends_on', 'reason'];

    protected function casts(): array
    {
        return ['starts_on' => 'date:Y-m-d', 'ends_on' => 'date:Y-m-d'];
    }
}
