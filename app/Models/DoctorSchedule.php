<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/** One working weekday in a doctor's weekly consultation pattern (clinic time). */
class DoctorSchedule extends Model
{
    use HasUuids;

    protected $fillable = ['doctor_id', 'weekday', 'start_time', 'end_time', 'break_start', 'break_end'];

    protected function casts(): array
    {
        return ['weekday' => 'integer'];
    }
}
