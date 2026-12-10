<?php

namespace Database\Seeders;

use App\Actions\Pharmacy\ReceivePurchase;
use App\Models\Medicine;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

/**
 * A small, realistic Bangladeshi pharmacy catalogue with stock from two suppliers: some lines low,
 * one batch close to expiry, so every dashboard alert has something to show. Safe to run again.
 */
class DemoPharmacySeeder extends Seeder
{
    /** [brand, generic, strength, form, MRP, reorder level, OTC, qty, cost, months to expiry] */
    private const CATALOGUE = [
        ['Napa', 'Paracetamol', '500mg', 'tablet', '1.20', 100, true, 600, '0.80', 18],
        ['Ace', 'Paracetamol', '500mg', 'tablet', '1.20', 100, true, 300, '0.82', 20],
        ['Fexo', 'Fexofenadine', '120mg', 'tablet', '8.00', 40, true, 120, '6.10', 14],
        ['Sergel', 'Esomeprazole', '20mg', 'capsule', '7.00', 60, false, 200, '5.20', 16],
        ['Seclo', 'Omeprazole', '20mg', 'capsule', '6.00', 60, false, 45, '4.40', 2],
        ['Orsaline-N', 'Oral Rehydration Salts', null, 'sachet', '6.00', 50, true, 150, '4.50', 24],
        ['Alatrol', 'Cetirizine', '10mg', 'tablet', '3.00', 50, true, 240, '2.10', 22],
        ['Moxacil', 'Amoxicillin', '250mg', 'capsule', '4.50', 60, false, 30, '3.20', 12],
        ['Comet', 'Metformin', '500mg', 'tablet', '4.00', 100, false, 400, '2.90', 18],
        ['Atova', 'Atorvastatin', '10mg', 'tablet', '10.00', 60, false, 150, '7.50', 20],
        ['Amdocal', 'Amlodipine', '5mg', 'tablet', '5.00', 60, false, 200, '3.60', 20],
        ['Motigut', 'Domperidone', '10mg', 'tablet', '3.00', 50, true, 180, '2.10', 15],
        ['Monas', 'Montelukast', '10mg', 'tablet', '16.00', 30, false, 90, '12.00', 18],
        ['Azithrocin', 'Azithromycin', '500mg', 'tablet', '40.00', 20, false, 12, '31.00', 10],
        ['Azmasol', 'Salbutamol', '100mcg', 'inhaler', '250.00', 5, false, 6, '200.00', 16],
        ['Savlon Liquid', 'Chloroxylenol', '100ml', 'other', '85.00', 10, true, 24, '65.00', 30],
    ];

    public function run(): void
    {
        if (Supplier::query()->where('name', 'like', '%(demo)')->exists()) {
            return; // the demo stock is already in
        }

        $pharmacist = User::where('email', 'pharmacy@example.test')->first();
        $square = Supplier::create(['name' => 'Square Pharmaceuticals Depot (demo)', 'contact_person' => 'Rafiq Ahmed', 'phone' => '01711000001', 'address' => 'Tejgaon, Dhaka']);
        $beximco = Supplier::create(['name' => 'Beximco Pharma Distributor (demo)', 'contact_person' => 'Sumaiya Khan', 'phone' => '01811000002', 'address' => 'Mohakhali, Dhaka']);

        $lines = [$square->id => [], $beximco->id => []];
        foreach (self::CATALOGUE as $i => [$name, $generic, $strength, $form, $mrp, $reorder, $otc, $qty, $cost, $months]) {
            $medicine = Medicine::create([
                'name' => $name, 'generic_name' => $generic, 'strength' => $strength, 'form' => $form,
                'manufacturer' => $i % 2 ? 'Beximco Pharmaceuticals' : 'Square Pharmaceuticals',
                'sale_price' => $mrp, 'reorder_level' => $reorder, 'is_otc' => $otc,
            ]);
            $lines[$i % 2 ? $beximco->id : $square->id][] = [
                'medicine_id' => $medicine->id, 'batch_no' => strtoupper(substr($name, 0, 3)).'-'.(2400 + $i),
                'expires_on' => now()->addMonths($months)->toDateString(), 'quantity' => $qty, 'unit_cost' => $cost,
            ];
        }

        if ($pharmacist) {
            Auth::setUser($pharmacist); // ledger entries are attributed to the demo pharmacist
        }
        foreach ($lines as $supplierId => $items) {
            app(ReceivePurchase::class)->handle($pharmacist ?? User::first(), [
                'supplier_id' => $supplierId, 'invoice_no' => 'DEMO-'.random_int(1000, 9999),
                'purchased_on' => now()->subDays(10)->toDateString(), 'items' => $items,
            ]);
        }
    }
}
