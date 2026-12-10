<?php

namespace App\Enums;

enum StockMovementType: string
{
    case Purchase = 'purchase';
    case Dispense = 'dispense';   // sold against a prescription
    case Sale = 'sale';           // walk-in (POS) sale
    case Adjustment = 'adjustment';
    case Return = 'return';      // brought back by a customer and put back on the shelf
}
