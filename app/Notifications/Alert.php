<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;

/**
 * One in-app notification: what happened (kind), a title and one line of detail, where to go
 * (url, a path inside the recipient's portal) and how it should look (tone).
 */
class Alert extends Notification
{
    /** @param  array<string, mixed>  $meta  extra keys kept with the notification (e.g. for de-duplication) */
    public function __construct(
        public readonly string $kind,
        public readonly string $title,
        public readonly ?string $body,
        public readonly string $url,
        public readonly string $tone = 'info',
        public readonly array $meta = [],
    ) {
        // Time-ordered IDs, so two notifications in the same second still list newest first.
        $this->id = (string) Str::uuid7();
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'kind' => $this->kind,
            'title' => $this->title,
            'body' => $this->body,
            'url' => $this->url,
            'tone' => $this->tone,
            ...$this->meta,
        ];
    }
}
