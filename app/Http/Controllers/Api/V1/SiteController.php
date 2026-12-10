<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\SiteSettings;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Public branding and page text: the sign-in page needs them before anyone signs in. */
#[Group('Site and reference data', weight: 2)]
class SiteController extends Controller
{
    /** Public branding and page text (name, logo, help desk, sign-in text). No sign-in needed. */
    public function show(SiteSettings $site): JsonResponse
    {
        return response()->json(['data' => $site->all()]);
    }

    /** The uploaded logo or favicon image. No sign-in needed. */
    public function asset(string $kind, SiteSettings $site): StreamedResponse
    {
        $asset = $site->asset($kind) ?? throw new NotFoundHttpException("No {$kind} has been uploaded.");

        // The URL carries a version (?v=…) that changes with the file, so it can be cached for long.
        return Storage::disk(SiteSettings::DISK)->response($asset['path'], "{$kind}", [
            'Content-Type' => $asset['mime'],
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'",
        ]);
    }
}
