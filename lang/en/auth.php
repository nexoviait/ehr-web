<?php

// Overrides of the framework's auth messages; keys not listed here keep Laravel's defaults.
return [
    // Same message for an unknown email and a wrong password, so sign-in never reveals which accounts exist.
    'failed' => 'The email or password is incorrect.',
    'deactivated' => 'This account has been deactivated. Contact the administrator.',
    'too_many' => 'Too many attempts. Please wait :seconds and try again.',
];
