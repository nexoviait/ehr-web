<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Serves a user's profile photo to signed-in users only (never from a public URL). */
#[Group('Account', weight: 1)]
class UserAvatarController extends Controller
{
    /** A profile photo (staff: anyone signed in; patients: themselves, their doctors, admins). */
    public function __invoke(User $user): StreamedResponse
    {
        Gate::authorize('view-avatar', $user);
        $disk = Storage::disk(ProfileAvatarController::DISK);
        if (! $user->avatar_path || ! $disk->exists($user->avatar_path)) {
            throw new NotFoundHttpException('No profile photo.');
        }

        // The URL changes whenever the photo changes (?v=…), so caching it privately is safe.
        return $disk->response($user->avatar_path, 'avatar.jpg', [
            'Content-Type' => 'image/jpeg',
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
