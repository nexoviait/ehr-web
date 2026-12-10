<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A doctor's professional details, shown in the doctor directory and booking. */
class DoctorProfile extends Model
{
    protected $primaryKey = 'user_id';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = ['department_id', 'specialization', 'qualifications', 'designation', 'workplace', 'experience_years', 'bmdc_number', 'bio', 'slot_minutes', 'schedule_custom'];

    protected function casts(): array
    {
        return ['experience_years' => 'integer', 'slot_minutes' => 'integer', 'schedule_custom' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }
}
