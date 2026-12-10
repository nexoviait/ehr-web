<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Http\Requests\Pharmacy\MedicineRequest;
use App\Http\Resources\Pharmacy\MedicineResource;
use App\Models\Medicine;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/** The medicine catalogue with live stock levels. */
#[Group('Pharmacy', weight: 8)]
class MedicineController extends Controller
{
    /** Search the pharmacy catalogue with stock levels; filter low, out, expiring or in stock. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'stock' => ['sometimes', 'nullable', Rule::in(['low', 'out', 'expiring', 'in'])],
            'otc' => ['sometimes', 'boolean'],
            'include_inactive' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:200'],
        ]);
        $search = trim((string) ($filters['search'] ?? ''));

        $medicines = Medicine::query()
            ->withStock()
            ->unless($request->boolean('include_inactive'), fn (Builder $q) => $q->where('is_active', true))
            ->when($search !== '', fn (Builder $q) => $q->search($search))
            ->when($request->has('otc'), fn (Builder $q) => $q->where('is_otc', $request->boolean('otc')))
            ->when(($filters['stock'] ?? null) === 'low', fn (Builder $q) => $q->stocked()->lowStock())
            ->when(($filters['stock'] ?? null) === 'out', fn (Builder $q) => $q->stocked()->outOfStock())
            ->when(($filters['stock'] ?? null) === 'expiring', fn (Builder $q) => $q->expiringSoon())
            ->when(($filters['stock'] ?? null) === 'in', fn (Builder $q) => $q->whereNot(fn (Builder $w) => $w->outOfStock()))
            // What is on the shelf first, then the rest of the catalogue A–Z.
            ->orderByRaw('case when ('.Medicine::onHandSubquery()->toSql().') > 0 then 0 else 1 end', Medicine::onHandSubquery()->getBindings())
            ->orderBy('name')
            ->paginate($filters['per_page'] ?? 25)
            ->withQueryString();

        return MedicineResource::collection($medicines);
    }

    /** Add a medicine to the catalogue. */
    public function store(MedicineRequest $request): JsonResponse
    {
        $medicine = Medicine::create($request->validated());

        return (new MedicineResource($this->fresh($medicine)))->response()->setStatusCode(201);
    }

    /** The medicine with every batch still holding stock (earliest expiry first). */
    public function show(Medicine $medicine): MedicineResource
    {
        return new MedicineResource($this->fresh($medicine)->load(['batches' => fn ($q) => $q->where('quantity_on_hand', '>', 0)->fefo()]));
    }

    /** Edit a catalogue medicine (price, reorder level, OTC, active). */
    public function update(MedicineRequest $request, Medicine $medicine): MedicineResource
    {
        $medicine->update($request->validated());

        return new MedicineResource($this->fresh($medicine));
    }

    private function fresh(Medicine $medicine): Medicine
    {
        return Medicine::query()->withStock()->findOrFail($medicine->getKey());
    }
}
