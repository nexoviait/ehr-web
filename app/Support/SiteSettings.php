<?php

namespace App\Support;

use App\Models\Setting;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

/**
 * Site-wide settings: the name and branding people see, contact details, public page text and
 * the letterhead on PDFs. A setting nobody has saved yet falls back to its default (mostly from
 * config/ehr.php); one saved empty stays empty. Reads are cached until the next save.
 */
final class SiteSettings
{
    private const CACHE = 'site-settings';

    public const DISK = 'local';

    /** Uploadable images. The signature is private: it is only ever embedded in generated reports. */
    public const ASSETS = ['logo', 'favicon', 'signature'];

    /** @return array<string, array{0: mixed, 1: list<string>}> key => [default, validation rules] */
    public static function fields(): array
    {
        $clinic = config('ehr.clinic');
        $phone = ['nullable', 'string', 'max:40', 'regex:/^[0-9+\-\s()]+$/'];

        return [
            'site_name' => [config('app.name', 'EHR-BD'), ['required', 'string', 'max:60']],
            'site_tagline' => ['Your health records, in one secure place.', ['nullable', 'string', 'max:120']],
            'login_headline' => ['Your health records, prescriptions and reports in one secure place.', ['nullable', 'string', 'max:160']],
            'login_subtitle' => ['For patients, doctors, pharmacy and lab.', ['nullable', 'string', 'max:300']],
            'help_desk_title' => ['Emergency support 24/7', ['nullable', 'string', 'max:60']],
            'help_desk_phone' => [null, $phone],
            'clinic_name' => [$clinic['name'] ?? null, ['nullable', 'string', 'max:120']],
            'clinic_tagline' => [$clinic['tagline'] ?? null, ['nullable', 'string', 'max:120']],
            'clinic_licence' => [$clinic['licence'] ?? null, ['nullable', 'string', 'max:120']],
            'address' => [$clinic['address'] ?? null, ['nullable', 'string', 'max:300']],
            'phone' => [$clinic['phone'] ?? null, $phone],
            'email' => [$clinic['email'] ?? null, ['nullable', 'email', 'max:120']],
            'website' => [$clinic['website'] ?? null, ['nullable', 'url:http,https', 'max:200']],
            'receipt_footer' => ['Thank you. Get well soon!', ['nullable', 'string', 'max:200']],
            'report_footer' => [null, ['nullable', 'string', 'max:300']],
            // Who signs lab reports (shown under the uploaded signature).
            'signatory_name' => [null, ['nullable', 'string', 'max:120']],
            'signatory_title' => [null, ['nullable', 'string', 'max:200']],
        ];
    }

    /** @return array<string, string|null> what has been saved */
    private function stored(): array
    {
        if (($cached = Cache::get(self::CACHE)) !== null) {
            return $cached;
        }

        try {
            $values = Setting::query()->pluck('value', 'key')->all();
        } catch (QueryException $e) {
            // No settings table yet (before migrating) or the database is unreachable: the page
            // shell must still load, so use the defaults and try again on the next request.
            report($e);

            return [];
        }
        Cache::forever(self::CACHE, $values);

        return $values;
    }

    public function get(string $key): ?string
    {
        $stored = $this->stored();
        if (array_key_exists($key, $stored)) {
            return $stored[$key] === '' ? null : $stored[$key];
        }

        return self::fields()[$key][0] ?? null;
    }

    /** Every text setting plus the image URLs. Nothing here is private: the login page shows it. */
    public function all(): array
    {
        $out = [];
        foreach (array_keys(self::fields()) as $key) {
            $out[$key] = $this->get($key);
        }

        return $out + ['logo_url' => $this->url('logo'), 'favicon_url' => $this->url('favicon')];
    }

    /** What administrators edit: everything public plus a preview of the private signature. */
    public function forAdmin(): array
    {
        return $this->all() + ['signature_preview' => $this->dataUri('signature')];
    }

    /** Save the given keys (unknown keys are ignored); empty values are saved as empty. */
    public function update(array $values): void
    {
        foreach (array_intersect_key($values, self::fields()) as $key => $value) {
            $this->put($key, $value === null ? null : trim((string) $value));
        }
        Audit::event('UPDATE', 'settings');
    }

    /** Store a new logo or favicon, removing the previous file. */
    public function setAsset(string $kind, string $path, string $mime): void
    {
        $previous = $this->get("{$kind}_path");
        $this->put("{$kind}_path", $path);
        $this->put("{$kind}_mime", $mime);
        if ($previous && $previous !== $path) {
            Storage::disk(self::DISK)->delete($previous);
        }
        Audit::event('UPDATE', 'settings');
    }

    public function removeAsset(string $kind): void
    {
        if ($path = $this->get("{$kind}_path")) {
            Storage::disk(self::DISK)->delete($path);
        }
        $this->put("{$kind}_path", null);
        $this->put("{$kind}_mime", null);
        Audit::event('UPDATE', 'settings');
    }

    /** @return array{path: string, mime: string}|null */
    public function asset(string $kind): ?array
    {
        $path = $this->get("{$kind}_path");

        return $path && Storage::disk(self::DISK)->exists($path)
            ? ['path' => $path, 'mime' => $this->get("{$kind}_mime") ?? 'application/octet-stream']
            : null;
    }

    /** Public URL; the ?v= part changes with the file, so browsers may cache it for long. */
    public function url(string $kind): ?string
    {
        $path = $this->get("{$kind}_path");

        return $path ? route('api.v1.site.asset', ['kind' => $kind]).'?v='.substr(md5($path), 0, 10) : null;
    }

    /** An uploaded image as a data: URI (embedded in PDFs and previews; never served by URL). */
    public function dataUri(string $kind): ?string
    {
        $asset = $this->asset($kind);

        return $asset ? 'data:'.$asset['mime'].';base64,'.base64_encode((string) Storage::disk(self::DISK)->get($asset['path'])) : null;
    }

    /** The letterhead for PDFs (lab reports, receipts, sales reports). */
    public function clinic(): array
    {
        return [
            'name' => $this->get('clinic_name') ?? $this->get('site_name'),
            'tagline' => $this->get('clinic_tagline'),
            'licence' => $this->get('clinic_licence'),
            'address' => $this->get('address'),
            'phone' => $this->get('phone'),
            'email' => $this->get('email'),
            'website' => $this->get('website'),
            // Embedded as data so the PDF renderer needs no network or file access.
            'logo' => $this->dataUri('logo'),
            'signature' => $this->dataUri('signature'),
            'signatory_name' => $this->get('signatory_name'),
            'signatory_title' => $this->get('signatory_title'),
        ];
    }

    private function put(string $key, ?string $value): void
    {
        Setting::query()->updateOrCreate(['key' => $key], ['value' => $value]);
        Cache::forget(self::CACHE);
    }
}
