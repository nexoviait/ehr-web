<?php

namespace App\Enums;

enum RecordKind: string
{
    case ClinicalNote = 'Clinical note';
    case LabResult = 'Lab result';
    case Diagnosis = 'Diagnosis';
}
