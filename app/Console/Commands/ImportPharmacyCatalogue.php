<?php

namespace App\Console\Commands;

use App\Enums\MedicineForm;
use App\Models\DrugProduct;
use App\Models\Medicine;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Copies every product from the Bangladesh drug database into the pharmacy catalogue, with no
 * stock and no price. Stock arrives through purchases; the pharmacist sets each MRP. Items the
 * pharmacy already has are left untouched, so running it again only adds what is new.
 */
class ImportPharmacyCatalogue extends Command
{
    protected $signature = 'pharmacy:import-catalogue';

    protected $description = 'Add every registered medicine to the pharmacy catalogue (zero stock, price to be set)';

    /**
     * Generics commonly sold without a prescription in Bangladesh. Deliberately short: anything
     * not listed is prescription-only until the pharmacist marks it OTC. Injections never are.
     */
    private const OTC_GENERICS = [
        'paracetamol', 'oral rehydration', 'cetirizine', 'levocetirizine', 'fexofenadine', 'loratadine', 'desloratadine',
        'multivitamin', 'vitamin b', 'vitamin c', 'vitamin d', 'calcium carbonate', 'zinc sulphate', 'zinc sulfate',
        'antacid', 'simethicone', 'aluminium hydroxide', 'magnesium hydroxide', 'chloroxylenol', 'povidone iodine', 'chlorhexidine',
    ];

    public function handle(): int
    {
        if (! DrugProduct::query()->exists()) {
            $this->error('The drug database is empty. Run `php artisan drugs:import` first.');

            return self::FAILURE;
        }

        $norm = fn (?string $s) => preg_replace('/\s+/', '', mb_strtolower((string) $s));
        $known = [];        // name|strength|form|maker of everything already in the catalogue
        $handMade = [];     // name|strength|form of items added by hand (no maker check: their maker text may differ)
        $linked = [];       // drug products already copied
        Medicine::query()->get(['name', 'strength', 'form', 'manufacturer', 'drug_product_id'])->each(function (Medicine $m) use (&$known, &$handMade, &$linked, $norm): void {
            $base = $norm($m->name).'|'.$norm($m->strength).'|'.$m->form->value;
            $known[$base.'|'.$norm($m->manufacturer)] = true;
            if ($m->drug_product_id === null) {
                $handMade[$base] = true;
            } else {
                $linked[$m->drug_product_id] = true;
            }
        });

        $added = 0;
        $skipped = 0;
        $now = now();

        DrugProduct::query()->orderBy('brand_name')->chunk(1000, function ($products) use (&$known, $handMade, $linked, $norm, &$added, &$skipped, $now): void {
            $rows = [];
            foreach ($products as $p) {
                $base = $norm($p->brand_name).'|'.$norm($p->strength).'|'.$p->form->value;
                $key = $base.'|'.$norm($p->manufacturer);
                if (isset($linked[$p->id]) || isset($known[$key]) || isset($handMade[$base])) {
                    $skipped++;

                    continue;
                }
                $known[$key] = true;
                $rows[] = [
                    'id' => (string) Str::uuid7(),
                    'drug_product_id' => $p->id,
                    'name' => Str::limit($p->brand_name, 200, ''),
                    'generic_name' => Str::limit($p->generic_name, 200, ''),
                    'strength' => $p->strength ? Str::limit($p->strength, 60, '') : null,
                    'form' => $p->form->value,
                    'manufacturer' => Str::limit($p->manufacturer, 150, ''),
                    'barcode' => null,
                    'sale_price' => '0.00',
                    'reorder_level' => 10,
                    'is_otc' => $this->isOtc($p->generic_name, $p->form),
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
            if ($rows) {
                DB::table('medicines')->insert($rows);
                $added += count($rows);
            }
        });

        $this->info("Pharmacy catalogue: {$added} added, {$skipped} already in the catalogue.");
        if ($added) {
            $this->line('New items have no stock and MRP 0.00: set the price when you first receive them.');
        }

        return self::SUCCESS;
    }

    private function isOtc(string $generic, MedicineForm $form): bool
    {
        if (in_array($form, [MedicineForm::Injection, MedicineForm::Saline], true)) {
            return false;
        }
        $g = mb_strtolower($generic);

        foreach (self::OTC_GENERICS as $otc) {
            if (str_contains($g, $otc)) {
                return true;
            }
        }

        return false;
    }
}
