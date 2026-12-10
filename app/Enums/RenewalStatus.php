<?php

namespace App\Enums;

enum RenewalStatus: string
{
    case Pending = 'pending';
    case Approved = 'approved';
    case Declined = 'declined';
}
