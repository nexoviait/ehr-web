<?php

namespace App\Console\Commands;

use App\Enums\MedicineForm;
use App\Models\DrugProduct;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Loads the Bangladesh medicine reference list into `drug_products`.
 *
 * Source: Rahman & Khan (2024), "Medicinal Products in Bangladesh - A Dataset of Generic and Brand
 * Names, Dosage Strengths, and Manufacturers", Mendeley Data, v1, doi:10.17632/zhtvkny53n.1,
 * licensed CC BY 4.0. The downloaded file is checked against its published SHA-256 before use.
 * Rows are trimmed, whitespace is collapsed, forms are mapped, and exact duplicates are merged.
 */
class ImportDrugs extends Command
{
    protected $signature = 'drugs:import
        {--file= : Import a local CSV instead of downloading}
        {--fresh-download : Download again even if a verified copy is cached}';

    protected $description = 'Import the Bangladesh medicine reference list (brand, generic, strength, form, manufacturer)';

    private const SOURCE = 'mendeley:zhtvkny53n/v1';

    private const URL = 'https://data.mendeley.com/public-files/datasets/zhtvkny53n/files/5a89a3c5-57e9-4ddf-bcde-16f4a9ec5d5d/file_downloaded';

    private const SHA256 = '293036d5c24268c6526df4ae9ba59e3d80f40380b79bdf40859c83419b52a8fd';

    private const HEADER = ['genericName', 'brandName', 'packageMark', 'dosageType', 'strength', 'manufacturer'];

    public function handle(): int
    {
        $path = $this->option('file') ?: $this->download();
        if ($path === null) {
            return self::FAILURE;
        }

        $handle = fopen($path, 'r');
        if ($handle === false) {
            $this->error("Cannot read {$path}.");

            return self::FAILURE;
        }

        $header = array_map(fn ($h) => trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $h)), fgetcsv($handle, escape: '\\') ?: []);
        if ($header !== self::HEADER) {
            $this->error('Unexpected columns: '.implode(', ', $header).'. Expected: '.implode(', ', self::HEADER).'.');
            fclose($handle);

            return self::FAILURE;
        }

        $existing = DrugProduct::query()->pluck('id', 'fingerprint');
        $seen = [];
        $rows = [];
        $skipped = 0;
        $now = now();
        $clean = fn (?string $s) => trim(preg_replace('/\s+/u', ' ', (string) $s));

        while (($line = fgetcsv($handle, escape: '\\')) !== false) {
            if (count($line) !== count(self::HEADER)) {
                $skipped++;

                continue;
            }
            $r = array_combine(self::HEADER, $line);
            $brand = $clean($r['brandName']);
            $generic = $clean($r['genericName']);
            $dosage = $clean($r['dosageType']);
            $maker = $clean($r['manufacturer']);
            $strength = $clean($r['strength']) ?: null;

            if ($brand === '' || $generic === '' || $dosage === '' || $maker === '') {
                $skipped++;

                continue;
            }

            $fingerprint = DrugProduct::fingerprint($brand, $dosage, $strength, $maker);
            if (isset($seen[$fingerprint])) {
                $skipped++; // exact duplicate in the file

                continue;
            }
            $seen[$fingerprint] = true;

            $rows[] = [
                'id' => $existing[$fingerprint] ?? (string) Str::uuid7(),
                'brand_name' => Str::limit($brand, 120, ''),
                'generic_name' => Str::limit($generic, 255, ''),
                'strength' => $strength ? Str::limit($strength, 120, '') : null,
                'dosage_form' => Str::limit($dosage, 80, ''),
                'form' => MedicineForm::fromDosageForm($dosage)->value,
                'manufacturer' => Str::limit($maker, 150, ''),
                'source' => self::SOURCE,
                'fingerprint' => $fingerprint,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        fclose($handle);

        $updated = count(array_filter($rows, fn ($row) => isset($existing[$row['fingerprint']])));
        $imported = count($rows) - $updated;

        DB::transaction(function () use ($rows): void {
            foreach (array_chunk($rows, 500) as $chunk) {
                DrugProduct::query()->upsert($chunk, ['fingerprint'], ['brand_name', 'generic_name', 'strength', 'dosage_form', 'form', 'manufacturer', 'source', 'updated_at']);
            }
        });

        $this->info("Drug database: {$imported} imported, {$updated} updated, {$skipped} skipped (duplicates or incomplete rows).");
        $this->line(DrugProduct::ATTRIBUTION);

        return self::SUCCESS;
    }

    /** Downloads (or reuses) the dataset and verifies it against the published checksum. */
    private function download(): ?string
    {
        $path = storage_path('app/drug-data/mendeley-zhtvkny53n-v1.csv');

        if (! $this->option('fresh-download') && is_file($path) && hash_file('sha256', $path) === self::SHA256) {
            $this->line('Using the verified copy already downloaded.');

            return $path;
        }

        $this->line('Downloading the Bangladesh medicine dataset (CC BY 4.0) from Mendeley Data…');
        $response = Http::timeout(120)->retry(2, 2000, throw: false)->withUserAgent('EHR-BD drug importer')->get(self::URL);
        if (! $response->successful()) {
            $this->error("Download failed (HTTP {$response->status()}). Try again later, or pass --file=path/to.csv.");

            return null;
        }

        $body = $response->body();
        if (hash('sha256', $body) !== self::SHA256) {
            $this->error('Checksum mismatch: the downloaded file is not the published dataset. Nothing was imported.');

            return null;
        }

        @mkdir(dirname($path), 0775, true);
        file_put_contents($path, $body);

        return $path;
    }
}
