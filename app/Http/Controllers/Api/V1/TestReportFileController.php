<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\TestReport;
use App\Support\Audit;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Streams a report file to someone allowed to see the patient's record, and logs the view. */
#[Group('Patients and records', weight: 5)]
class TestReportFileController extends Controller
{
    /** Download the file attached to a test report. */
    public function __invoke(TestReport $testReport): StreamedResponse
    {
        Gate::authorize('view', $testReport);

        $disk = Storage::disk(TestReport::DISK);
        if (! $testReport->hasFile() || ! $disk->exists($testReport->file_path)) {
            throw new NotFoundHttpException('This report has no file attached.');
        }

        Audit::record('VIEW', $testReport);

        return $disk->response($testReport->file_path, $testReport->file_name, [
            'Content-Type' => $testReport->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ], 'inline');
    }
}
