<?php

namespace App\Enums;

enum Role: string
{
    case Patient = 'patient';
    case Doctor = 'doctor';
    case Pharmacy = 'pharmacy';
    case Lab = 'lab';
    case Admin = 'admin';

    /** How the role is named to people. */
    public function label(): string
    {
        return match ($this) {
            self::Patient => 'Patient',
            self::Doctor => 'Doctor',
            self::Pharmacy => 'Pharmacist',
            self::Lab => 'Lab technician',
            self::Admin => 'Administrator',
        };
    }

    /** Roles a user may request through a staff application. */
    public static function staff(): array
    {
        return [self::Doctor, self::Pharmacy, self::Lab];
    }

    /** Portal path a user lands on; the highest-privilege role wins. */
    public static function homeFor(array $roles): string
    {
        foreach ([self::Admin, self::Doctor, self::Pharmacy, self::Lab] as $role) {
            if (in_array($role->value, $roles, true)) {
                return '/'.$role->value;
            }
        }

        return '/patient';
    }
}
