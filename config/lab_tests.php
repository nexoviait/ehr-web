<?php

/*
| Common lab panels offered as starting points when entering a report. The technician can
| change any row; reference ranges are typical adult values and can be edited per lab.
| Each parameter is [name, unit, reference range].
*/
return [
    'templates' => [
        [
            'code' => 'cbc', 'name' => 'Complete Blood Count (CBC)', 'specimen' => 'Blood (EDTA)',
            'parameters' => [
                ['Haemoglobin', 'g/dL', '13 - 17'],
                ['Total WBC count', '/cumm', '4000 - 11000'],
                ['Neutrophils', '%', '40 - 75'],
                ['Lymphocytes', '%', '20 - 45'],
                ['Monocytes', '%', '2 - 10'],
                ['Eosinophils', '%', '1 - 6'],
                ['Platelet count', '/cumm', '150000 - 450000'],
                ['RBC count', 'million/cumm', '4.5 - 5.5'],
                ['ESR', 'mm/1st hr', '0 - 15'],
            ],
        ],
        [
            'code' => 'blood-sugar', 'name' => 'Blood Glucose', 'specimen' => 'Blood (Fluoride)',
            'parameters' => [
                ['Fasting blood sugar', 'mmol/L', '3.9 - 6.1'],
                ['2 hours after breakfast', 'mmol/L', '< 7.8'],
                ['HbA1c', '%', '< 5.7'],
            ],
        ],
        [
            'code' => 'lipid', 'name' => 'Lipid Profile', 'specimen' => 'Blood (Serum), fasting',
            'parameters' => [
                ['Total cholesterol', 'mg/dL', '< 200'],
                ['Triglycerides', 'mg/dL', '< 150'],
                ['HDL cholesterol', 'mg/dL', '> 40'],
                ['LDL cholesterol', 'mg/dL', '< 100'],
            ],
        ],
        [
            'code' => 'lft', 'name' => 'Liver Function Test (LFT)', 'specimen' => 'Blood (Serum)',
            'parameters' => [
                ['Bilirubin (total)', 'mg/dL', '0.3 - 1.2'],
                ['SGPT (ALT)', 'U/L', '< 41'],
                ['SGOT (AST)', 'U/L', '< 40'],
                ['Alkaline phosphatase', 'U/L', '40 - 129'],
                ['Albumin', 'g/dL', '3.5 - 5.2'],
            ],
        ],
        [
            'code' => 'kft', 'name' => 'Kidney Function Test (KFT)', 'specimen' => 'Blood (Serum)',
            'parameters' => [
                ['Serum creatinine', 'mg/dL', '0.7 - 1.3'],
                ['Blood urea', 'mg/dL', '15 - 45'],
                ['Uric acid', 'mg/dL', '3.5 - 7.2'],
                ['Sodium', 'mmol/L', '135 - 145'],
                ['Potassium', 'mmol/L', '3.5 - 5.1'],
            ],
        ],
        [
            'code' => 'thyroid', 'name' => 'Thyroid Function Test', 'specimen' => 'Blood (Serum)',
            'parameters' => [
                ['TSH', 'µIU/mL', '0.4 - 4.0'],
                ['Free T4', 'ng/dL', '0.8 - 1.8'],
                ['Free T3', 'pg/mL', '2.3 - 4.2'],
            ],
        ],
        [
            'code' => 'urine-re', 'name' => 'Urine Routine Examination (R/E)', 'specimen' => 'Urine (mid-stream)',
            'parameters' => [
                ['Colour', null, 'Pale yellow'],
                ['Appearance', null, 'Clear'],
                ['Specific gravity', null, '1.005 - 1.030'],
                ['Protein', null, 'Nil'],
                ['Sugar', null, 'Nil'],
                ['Pus cells', '/HPF', '0 - 5'],
                ['RBC', '/HPF', '0 - 2'],
            ],
        ],
        [
            'code' => 'serology', 'name' => 'Serology', 'specimen' => 'Blood (Serum)',
            'parameters' => [
                ['HBsAg', null, 'Negative'],
                ['Dengue NS1 antigen', null, 'Negative'],
                ['Widal test (TO)', null, '< 1:80'],
                ['CRP', 'mg/L', '< 6'],
            ],
        ],
    ],
];
