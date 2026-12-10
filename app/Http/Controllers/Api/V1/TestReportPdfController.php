<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\TestReport;
use App\Support\Audit;
use Barryvdh\DomPDF\Facade\Pdf;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * The printable lab report, generated from the stored results each time (so it always matches
 * the record). Downloading is audited like opening an attached file.
 */
#[Group('Patients and records', weight: 5)]
class TestReportPdfController extends Controller
{
    /** Download a test report as a PDF. */
    public function __invoke(TestReport $testReport): Response
    {
        Gate::authorize('view', $testReport);

        $testReport->load(['patient:id,name,email', 'patient.profile:user_id,phone,date_of_birth,gender', ...TestReport::RESPONSE_RELATIONS]);
        Audit::record('DOWNLOAD', $testReport);

        $filename = $testReport->report_no.'-'.Str::slug($testReport->test_name).'.pdf';

        return Pdf::loadView('pdf.test-report', [
            'report' => $testReport,
            'patient' => $testReport->patient,
            'tz' => config('app.clinic_timezone'),
        ])
            ->setPaper('a4')
            ->download($filename)
            ->withHeaders(['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }
}
