<?php

namespace App\Models;

use App\Enums\Role;
use App\Enums\StaffRequestStatus;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StaffRequest extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = ['user_id', 'role', 'credentials', 'status', 'reviewed_by', 'reviewed_at'];

    protected $attributes = ['status' => 'pending'];

    protected function casts(): array
    {
        return [
            'role' => Role::class,
            'status' => StaffRequestStatus::class,
            'reviewed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
