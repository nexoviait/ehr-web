<?php

namespace App\Support\ApiDocs;

/**
 * Reads the exported OpenAPI document into a flat, ready-to-print list of endpoints: method, path,
 * summary, auth, parameters, body fields (with type, rules and an example value) and responses.
 * Used by the Postman collection and the PDF guide so both always match the API.
 */
final class OpenApiReader
{
    private const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

    public function __construct(private readonly array $spec) {}

    public static function fromFile(string $path): self
    {
        return new self(json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR));
    }

    public function info(): array
    {
        return $this->spec['info'] ?? [];
    }

    /** @return list<string> group names in documentation order */
    public function groups(): array
    {
        return array_column($this->spec['tags'] ?? [], 'name');
    }

    /** @return list<array<string, mixed>> */
    public function endpoints(): array
    {
        $order = array_flip($this->groups());
        $out = [];

        foreach ($this->spec['paths'] ?? [] as $path => $operations) {
            foreach ($operations as $method => $op) {
                if (! in_array($method, self::METHODS, true)) {
                    continue;
                }
                $params = array_merge($operations['parameters'] ?? [], $op['parameters'] ?? []);
                $out[] = [
                    'group' => $op['tags'][0] ?? 'Other',
                    'method' => strtoupper($method),
                    'path' => $path,
                    'summary' => $this->oneLine($op['summary'] ?? ''),
                    'description' => trim($op['description'] ?? ''),
                    'public' => ($op['security'] ?? null) === [],
                    'path_params' => $this->params($params, 'path'),
                    'query' => $this->params($params, 'query'),
                    'body' => $this->body($op['requestBody'] ?? null),
                    'responses' => $this->responses($op['responses'] ?? []),
                ];
            }
        }

        usort($out, fn ($a, $b) => [$order[$a['group']] ?? 99, $a['path'], $a['method']] <=> [$order[$b['group']] ?? 99, $b['path'], $b['method']]);

        return $out;
    }

    // ---------------------------------------------------------------- pieces

    private function params(array $params, string $in): array
    {
        $rows = [];
        foreach ($params as $p) {
            $p = $this->deref($p);
            if (($p['in'] ?? null) !== $in) {
                continue;
            }
            $schema = $this->resolve($p['schema'] ?? []);
            $rows[] = [
                'name' => $p['name'],
                'type' => $this->typeOf($schema),
                'required' => (bool) ($p['required'] ?? false),
                'notes' => $this->notes($schema, $p['description'] ?? null),
                'example' => $this->example($p['name'], $schema),
            ];
        }

        return $rows;
    }

    private function body(?array $requestBody): ?array
    {
        if (! $requestBody) {
            return null;
        }
        $requestBody = $this->deref($requestBody);
        $content = $requestBody['content'] ?? [];
        $kind = isset($content['multipart/form-data']) ? 'multipart' : 'json';
        $schema = $this->resolve(($content['multipart/form-data'] ?? $content['application/json'] ?? reset($content) ?: [])['schema'] ?? []);
        $required = $schema['required'] ?? [];

        $fields = [];
        foreach ($schema['properties'] ?? [] as $name => $prop) {
            $prop = $this->resolve($prop);
            $fields[] = [
                'name' => $name,
                'type' => $this->typeOf($prop),
                'required' => in_array($name, $required, true),
                'notes' => $this->notes($prop),
                'example' => $this->example($name, $prop),
                'file' => ($prop['format'] ?? null) === 'binary' || ($prop['contentMediaType'] ?? null) === 'application/octet-stream',
            ];
        }

        return ['kind' => $kind, 'fields' => $fields];
    }

    private function responses(array $responses): array
    {
        $rows = [];
        foreach ($responses as $code => $response) {
            $response = $this->deref($response);
            $rows[] = ['code' => (string) $code, 'description' => $this->oneLine(str_replace('`', '', strip_tags($response['description'] ?? '')))];
        }
        usort($rows, fn ($a, $b) => $a['code'] <=> $b['code']);

        return $rows;
    }

    // ---------------------------------------------------------------- schema helpers

    private function deref(array $node): array
    {
        $seen = 0;
        while (isset($node['$ref']) && $seen++ < 20) {
            $target = $this->spec;
            foreach (explode('/', ltrim(substr($node['$ref'], 1), '/')) as $key) {
                $target = $target[$key] ?? [];
            }
            $node = $target + array_diff_key($node, ['$ref' => 1]);
        }

        return $node;
    }

    /** Follow $ref and merge allOf, so properties and required lists are in one place. */
    private function resolve(array $schema, int $depth = 0): array
    {
        $schema = $this->deref($schema);
        if ($depth > 8 || ! isset($schema['allOf'])) {
            return $schema;
        }
        $merged = array_diff_key($schema, ['allOf' => 1]);
        foreach ($schema['allOf'] as $part) {
            $part = $this->resolve($part, $depth + 1);
            $merged['properties'] = ($merged['properties'] ?? []) + ($part['properties'] ?? []);
            $merged['required'] = array_values(array_unique(array_merge($merged['required'] ?? [], $part['required'] ?? [])));
            $merged['type'] ??= $part['type'] ?? null;
        }

        return $merged;
    }

    private function typeOf(array $s): string
    {
        $types = (array) ($s['type'] ?? (isset($s['properties']) ? 'object' : 'string'));
        $nullable = in_array('null', $types, true);
        $type = implode(' | ', array_diff($types, ['null'])) ?: 'string';
        if ($type === 'array') {
            $type = 'array of '.$this->typeOf($this->resolve($s['items'] ?? []));
        } elseif (! empty($s['format']) && $s['format'] !== 'binary') {
            $type .= " ({$s['format']})";
        } elseif (($s['format'] ?? null) === 'binary') {
            $type = 'file';
        }

        return $type.($nullable ? ', nullable' : '');
    }

    private function notes(array $s, ?string $description = null): string
    {
        $bits = [];
        if ($d = $description ?? ($s['description'] ?? null)) {
            $bits[] = $this->oneLine($d);
        }
        if (! empty($s['enum'])) {
            $bits[] = 'One of: '.implode(', ', array_map(fn ($v) => var_export($v, true), array_filter($s['enum'], fn ($v) => $v !== null)));
        }
        foreach (['minLength' => 'min length', 'maxLength' => 'max length', 'minimum' => 'min', 'maximum' => 'max', 'maxItems' => 'max items'] as $key => $label) {
            if (isset($s[$key])) {
                $bits[] = "{$label} {$s[$key]}";
            }
        }
        if (array_key_exists('default', $s)) {
            $bits[] = 'default '.json_encode($s['default']);
        }

        return implode('. ', array_map(fn ($b) => rtrim($b, '.'), $bits));
    }

    /** A realistic value for a field: the documented example, else one guessed from the name and type. */
    public function example(string $name, array $s): mixed
    {
        $s = $this->resolve($s);
        if (isset($s['examples'][0])) {
            return $s['examples'][0];
        }
        if (array_key_exists('example', $s)) {
            return $s['example'];
        }
        if (! empty($s['enum'])) {
            return array_values(array_filter($s['enum'], fn ($v) => $v !== null))[0] ?? null;
        }

        $byName = [
            'email' => '{{email}}', 'password' => '{{password}}', 'password_confirmation' => '{{password}}', 'current_password' => '{{password}}',
            'device_name' => 'Postman', 'name' => 'Karim Mia', 'phone' => '+8801711000000', 'reason' => 'Fever and cough for 3 days',
            'code' => 'RX-7K3P9Q', 'search' => '', 'note' => '', 'notes' => '', 'vaccine' => 'Hepatitis B', 'test_name' => 'Complete Blood Count',
            'medication' => 'Napa 500mg', 'dosage' => '1+0+1', 'duration' => '5 days', 'diagnosis' => 'Viral fever',
        ];
        if (array_key_exists($name, $byName)) {
            return $byName[$name];
        }

        $types = array_diff((array) ($s['type'] ?? 'string'), ['null']);
        $type = reset($types) ?: 'string';

        return match (true) {
            ($s['format'] ?? null) === 'date' => now(config('app.clinic_timezone'))->addDay()->toDateString(),
            ($s['format'] ?? null) === 'date-time' => now()->addDays(2)->setTime(4, 0)->toIso8601String(),
            ($s['format'] ?? null) === 'uuid', str_ends_with($name, '_id') => '',
            ($s['format'] ?? null) === 'email' => '{{email}}',
            $type === 'integer' => (int) ($s['minimum'] ?? 1),
            $type === 'number' => 0,
            $type === 'boolean' => false,
            $type === 'array' => isset($s['items']) && in_array('object', (array) ($this->resolve($s['items'])['type'] ?? []), true)
                ? [$this->objectExample($this->resolve($s['items']))] : [],
            $type === 'object' => $this->objectExample($s),
            default => '',
        };
    }

    private function objectExample(array $s): array
    {
        $out = [];
        foreach ($s['properties'] ?? [] as $name => $prop) {
            $out[$name] = $this->example($name, $prop);
        }

        return $out;
    }

    private function oneLine(string $text): string
    {
        // Markdown code ticks read as noise in Postman and the PDF.
        return trim(preg_replace('/\s+/', ' ', str_replace('`', '', $text)));
    }
}
