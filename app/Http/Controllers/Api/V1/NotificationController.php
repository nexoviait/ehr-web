<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

/** The signed-in person's own notifications (never anyone else's). */
#[Group('Account', weight: 1)]
class NotificationController extends Controller
{
    /** The caller's notifications, newest first; `?unread=1` for unread only. `meta.unread` is the badge count. */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'unread' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);
        $user = $request->user();

        $page = $user->notifications()
            ->reorder()->latest()->orderByDesc('id')
            ->when($request->boolean('unread'), fn ($q) => $q->whereNull('read_at'))
            ->paginate($filters['per_page'] ?? 15);

        return response()->json([
            'data' => collect($page->items())->map(fn (DatabaseNotification $n) => $this->present($n))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'unread' => $user->unreadNotifications()->count(),
            ],
        ]);
    }

    /** Mark one notification as read. */
    public function read(Request $request, string $id): JsonResponse
    {
        $notification = $request->user()->notifications()->whereKey($id)->firstOrFail();
        $notification->markAsRead();

        return response()->json(['data' => $this->present($notification)]);
    }

    /** Mark every notification as read. */
    public function readAll(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return response()->json(['meta' => ['unread' => 0]]);
    }

    private function present(DatabaseNotification $n): array
    {
        return [
            'id' => $n->id,
            'kind' => $n->data['kind'] ?? 'info',
            'title' => $n->data['title'] ?? '',
            'body' => $n->data['body'] ?? null,
            'url' => $n->data['url'] ?? null,
            'tone' => $n->data['tone'] ?? 'info',
            'read_at' => $n->read_at?->toIso8601String(),
            'created_at' => $n->created_at?->toIso8601String(),
        ];
    }
}
