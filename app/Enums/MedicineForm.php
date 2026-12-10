<?php

namespace App\Enums;

enum MedicineForm: string
{
    case Tablet = 'tablet';
    case Capsule = 'capsule';
    case Syrup = 'syrup';
    case Suspension = 'suspension';
    case Solution = 'solution';
    case Injection = 'injection';
    case Saline = 'saline';
    case Inhaler = 'inhaler';
    case Drops = 'drops';
    case Spray = 'spray';
    case Cream = 'cream';
    case Ointment = 'ointment';
    case Gel = 'gel';
    case Lotion = 'lotion';
    case Powder = 'powder';
    case Sachet = 'sachet';
    case Suppository = 'suppository';
    case Patch = 'patch';
    case Other = 'other';

    public function label(): string
    {
        return ucfirst($this->value);
    }

    /** Forms counted in single doses (one tablet, one sachet), where dose × days gives a quantity. */
    public function isCountable(): bool
    {
        return in_array($this, [self::Tablet, self::Capsule, self::Sachet, self::Suppository], true);
    }

    /**
     * Maps a detailed dosage form as registered in Bangladesh ("Capsule (Delayed Release)",
     * "IM/IV Injection", "Ophthalmic Solution", "Oral Powder") to the counter-level form.
     * Order matters: the most specific words are checked first.
     */
    public static function fromDosageForm(string $dosageForm): self
    {
        $f = mb_strtolower($dosageForm);

        return match (true) {
            str_contains($f, 'suppositor'), str_contains($f, 'pessary') => self::Suppository,
            str_contains($f, 'injection'), str_contains($f, 'infusion') => self::Injection,
            str_contains($f, 'saline') => self::Saline,
            $f === 'inhaler' => self::Inhaler,
            str_contains($f, 'drop'), str_contains($f, 'ophthalmic solution'), str_contains($f, 'ophthalmic suspension'), str_contains($f, 'ophthalmic emulsion') => self::Drops,
            str_contains($f, 'spray') => self::Spray,
            str_contains($f, 'ointment') => self::Ointment,
            str_contains($f, 'cream') => self::Cream,
            str_contains($f, 'gel') => self::Gel,
            str_contains($f, 'lotion') => self::Lotion,
            str_contains($f, 'patch') => self::Patch,
            str_contains($f, 'capsule') => self::Capsule,
            str_contains($f, 'tablet') => self::Tablet,
            str_contains($f, 'syrup') => self::Syrup,
            str_contains($f, 'suspension') => self::Suspension,
            str_contains($f, 'oral powder'), str_contains($f, 'effervescent powder'), str_contains($f, 'granules') => self::Sachet,
            str_contains($f, 'powder') => self::Powder,
            str_contains($f, 'solution'), str_contains($f, 'liquid'), str_contains($f, 'mouthwash'), str_contains($f, 'emulsion') => self::Solution,
            default => self::Other,
        };
    }
}
