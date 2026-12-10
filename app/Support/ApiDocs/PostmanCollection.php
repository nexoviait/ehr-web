<?php

namespace App\Support\ApiDocs;

/**
 * A Postman v2.1 collection from the OpenAPI document: one folder per group, one request per
 * endpoint with example bodies, bearer auth from {{token}}, and sign-in requests that store the
 * token automatically, so a developer can sign in once and then run any request (or all of them).
 */
final class PostmanCollection
{
    private const SAVE_TOKEN = [
        'const body = pm.response.json();',
        'if (body.token) {',
        "    pm.environment.set('token', body.token);",
        "    pm.collectionVariables.set('token', body.token);",
        "    console.log('Signed in as ' + (body.data && body.data.email) + ' (' + (body.data && body.data.roles) + ')');",
        '}',
        "pm.test('Signed in and received a token', () => pm.expect(body.token).to.be.a('string'));",
    ];

    private const CHECK_JSON = [
        "pm.test('Answers with JSON', () => pm.response.to.have.header('Content-Type'));",
        "pm.test('No server error', () => pm.expect(pm.response.code).to.be.below(500));",
    ];

    public function __construct(private readonly OpenApiReader $api, private readonly string $name, private readonly string $baseUrl) {}

    public function collection(): array
    {
        $folders = [];
        foreach ($this->api->endpoints() as $e) {
            $folders[$e['group']][] = $this->request($e);
        }

        $intro = implode("\n", [
            'How to use:',
            '1. Import this collection and the environment file, then pick the environment (top right).',
            '2. Set `email` and `password` in the environment to an account (see the demo accounts in the README).',
            '3. Run **Authentication → Sign in and get a bearer token**. The token is saved automatically.',
            '4. Every other request now sends it. Fill in IDs (e.g. `:patient`) from earlier responses.',
            '5. To check everything at once: right-click the collection → Run collection.',
            '   Do full runs against a TEST database: the collection also creates, changes and deletes data.',
        ]);

        return [
            'info' => [
                'name' => "{$this->name} API",
                'description' => trim(($this->api->info()['description'] ?? '')."\n\n".$intro),
                'schema' => 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
                'version' => $this->api->info()['version'] ?? '1.0.0',
            ],
            'auth' => ['type' => 'bearer', 'bearer' => [['key' => 'token', 'value' => '{{token}}', 'type' => 'string']]],
            'event' => [['listen' => 'test', 'script' => ['type' => 'text/javascript', 'exec' => self::CHECK_JSON]]],
            'variable' => [['key' => 'base_url', 'value' => $this->baseUrl]],
            'item' => array_map(fn ($group) => ['name' => $group, 'item' => $folders[$group]], array_keys($folders)),
        ];
    }

    public function environment(): array
    {
        return [
            'name' => "{$this->name} (local)",
            'values' => [
                ['key' => 'base_url', 'value' => $this->baseUrl, 'type' => 'default', 'enabled' => true],
                ['key' => 'email', 'value' => 'patient@example.test', 'type' => 'default', 'enabled' => true],
                ['key' => 'password', 'value' => 'password', 'type' => 'secret', 'enabled' => true],
                ['key' => 'token', 'value' => '', 'type' => 'secret', 'enabled' => true],
            ],
            '_postman_variable_scope' => 'environment',
        ];
    }

    private function request(array $e): array
    {
        $segments = array_values(array_filter(explode('/', preg_replace('/\{(\w+)\}/', ':$1', $e['path']))));
        $url = [
            'raw' => '{{base_url}}/'.implode('/', $segments),
            'host' => ['{{base_url}}'],
            'path' => $segments,
        ];
        if ($e['path_params']) {
            $url['variable'] = array_map(fn ($p) => ['key' => $p['name'], 'value' => '', 'description' => $p['notes'] ?: "The {$p['name']} ID"], $e['path_params']);
        }
        if ($e['query']) {
            $url['query'] = array_map(fn ($q) => [
                'key' => $q['name'],
                'value' => is_scalar($q['example']) ? (string) $q['example'] : '',
                'description' => trim(($q['required'] ? 'Required. ' : '').$q['notes']),
                'disabled' => ! $q['required'],
            ], $e['query']);
        }

        $request = [
            'method' => $e['method'],
            'header' => [['key' => 'Accept', 'value' => 'application/json']],
            'url' => $url,
            'description' => trim($e['summary']."\n\n".$e['description']."\n\n".($e['public'] ? 'No sign-in needed.' : 'Needs a bearer token.')),
        ];
        if ($e['public']) {
            $request['auth'] = ['type' => 'noauth'];
        }
        if ($body = $this->body($e['body'])) {
            $request['body'] = $body;
            if ($body['mode'] === 'raw') {
                $request['header'][] = ['key' => 'Content-Type', 'value' => 'application/json'];
            }
        }

        $item = ['name' => rtrim($e['summary'], '.') ?: "{$e['method']} {$e['path']}", 'request' => $request];
        if ($e['method'] === 'POST' && in_array($e['path'], ['/auth/token', '/auth/register'], true)) {
            $item['event'] = [['listen' => 'test', 'script' => ['type' => 'text/javascript', 'exec' => self::SAVE_TOKEN]]];
        }

        return $item;
    }

    private function body(?array $body): ?array
    {
        if (! $body || ! $body['fields']) {
            return null;
        }
        if ($body['kind'] === 'multipart') {
            return ['mode' => 'formdata', 'formdata' => array_map(fn ($f) => $f['file']
                ? ['key' => $f['name'], 'type' => 'file', 'src' => [], 'description' => $f['notes']]
                : ['key' => $f['name'], 'type' => 'text', 'value' => is_scalar($f['example']) ? (string) $f['example'] : json_encode($f['example']), 'description' => $f['notes'], 'disabled' => ! $f['required']],
                $body['fields'])];
        }

        $json = [];
        foreach ($body['fields'] as $f) {
            $json[$f['name']] = $f['example'];
        }

        return [
            'mode' => 'raw',
            'raw' => json_encode($json, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            'options' => ['raw' => ['language' => 'json']],
        ];
    }
}
