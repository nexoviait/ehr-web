<?php

namespace App\Http\Requests\Concerns;

/**
 * Emails are case-insensitive in practice: "Rahim@Example.com" and "rahim@example.com" are the
 * same person. Store and compare them lower-cased and trimmed so typing style never locks anyone out.
 */
trait NormalizesEmail
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
    }

    /** @return array<string, string> */
    protected function emailMessages(): array
    {
        return [
            'email.required' => 'Enter your email address.',
            'email.email' => 'Enter a valid email address, like name@example.com.',
            'email.max' => 'The email address is too long.',
        ];
    }
}
