<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\SiteSettings;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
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

    /**
     * The app logo as a 512 × 512 PNG (store listings, app icon). No sign-in needed.
     *
     * Made from the logo uploaded in Settings: centred on a white square, never cropped.
     * `404` until a logo is uploaded.
     */
    public function appLogo(SiteSettings $site): Response
    {
        $asset = $site->asset('logo') ?? throw new NotFoundHttpException('No logo has been uploaded.');
        $source = @imagecreatefromstring((string) Storage::disk(SiteSettings::DISK)->get($asset['path']))
            ?: throw new NotFoundHttpException('The uploaded logo could not be read.');

        $size = 512;
        $inner = 464; // a small margin so the mark never touches the edge
        $w = imagesx($source);
        $h = imagesy($source);
        $scale = min($inner / $w, $inner / $h);
        $dw = max(1, (int) round($w * $scale));
        $dh = max(1, (int) round($h * $scale));

        $canvas = imagecreatetruecolor($size, $size);
        imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
        imagecopyresampled($canvas, $source, intdiv($size - $dw, 2), intdiv($size - $dh, 2), 0, 0, $dw, $dh, $w, $h);

        ob_start();
        imagepng($canvas, null, 9);
        $png = (string) ob_get_clean();
        imagedestroy($source);
        imagedestroy($canvas);

        return response($png, 200, [
            'Content-Type' => 'image/png',
            'Content-Disposition' => 'inline; filename="app-logo-512.png"',
            'Cache-Control' => 'public, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'",
        ]);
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
