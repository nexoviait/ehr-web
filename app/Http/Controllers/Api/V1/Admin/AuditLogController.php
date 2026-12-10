<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\AccessLogResource;
use App\Models\AccessLog;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

#[Group('Administration', weight: 9)]
class AuditLogController extends Controller
{
    public const ACTIONS = ['INSERT', 'UPDATE', 'DELETE', 'VIEW', 'DOWNLOAD', 'LOOKUP_FAILED', 'LOGIN', 'LOGIN_FAILED', 'PASSWORD_CHANGED', 'PASSWORD_RESET'];

    public const ENTITIES = ['medical_records', 'prescriptions', 'test_reports', 'vaccinations', 'users', 'settings'];

    /**
     * Filters: ?action=, ?entity=, ?search= (user or patient name), ?from=/?to= (clinic
     * calendar dates, inclusive), ?per_page=. Newest first.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'action' => ['sometimes', 'nullable', Rule::in(self::ACTIONS)],
            'entity' => ['sometimes', 'nullable', Rule::in(self::ENTITIES)],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $tz = config('app.clinic_timezone');

        $logs = AccessLog::query()
            ->when($filters['action'] ?? null, fn (Builder $q, string $action) => $q->where('action', $action))
            ->when($filters['entity'] ?? null, fn (Builder $q, string $entity) => $q->where('entity', $entity))
            ->when($filters['search'] ?? null, fn (Builder $q, string $term) => $q->where(fn (Builder $q) => $q
                ->whereHas('actor', fn (Builder $u) => $u->where('name', 'like', "%{$term}%"))
                ->orWhereHas('patient', fn (Builder $u) => $u->where('name', 'like', "%{$term}%"))))
            ->when($filters['from'] ?? null, fn (Builder $q, string $day) => $q->where('created_at', '>=', CarbonImmutable::parse($day, $tz)->startOfDay()->utc()))
            ->when($filters['to'] ?? null, fn (Builder $q, string $day) => $q->where('created_at', '<=', CarbonImmutable::parse($day, $tz)->endOfDay()->utc()))
            ->with(['actor:id,name', 'patient:id,name'])
            ->latest('created_at')
            ->paginate($filters['per_page'] ?? 25)
            ->withQueryString();

        return AccessLogResource::collection($logs);
    }
}
