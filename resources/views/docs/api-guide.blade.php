@php
    $methodColor = ['GET' => '#1d6fd1', 'POST' => '#13865a', 'PUT' => '#b26b00', 'PATCH' => '#b26b00', 'DELETE' => '#c62839'];
    $total = $groups->flatten(1)->count();
    $example = function (array $e): ?string {
        if (! $e['body'] || ! $e['body']['fields']) return null;
        if ($e['body']['kind'] === 'multipart') {
            return collect($e['body']['fields'])->map(fn ($f) => $f['name'].'='.($f['file'] ? '@file.pdf' : (is_scalar($f['example']) ? $f['example'] : json_encode($f['example']))))->implode("\n");
        }
        $json = [];
        foreach ($e['body']['fields'] as $f) { $json[$f['name']] = $f['example']; }
        return json_encode($json, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    };
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $name }} API Developer Guide</title>
<style>
    @page { margin: 56px 48px 60px 48px; }
    body { font-family: "DejaVu Sans", sans-serif; font-size: 9.5px; color: #1f2430; line-height: 1.5; }
    h1, h2, h3, h4 { color: #11151c; margin: 0; }
    a { color: #c81e3a; text-decoration: none; }
    code { font-family: "DejaVu Sans Mono", monospace; font-size: 8.6px; background: #f3f1f1; padding: 0 2px; }
    pre { font-family: "DejaVu Sans Mono", monospace; font-size: 8px; background: #f6f4f4; border: 1px solid #e6e1e1; padding: 7px 9px; white-space: pre-wrap; word-wrap: break-word; margin: 6px 0; }
    pre code { background: none; padding: 0; }
    table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; }
    th { text-align: left; background: #f3f1f1; font-size: 8.4px; text-transform: uppercase; letter-spacing: .4px; color: #5d6370; }
    th, td { border: 1px solid #e3dede; padding: 4px 6px; vertical-align: top; }
    .footer { position: fixed; bottom: -40px; left: 0; right: 0; font-size: 8px; color: #8a8f99; border-top: 1px solid #e6e1e1; padding-top: 5px; }
    .footer .page:after { content: counter(page); }
    .break { page-break-after: always; }

    /* cover */
    .cover { padding-top: 150px; }
    .brand { display: inline-block; background: #c81e3a; color: #fff; font-weight: bold; font-size: 13px; padding: 6px 12px; border-radius: 6px; }
    .cover h1 { font-size: 34px; margin-top: 26px; line-height: 1.15; }
    .cover .lead { font-size: 13px; color: #4a505c; margin-top: 12px; }
    .facts { margin-top: 40px; width: 70%; }
    .facts td { border: none; border-bottom: 1px solid #ece7e7; padding: 7px 0; font-size: 10.5px; }
    .facts td.k { color: #7a808b; width: 35%; }

    /* contents */
    .toc td { border: none; border-bottom: 1px dotted #d9d3d3; padding: 5px 0; font-size: 10.5px; }

    /* guide */
    .guide h2 { font-size: 16px; margin: 18px 0 6px; padding-bottom: 4px; border-bottom: 2px solid #c81e3a; }
    .guide h3 { font-size: 12px; margin: 12px 0 4px; }
    .guide p, .guide li { font-size: 9.5px; }
    .guide ul, .guide ol { padding-left: 16px; margin: 4px 0; }

    /* reference */
    .group-title { font-size: 18px; margin: 0 0 4px; padding-bottom: 5px; border-bottom: 2px solid #c81e3a; }
    .group-sub { color: #7a808b; margin-bottom: 10px; }
    .ep { border: 1px solid #e3dede; border-radius: 6px; padding: 8px 10px 4px; margin: 0 0 10px; page-break-inside: avoid; }
    .ep-head { font-family: "DejaVu Sans Mono", monospace; font-size: 10.5px; font-weight: bold; }
    .method { color: #fff; font-size: 8.5px; padding: 2px 6px; border-radius: 3px; margin-right: 6px; }
    .summary { font-size: 10.5px; font-weight: bold; margin: 5px 0 1px; }
    .desc { color: #4a505c; margin: 2px 0; }
    .auth { font-size: 8px; padding: 1px 6px; border-radius: 8px; margin-left: 6px; font-family: "DejaVu Sans", sans-serif; font-weight: normal; }
    .auth.public { background: #e7f6ee; color: #13865a; }
    .auth.token { background: #fdf0e3; color: #a35a00; }
    .label { font-size: 8.4px; font-weight: bold; text-transform: uppercase; letter-spacing: .4px; color: #5d6370; margin-top: 6px; }
    .req { color: #c81e3a; font-weight: bold; }
    table.codes td { border: none; border-bottom: 1px solid #f0ecec; padding: 2px 6px; }
    .code-ok { color: #13865a; font-weight: bold; } .code-err { color: #c62839; font-weight: bold; }
</style>
</head>
<body>
<div class="footer"><table style="margin:0;border:none"><tr>
    <td style="border:none;padding:0">{{ $name }} API Developer Guide · v{{ $version }}</td>
    <td style="border:none;padding:0;text-align:right">Page <span class="page"></span></td>
</tr></table></div>

{{-- Cover --}}
<div class="cover">
    <span class="brand">{{ $name }}</span>
    <h1>API Developer Guide</h1>
    <p class="lead">Everything needed to build a mobile app or integration on the {{ $name }} electronic health records API.</p>
    <table class="facts">
        <tr><td class="k">API version</td><td>{{ $version }}</td></tr>
        <tr><td class="k">Base URL</td><td><code>{{ $baseUrl }}</code></td></tr>
        <tr><td class="k">Endpoints</td><td>{{ $total }} in {{ $groups->count() }} groups</td></tr>
        <tr><td class="k">Authentication</td><td>Bearer token (<code>POST /auth/token</code>)</td></tr>
        <tr><td class="k">Interactive reference</td><td><code>/docs/api</code> on the server</td></tr>
        <tr><td class="k">Postman</td><td>Collection and environment files supplied with this guide</td></tr>
        <tr><td class="k">Generated</td><td>{{ $generated }}</td></tr>
    </table>
</div>
<div class="break"></div>

{{-- Contents --}}
<h2 class="group-title">Contents</h2>
<table class="toc">
    <tr><td><b>Part 1. Guide</b>: signing in, roles, conventions, rate limits, common flows</td><td style="text-align:right"></td></tr>
    <tr><td><b>Part 2. Endpoint reference</b></td><td></td></tr>
    @foreach ($groups as $group => $endpoints)
        <tr><td style="padding-left:14px">{{ $group }}</td><td style="text-align:right;color:#7a808b">{{ $endpoints->count() }} endpoints</td></tr>
    @endforeach
</table>
<div class="break"></div>

{{-- Part 1 --}}
<h2 class="group-title">Part 1. Guide</h2>
<div class="guide">{!! $guide !!}</div>
<div class="break"></div>

{{-- Part 2 --}}
@foreach ($groups as $group => $endpoints)
    <h2 class="group-title">{{ $group }}</h2>
    <p class="group-sub">{{ $endpoints->count() }} endpoints · paths are relative to <code>{{ $baseUrl }}</code></p>

    @foreach ($endpoints as $e)
        <div class="ep">
            <div class="ep-head">
                <span class="method" style="background: {{ $methodColor[$e['method']] ?? '#555' }}">{{ $e['method'] }}</span>{{ $e['path'] }}
                <span class="auth {{ $e['public'] ? 'public' : 'token' }}">{{ $e['public'] ? 'Public' : 'Bearer token' }}</span>
            </div>
            <p class="summary">{{ $e['summary'] }}</p>
            @if ($e['description'])<p class="desc">{{ \Illuminate\Support\Str::of($e['description'])->replaceMatches('/\s+/', ' ') }}</p>@endif

            @foreach (['path_params' => 'Path parameters', 'query' => 'Query parameters'] as $key => $label)
                @if ($e[$key])
                    <div class="label">{{ $label }}</div>
                    <table>
                        <tr><th style="width:24%">Name</th><th style="width:20%">Type</th><th>Notes</th></tr>
                        @foreach ($e[$key] as $p)
                            <tr><td><code>{{ $p['name'] }}</code>@if ($p['required']) <span class="req">*</span>@endif</td><td>{{ $p['type'] }}</td><td>{{ $p['notes'] }}</td></tr>
                        @endforeach
                    </table>
                @endif
            @endforeach

            @if ($e['body'] && $e['body']['fields'])
                <div class="label">Request body ({{ $e['body']['kind'] === 'multipart' ? 'multipart/form-data' : 'JSON' }}) · <span class="req">*</span> required</div>
                <table>
                    <tr><th style="width:24%">Field</th><th style="width:20%">Type</th><th>Notes</th></tr>
                    @foreach ($e['body']['fields'] as $f)
                        <tr><td><code>{{ $f['name'] }}</code>@if ($f['required']) <span class="req">*</span>@endif</td><td>{{ $f['type'] }}</td><td>{{ $f['notes'] }}</td></tr>
                    @endforeach
                </table>
                <div class="label">Example</div>
                <pre><code>{{ $example($e) }}</code></pre>
            @endif

            <div class="label">Responses</div>
            <table class="codes">
                @foreach ($e['responses'] as $r)
                    <tr><td style="width:12%" class="{{ (int) $r['code'] < 400 ? 'code-ok' : 'code-err' }}">{{ $r['code'] }}</td><td>{{ $r['description'] ?: '' }}</td></tr>
                @endforeach
            </table>
        </div>
    @endforeach
    @if (! $loop->last)<div class="break"></div>@endif
@endforeach
</body>
</html>
