<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Support\AvatarImage;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** The signed-in user's own profile photo. */
#[Group('Account', weight: 1)]
class ProfileAvatarController extends Controller
{
    public const DISK = 'local';

    /** Upload a profile photo (JPG/PNG/WebP, 5 MB); it is cropped to a square. */
    public function store(Request $request): UserResource
    {
        $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=64,min_height=64'],
        ], ['avatar.max' => 'The photo must be 5 MB or smaller.', 'avatar.dimensions' => 'The photo must be at least 64×64 pixels.']);

        $user = $request->user();
        $path = "avatars/{$user->getKey()}/".Str::uuid().'.jpg';
        Storage::disk(self::DISK)->put($path, AvatarImage::squareJpeg($request->file('avatar')->getRealPath()));

        $previous = $user->avatar_path;
        $user->forceFill(['avatar_path' => $path])->save();
        if ($previous) {
            Storage::disk(self::DISK)->delete($previous);
        }

        return new UserResource($user->loadAccount());
    }

    /** Remove the profile photo. */
    public function destroy(Request $request): UserResource
    {
        $user = $request->user();
        if ($user->avatar_path) {
            Storage::disk(self::DISK)->delete($user->avatar_path);
            $user->forceFill(['avatar_path' => null])->save();
        }

        return new UserResource($user->loadAccount());
    }
}
