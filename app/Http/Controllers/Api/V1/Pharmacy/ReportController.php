<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\PharmacyReports;
use App\Support\SiteSettings;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Dashboard numbers and the sales and stock reports (JSON, CSV or PDF). */
#[Group('Pharmacy', weight: 8)]
class ReportController extends Controller
{
    public function __construct(private readonly PharmacyReports $reports) {}

    /** Pharmacy dashboard: today's sales, queue, low stock, expiry alerts, top sellers. */
    public function overview(): JsonResponse
    {
        return response()->json(['data' => $this->reports->overview()]);
    }

    /** Sales by day with cost and profit for a date range; `?format=csv|pdf` to download. */
    public function sales(Request $request): Response
    {
        $today = CarbonImmutable::now(config('app.clinic_timezone'));
        $data = $request->validate([
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:from'],
            'format' => ['sometimes', Rule::in(['json', 'csv', 'pdf'])],
        ], ['to.after_or_equal' => 'The end date must be on or after the start date.']);

        $from = $data['from'] ?? $today->startOfMonth()->toDateString();
        $to = $data['to'] ?? $today->toDateString();
        if (CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($to)) > 366) {
            return response()->json(['message' => 'Choose a range of one year or less.', 'errors' => ['from' => ['Choose a range of one year or less.']]], 422);
        }
        $report = $this->reports->sales($from, $to);

        return match ($data['format'] ?? 'json') {
            'csv' => $this->csv("sales-{$from}-to-{$to}.csv", ['Date', 'Bills', 'Sales (BDT)', 'Cost (BDT)', 'Profit (BDT)'],
                [...array_map(fn ($d) => [$d['date'], $d['count'], $d['total'], $d['cost'], $d['profit']], $report['by_day']),
                    ['Total', $report['totals']['count'], $report['totals']['total'], $report['totals']['cost'], $report['totals']['profit']]]),
            'pdf' => Pdf::loadView('pdf.sales-report', ['report' => $report, 'clinic' => app(SiteSettings::class)->clinic(), 'tz' => config('app.clinic_timezone')])
                ->setPaper('a4')->download("sales-{$from}-to-{$to}.pdf"),
            default => response()->json(['data' => $report]),
        };
    }

    /** Stock valuation by medicine; `?format=csv` to download. */
    public function stock(Request $request): Response
    {
        $format = $request->validate(['format' => ['sometimes', Rule::in(['json', 'csv'])]])['format'] ?? 'json';
        $report = $this->reports->stock();

        if ($format === 'csv') {
            return $this->csv('stock-'.now(config('app.clinic_timezone'))->toDateString().'.csv',
                ['Medicine', 'Generic', 'On hand', 'Reorder level', 'Status', 'Nearest expiry', 'Value at cost (BDT)', 'Value at MRP (BDT)'],
                array_map(fn ($i) => [$i['name'], $i['generic_name'], $i['on_hand'], $i['reorder_level'], $i['status'], $i['nearest_expiry'], $i['value_cost'], $i['value_retail']], $report['items']->all()));
        }

        return response()->json(['data' => $report]);
    }

    /** UTF-8 CSV with a BOM so Excel opens Bangla names and ৳ correctly. */
    private function csv(string $filename, array $header, array $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($header, $rows): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $header, escape: '\\');
            foreach ($rows as $row) {
                fputcsv($out, $row, escape: '\\');
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
