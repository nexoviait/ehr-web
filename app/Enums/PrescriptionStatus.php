<?php

namespace App\Enums;

enum PrescriptionStatus: string
{
    case Issued = 'issued';
    case Dispensed = 'dispensed';
}
