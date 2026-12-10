<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTestReportRequest;
use App\Http\Resources\TestReportResource;
use App\Models\TestReport;
use App\Models\User;
use App\Support\Notify;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

#[Group('Patients and records', weight: 5)]
class TestReportController extends Controller
{
    /** A patient's test reports with structured results. */
    public function index(User $patient): AnonymousResourceCollection
    {
        Gate::authorize('view', $patient);

        return TestReportResource::collection(
            $patient->testReports()->with(TestReport::RESPONSE_RELATIONS)->latest('reported_on')->latest()->paginate(50)
        );
    }

    /** Add a test report: a results table, typed findings and/or a file (PDF/JPG/PNG, 10 MB). */
    public function store(StoreTestReportRequest $request, User $patient): JsonResponse
    {
        $file = $request->file('file');
        $path = $file?->storeAs(
            "test-reports/{$patient->getKey()}",
            Str::uuid().'.'.$file->extension(),
            TestReport::DISK,
        );

        try {
            $report = DB::transaction(function () use ($request, $patient, $file, $path): TestReport {
                $report = $patient->testReports()->create([
                    ...$request->safe()->except(['file', 'results']),
                    'uploaded_by' => $request->user()->getKey(),
                    'file_path' => $path ?: null,
                    'file_name' => $file?->getClientOriginalName(),
                    'mime_type' => $file?->getMimeType(),
                    'file_size' => $file?->getSize(),
                ]);
                $report->saveResults($request->validated('results') ?? []);

                return $report;
            });
        } catch (\Throwable $e) {
            // Never leave an orphaned file behind if the database write fails.
            if ($path) {
                Storage::disk(TestReport::DISK)->delete($path);
            }
            throw $e;
        }

        Notify::reportReady($report, $request->user());

        return (new TestReportResource($report->load(TestReport::RESPONSE_RELATIONS)))->response()->setStatusCode(201);
    }
}
