<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\DrugProduct;
use App\Models\Medicine;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Search the Bangladesh drug database by brand or generic. Brand-name matches come first (what
 * people usually type), then generic matches. Each result says whether the pharmacy already
 * stocks that product, so it can be picked or added to the catalogue.
 */
#[Group('Site and reference data', weight: 2)]
class DrugProductController extends Controller
{
    /** Search the Bangladesh drug database by brand or generic name (clinical staff). */
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['required', 'string', 'min:2', 'max:100'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ], ['search.min' => 'Type at least 2 letters.']);

        $term = trim($data['search']);
        $limit = $data['limit'] ?? 20;
        $prefix = str_replace(['%', '_'], ['\%', '\_'], $term).'%';
        $contains = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';

        $products = DrugProduct::query()
            ->where(fn ($q) => $q->where('brand_name', 'like', $prefix)->orWhere('generic_name', 'like', $contains))
            ->orderByRaw('case when brand_name like ? then 0 when generic_name like ? then 1 else 2 end', [$prefix, $prefix])
            ->orderBy('brand_name')
            // Within a brand, the forms prescribed most often first.
            ->orderByRaw("case when form in ('tablet', 'capsule') then 0 when form in ('syrup', 'suspension') then 1 else 2 end")
            ->orderBy('strength')
            ->limit($limit)
            ->get();

        // Which of these the pharmacy already stocks: same brand, strength and counter form.
        $norm = fn (?string $s) => preg_replace('/\s+/', '', mb_strtolower((string) $s));
        $stocked = Medicine::query()
            ->whereIn('name', $products->pluck('brand_name')->unique())
            ->get(['id', 'name', 'strength', 'form'])
            ->keyBy(fn (Medicine $m) => $norm($m->name).'|'.$norm($m->strength).'|'.$m->form->value);

        return response()->json([
            'data' => $products->map(fn (DrugProduct $p) => [
                'id' => $p->id,
                'brand_name' => $p->brand_name,
                'generic_name' => $p->generic_name,
                'strength' => $p->strength,
                'dosage_form' => $p->dosage_form,
                'form' => $p->form->value,
                'manufacturer' => $p->manufacturer,
                'display_name' => $p->displayName(),
                'in_catalogue' => $stocked->get($norm($p->brand_name).'|'.$norm($p->strength).'|'.$p->form->value)?->id,
            ])->values(),
            'attribution' => DrugProduct::ATTRIBUTION,
        ]);
    }
}
