<?php

namespace App\Enums;

enum AppointmentStatus: string
{
    case Requested = 'requested';
    case Confirmed = 'confirmed';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    /** Statuses that hold a doctor's time slot. */
    public static function active(): array
    {
        return [self::Requested, self::Confirmed];
    }

    public function isClosed(): bool
    {
        return in_array($this, [self::Completed, self::Cancelled], true);
    }

    /** Confirmed or completed visits put the patient under the doctor's care. */
    public function createsCareAssignment(): bool
    {
        return in_array($this, [self::Confirmed, self::Completed], true);
    }
}
