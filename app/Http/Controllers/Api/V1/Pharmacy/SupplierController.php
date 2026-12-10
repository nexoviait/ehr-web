<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Http\Resources\Pharmacy\SupplierResource;
use App\Models\Supplier;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

#[Group('Pharmacy', weight: 8)]
class SupplierController extends Controller
{
    /** Suppliers, searchable. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $search = trim((string) ($request->validate(['search' => ['sometimes', 'nullable', 'string', 'max:100']])['search'] ?? ''));
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $search).'%';

        return SupplierResource::collection(
            Supplier::query()
                ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('phone', 'like', $like)->orWhere('contact_person', 'like', $like)))
                ->withCount('purchases')
                ->orderByDesc('is_active')->orderBy('name')
                ->paginate(100)
        );
    }

    /** Add a supplier. */
    public function store(Request $request): JsonResponse
    {
        $supplier = Supplier::create($request->validate($this->rules(required: true)));

        return (new SupplierResource($supplier))->response()->setStatusCode(201);
    }

    /** Edit a supplier. */
    public function update(Request $request, Supplier $supplier): SupplierResource
    {
        $supplier->update($request->validate($this->rules(required: false)));

        return new SupplierResource($supplier);
    }

    private function rules(bool $required): array
    {
        return [
            'name' => [$required ? 'required' : 'sometimes', 'string', 'max:200'],
            'contact_person' => ['nullable', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
