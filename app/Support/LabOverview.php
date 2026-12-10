<?php

namespace App\Support;

use App\Enums\Role;
use App\Models\TestReport;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * The lab desk at a glance: reports entered today and this week, which ones carry abnormal values
 * (so the doctor can be told), and the tests done most. A technician sees their own work; an
 * administrator sees the whole lab. Days are clinic days (app.clinic_timezone).
 */
final class LabOverview
{
    public function for(User $user): array
    {
        $today = CarbonImmutable::now(config('app.clinic_timezone'))->startOfDay();
        $tz = $today->getTimezone();

        /** @var Collection<int, TestReport> $month */
        $month = TestReport::query()
            ->unless($user->hasRole(Role::Admin), fn (Builder $q) => $q->where('uploaded_by', $user->getKey()))
            ->where('created_at', '>=', $today->subDays(29)->utc())
            ->with('patient:id,name')
            ->withCount([
                'results',
                'results as abnormal_count' => fn (Builder $q) => $q->whereIn('flag', [ReferenceRange::LOW, ReferenceRange::HIGH]),
            ])
            ->latest()
            ->get();

        $day = fn (TestReport $r): string => $r->created_at->setTimezone($tz)->toDateString();
        $byDay = $month->groupBy($day);
        $week = $month->filter(fn (TestReport $r) => $day($r) >= $today->subDays(6)->toDateString());
        $todays = $byDay->get($today->toDateString(), collect());

        return [
            'date' => $today->toDateString(),
            'today' => ['count' => $todays->count(), 'abnormal' => $todays->where('abnormal_count', '>', 0)->count()],
            'week_total' => $week->count(),
            'week_abnormal' => $week->where('abnormal_count', '>', 0)->count(),
            'month_total' => $month->count(),
            'patients_month' => $month->pluck('patient_id')->unique()->count(),
            'daily' => collect(range(6, 0))->map(function (int $back) use ($today, $byDay): array {
                $date = $today->subDays($back)->toDateString();
                $reports = $byDay->get($date, collect());

                return ['date' => $date, 'count' => $reports->count(), 'abnormal' => $reports->where('abnormal_count', '>', 0)->count()];
            })->all(),
            'flagged' => $week->where('abnormal_count', '>', 0)->take(6)->map(fn (TestReport $r) => [
                'id' => $r->id,
                'report_no' => $r->report_no,
                'test_name' => $r->test_name,
                'reported_on' => $r->reported_on?->toDateString(),
                'patient' => ['id' => $r->patient?->id, 'name' => $r->patient?->name],
                'results' => $r->results_count,
                'abnormal' => $r->abnormal_count,
            ])->values()->all(),
            'top_tests' => $month->countBy('test_name')->sortDesc()->take(5)
                ->map(fn (int $count, string $name) => ['name' => $name, 'count' => $count])->values()->all(),
        ];
    }
}
