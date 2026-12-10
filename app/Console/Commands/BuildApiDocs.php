<?php

namespace App\Console\Commands;

use App\Support\ApiDocs\OpenApiReader;
use App\Support\ApiDocs\PostmanCollection;
use App\Support\SiteSettings;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use League\CommonMark\Extension\Table\TableExtension;

/**
 * Everything a developer needs, from one command: the OpenAPI file, a Postman collection and
 * environment, the endpoint index in docs/api/README.md, and a PDF guide. Run it after changing the API.
 */
class BuildApiDocs extends Command
{
    protected $signature = 'api:docs
        {--skip-export : Use the existing docs/api/openapi.json instead of regenerating it}
        {--output=docs/api : Folder for the generated files}';

    protected $description = 'Build the API docs: OpenAPI, Postman collection + environment, README endpoint index and PDF guide';

    public function handle(SiteSettings $site): int
    {
        if (! $this->option('skip-export')) {
            $this->call('scramble:export');
        }

        $out = $this->option('output');
        $out = str_starts_with($out, DIRECTORY_SEPARATOR) || preg_match('/^[A-Za-z]:[\\\\\/]/', $out) ? $out : base_path($out);
        File::ensureDirectoryExists($out);

        $api = OpenApiReader::fromFile(base_path('docs/api/openapi.json'));
        $name = $site->get('site_name') ?: 'EHR-BD';
        $baseUrl = rtrim(config('app.url'), '/').'/api/v1';
        $slug = Str::slug($name, '-') === 'ehr-bd' ? 'EHR-BD' : Str::slug($name, '-');

        // Postman
        $postman = new PostmanCollection($api, $name, $baseUrl);
        File::put("{$out}/{$slug}.postman_collection.json", json_encode($postman->collection(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        File::put("{$out}/{$slug}.postman_environment.json", json_encode($postman->environment(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

        // The guide's endpoint index (only for the real docs folder)
        $guide = base_path('docs/api/README.md');
        if (realpath($out) === realpath(base_path('docs/api'))) {
            File::put($guide, preg_replace('/<!-- endpoint-index:start -->.*<!-- endpoint-index:end -->/s',
                "<!-- endpoint-index:start -->\n".$this->index($api).'<!-- endpoint-index:end -->', File::get($guide)));
        }

        // PDF
        @ini_set('memory_limit', '1024M');
        $markdown = preg_replace(['/^# .*\n/', '/## 6\. Endpoint index.*$/s'], '', File::get($guide));
        $markdown = preg_replace('/^---\s*$/m', '', $markdown);
        $pdf = Pdf::loadView('docs.api-guide', [
            'name' => $name,
            'version' => $api->info()['version'] ?? '1.0.0',
            'baseUrl' => $baseUrl,
            'guide' => Str::markdown($markdown, ['html_input' => 'strip'], [new TableExtension]),
            'groups' => collect($api->endpoints())->groupBy('group'),
            'generated' => now(config('app.clinic_timezone'))->format('j F Y'),
        ])->setPaper('a4');
        $pdf->save("{$out}/{$slug}-API-Guide.pdf");

        $count = count($api->endpoints());
        $this->info("Built docs for {$count} endpoints in {$out}:");
        foreach (["{$slug}.postman_collection.json", "{$slug}.postman_environment.json", "{$slug}-API-Guide.pdf"] as $file) {
            $this->line("  - {$file}");
        }

        return self::SUCCESS;
    }

    private function index(OpenApiReader $api): string
    {
        $md = '';
        foreach (collect($api->endpoints())->groupBy('group') as $group => $endpoints) {
            $md .= "### {$group}\n\n| Method | Path | What it does |\n|---|---|---|\n";
            foreach ($endpoints as $e) {
                $md .= "| `{$e['method']}` | `{$e['path']}` | ".str_replace('|', '\|', $e['summary']).($e['public'] ? ' *(public)*' : '')." |\n";
            }
            $md .= "\n";
        }

        return $md;
    }
}
