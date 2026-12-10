<?php

namespace App\Models;

use App\Enums\BodyPart;
use App\Enums\RecordKind;
use App\Observers\AuditObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[ObservedBy(AuditObserver::class)]
class MedicalRecord extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = ['patient_id', 'author_id', 'title', 'kind', 'body_part', 'content', 'status'];

    protected $attributes = ['status' => 'final', 'kind' => 'Clinical note'];

    protected function casts(): array
    {
        return ['kind' => RecordKind::class, 'body_part' => BodyPart::class];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }
}
