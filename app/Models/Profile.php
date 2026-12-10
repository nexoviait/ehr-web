<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Profile extends Model
{
    use HasFactory;

    protected $primaryKey = 'user_id';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'phone', 'date_of_birth', 'gender', 'blood_group', 'allergies', 'address', 'nid_number',
        'emergency_contact_name', 'emergency_contact_phone', 'height_cm', 'weight_kg',
        'occupation', 'marital_status', 'chronic_conditions', 'current_medications',
    ];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date:Y-m-d',
            'height_cm' => 'float',
            'weight_kg' => 'float',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
