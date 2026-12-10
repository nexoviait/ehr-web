<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Support\SiteSettings;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Administrators edit the site's branding, contact details, public text and PDF letterhead. */
#[Group('Administration', weight: 9)]
class SettingsController extends Controller
{
    public function __construct(private readonly SiteSettings $site) {}

    /** Read every site setting, including logo and favicon URLs. */
    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->site->all()]);
    }

    /** Update site settings; only the fields sent are changed. */
    public function update(Request $request): JsonResponse
    {
        // Partial updates: only the fields sent are validated and saved.
        $rules = collect(SiteSettings::fields())->map(fn (array $field) => ['sometimes', ...$field[1]])->all();
        $this->site->update($request->validate($rules, [
            'website.url' => 'Enter a full web address starting with http:// or https://.',
            '*.regex' => 'Use digits, spaces, +, - and brackets only.',
        ]));

        return $this->show();
    }

    /** Upload the logo (PNG/JPG/WebP, 2 MB) or favicon (square PNG/ICO, 512 KB). */
    public function upload(Request $request, string $kind): JsonResponse
    {
        $file = $request->validate(['file' => $this->fileRules($kind, $request)], [
            'file.max' => $kind === 'logo' ? 'The logo must be 2 MB or smaller.' : 'The favicon must be 512 KB or smaller.',
            'file.dimensions' => $kind === 'logo' ? 'The logo must be between 32 and 4000 pixels on each side.' : 'The favicon must be square, between 16 and 1024 pixels.',
            'file.mimes' => $kind === 'logo' ? 'Upload a PNG, JPG or WebP image.' : 'Upload a PNG or ICO file.',
        ])['file'];

        $extension = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension());
        $path = $file->storeAs('branding', "{$kind}-".Str::uuid().".{$extension}", SiteSettings::DISK);
        $this->site->setAsset($kind, $path, $extension === 'ico' ? 'image/x-icon' : (string) $file->getMimeType());

        return $this->show();
    }

    /** Remove the uploaded logo or favicon and go back to the default. */
    public function destroy(string $kind): JsonResponse
    {
        $this->site->removeAsset($kind);

        return $this->show();
    }

    /** Raster images only (no SVG: it can carry script). Favicons must be square. */
    private function fileRules(string $kind, Request $request): array
    {
        if ($kind === 'logo') {
            return ['required', 'file', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:min_width=32,min_height=32,max_width=4000,max_height=4000'];
        }

        $isIco = strtolower((string) $request->file('file')?->getClientOriginalExtension()) === 'ico';

        return ['required', 'file', 'mimes:png,ico', 'max:512', ...($isIco ? [] : [Rule::dimensions()->ratio(1)->minWidth(16)->maxWidth(1024)])];
    }
}
