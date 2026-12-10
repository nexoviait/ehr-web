<?php

namespace App\Http\Controllers\Api\V1\Lab;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\TestReportResource;
use App\Models\TestReport;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Reports this lab technician entered (administrators see every report). */
#[Group('Laboratory', weight: 7)]
class LabReportController extends Controller
{
    /** Reports entered by this technician (admins see all), searchable. */
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();
        $search = trim((string) ($filters['search'] ?? ''));
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $search).'%';

        $reports = TestReport::query()
            ->unless($user->hasRole(Role::Admin), fn (Builder $q) => $q->where('uploaded_by', $user->getKey()))
            ->when($search !== '', fn (Builder $q) => $q->where(fn (Builder $q) => $q->where('test_name', 'like', $like)
                ->orWhere('report_no', 'like', $like)
                ->orWhereHas('patient', fn (Builder $p) => $p->where('name', 'like', $like))))
            ->with(['patient:id,name', ...TestReport::RESPONSE_RELATIONS])
            ->latest()
            ->paginate($filters['per_page'] ?? 15)
            ->withQueryString();

        return TestReportResource::collection($reports);
    }
}
