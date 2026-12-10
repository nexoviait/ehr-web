@php
    /** @var \App\Models\TestReport $report */
    $site = app(\App\Support\SiteSettings::class);
    $clinic = $site->clinic();
    $profile = $patient->profile;
    $age = $profile?->date_of_birth ? (int) floor($profile->date_of_birth->diffInYears($report->reported_on)) : null;
    $ageSex = collect([$age !== null ? $age.' Years' : null, $profile?->gender ? ucfirst($profile->gender) : null])->filter()->implode(' / ') ?: 'Not recorded';
    $abnormal = $report->results->whereIn('flag', ['low', 'high'])->count();
    $fmt = fn ($dt) => $dt?->copy()->setTimezone($tz)->format('d M Y, h:i A');
    $contact = collect([$clinic['phone'] ? 'Phone: '.$clinic['phone'] : null, $clinic['email'] ? 'Email: '.$clinic['email'] : null, $clinic['website']])->filter()->implode('   |   ');
    // The same mark as the app: white cross on a rounded red square.
    // An uploaded logo (Settings) replaces the default mark.
    $logo = $clinic['logo'] ?? 'data:image/svg+xml;base64,'.base64_encode('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="#dc1f3c"/><path d="M38 18h20v20h20v20H58v20H38V58H18V38h20z" fill="#ffffff"/></svg>');
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $report->report_no }} · {{ $report->test_name }}</title>
<style>
    /* The bottom margin holds the signature block and the footer, fixed on every page. */
    @page { margin: 26px 34px 178px 34px; }
    * { box-sizing: border-box; }
    body { font-family: "DejaVu Sans", sans-serif; font-size: 10.5px; color: #1f1f23; line-height: 1.45; }

    /* Letterhead: logo on the left, the clinic centred, an equal empty column on the right keeps it centred. */
    .letterhead { width: 100%; border-collapse: collapse; }
    .letterhead td { vertical-align: middle; }
    .letterhead td.side { width: 110px; }
    .letterhead td.side img { max-width: 104px; max-height: 64px; }
    .letterhead td.middle { text-align: center; padding: 0 6px; }
    .clinic-name { font-size: 22px; font-weight: bold; color: #dc1f3c; letter-spacing: 0.5px; line-height: 1.1; text-transform: uppercase; }
    .clinic-tagline { font-size: 10.5px; color: #27272a; font-weight: bold; margin-top: 3px; letter-spacing: 0.3px; }
    .clinic-address { font-size: 9px; color: #3f3f46; margin-top: 3px; }
    .clinic-contact { font-size: 8.8px; color: #52525b; margin-top: 1px; }
    .clinic-licence { font-size: 8.3px; color: #71717a; margin-top: 2px; font-style: italic; }
    .rule { border-top: 2.5px solid #dc1f3c; border-bottom: 0.6px solid #dc1f3c; height: 3px; margin-top: 8px; }

    /* Title band */
    .title-band { margin-top: 10px; background: #f4f4f5; border: 0.6px solid #e4e4e7; padding: 6px 10px; text-align: center; }
    .title-band h1 { margin: 0; font-size: 13px; letter-spacing: 3px; text-transform: uppercase; color: #18181b; }

    /* Patient information */
    table.info { width: 100%; margin-top: 10px; border-collapse: collapse; border: 0.8px solid #d4d4d8; }
    table.info td { padding: 4.5px 9px; border-bottom: 0.6px solid #ececef; vertical-align: top; }
    table.info tr:last-child td { border-bottom: 0; }
    table.info td.k { width: 17%; color: #52525b; white-space: nowrap; }
    table.info td.c { width: 2%; color: #a1a1aa; padding-left: 0; padding-right: 0; }
    table.info td.v { width: 31%; font-weight: bold; }
    table.info td.split { border-left: 0.8px solid #d4d4d8; }
    .status-final { color: #15803d; }

    /* Test heading */
    .test-name { margin: 16px 0 10px; text-align: center; font-size: 12.5px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.6px; text-decoration: underline; }
    .test-sub { text-align: center; color: #71717a; font-size: 9.5px; margin: -7px 0 10px; }

    /* Results */
    table.results { width: 100%; border-collapse: collapse; }
    table.results th { background: #f4f4f5; text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.6px; color: #52525b; padding: 6px 8px; border-top: 0.8px solid #d4d4d8; border-bottom: 0.8px solid #d4d4d8; }
    table.results td { padding: 6px 8px; border-bottom: 1px solid #ececef; }
    table.results tr.abn td.result { color: #b91c1c; font-weight: bold; }
    .flag { display: inline-block; padding: 1px 6px; border-radius: 8px; font-size: 8.5px; font-weight: bold; }
    .flag-high, .flag-low { background: #fee2e2; color: #b91c1c; }
    .flag-normal { color: #15803d; }
    .summary { margin-top: 8px; color: #52525b; font-size: 9.5px; }
    .block { margin-top: 14px; }
    .block h3 { margin: 0 0 4px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.6px; color: #6b6b73; }
    .block p { margin: 0; white-space: pre-line; }
    .attached { margin-top: 14px; padding: 8px 10px; background: #f4f4f5; border-radius: 6px; }
    /* Fixed just above the footer, so the signatures sit at the foot of the page however long the
       report is. Two rows keep both signature lines at the same height whatever the captions. */
    .signatures { position: fixed; left: 0; right: 0; bottom: -122px; }
    .sign { width: 100%; border-collapse: collapse; }
    .sign td { width: 50%; padding: 0; }
    .sign td.ink { height: 56px; vertical-align: bottom; }
    .sign td.cap { vertical-align: top; }
    .sign .right { text-align: right; }
    .sign img.signature { max-height: 54px; max-width: 200px; }
    .sign .line { border-top: 1px solid #a1a1aa; width: 270px; padding-top: 4px; }
    .sign .right .line { margin-left: auto; }
    .sign .who { font-weight: bold; }
    .sub { color: #6b6b73; font-size: 9.5px; }
    footer { position: fixed; bottom: -158px; left: 0; right: 0; border-top: 1px solid #e4e4e7; padding-top: 6px; color: #71717a; font-size: 8.5px; }
    footer table { width: 100%; }
</style>
</head>
<body>
<footer>
    <table><tr>
        {{-- Only the administrator's own note (Settings → Documents), if any. --}}
        <td>{{ $site->get('report_footer') }}</td>
        <td style="text-align:right; white-space:nowrap">Report {{ $report->report_no }}</td>
    </tr></table>
</footer>
{{-- Prepared by the technologist who entered it; signed by the laboratory's authorised signatory (Settings). --}}
<div class="signatures">
<table class="sign">
    <tr>
        <td class="ink"></td>
        <td class="ink right">@if ($clinic['signature'])<img class="signature" src="{{ $clinic['signature'] }}" alt="">@endif</td>
    </tr>
    <tr>
        <td class="cap"><div class="line"><span class="who">{{ $report->uploader?->name ?? 'Laboratory' }}</span><br><span class="sub">Medical Technologist · Prepared by</span></div></td>
        <td class="cap right"><div class="line">
            @if ($clinic['signatory_name'])<span class="who">{{ $clinic['signatory_name'] }}</span><br>@endif
            @if ($clinic['signatory_title'])<span class="sub">{{ $clinic['signatory_title'] }}</span><br>@endif
            <span class="sub">Authorised signatory</span>
        </div></td>
    </tr>
</table>
</div>

<table class="letterhead"><tr>
    <td class="side"><img src="{{ $logo }}" alt=""></td>
    <td class="middle">
        <div class="clinic-name">{{ $clinic['name'] }}</div>
        @if ($clinic['tagline'])<div class="clinic-tagline">{{ $clinic['tagline'] }}</div>@endif
        @if ($clinic['address'])<div class="clinic-address">{{ $clinic['address'] }}</div>@endif
        @if ($contact)<div class="clinic-contact">{{ $contact }}</div>@endif
        @if ($clinic['licence'])<div class="clinic-licence">{{ $clinic['licence'] }}</div>@endif
    </td>
    <td class="side"></td>
</tr></table>
<div class="rule"></div>

<div class="title-band"><h1>Laboratory Report</h1></div>

<table class="info">
    <tr>
        <td class="k">Patient Name</td><td class="c">:</td><td class="v">{{ $patient->name }}</td>
        <td class="k split">Report No.</td><td class="c">:</td><td class="v">{{ $report->report_no }}</td>
    </tr>
    <tr>
        <td class="k">Age / Sex</td><td class="c">:</td><td class="v">{{ $ageSex }}</td>
        <td class="k split">Referred By</td><td class="c">:</td><td class="v">{{ $report->referrer?->name ?? 'Self' }}</td>
    </tr>
    <tr>
        <td class="k">Patient ID</td><td class="c">:</td><td class="v">{{ strtoupper(substr($patient->id, -8)) }}</td>
        <td class="k split">Sample Date</td><td class="c">:</td><td class="v">{{ $report->reported_on->format('d M Y') }}</td>
    </tr>
    <tr>
        <td class="k">Contact</td><td class="c">:</td><td class="v">{{ $profile?->phone ?: 'Not recorded' }}</td>
        <td class="k split">Report Date</td><td class="c">:</td><td class="v">{{ $fmt($report->created_at) }}</td>
    </tr>
    <tr>
        <td class="k">Specimen</td><td class="c">:</td><td class="v">{{ $report->specimen ?: 'Not specified' }}</td>
        <td class="k split">Status</td><td class="c">:</td><td class="v"><span class="status-final">Final</span> · valid until {{ $report->expires_at->copy()->setTimezone($tz)->format('d M Y') }}</td>
    </tr>
</table>

<div class="test-name">{{ $report->test_name }}</div>
@if ($report->body_part)
    <div class="test-sub">Body part: {{ \Illuminate\Support\Str::of($report->body_part->value)->replace('_', ' ')->title() }}</div>
@endif

@if ($report->results->isNotEmpty())
    <table class="results">
        <thead>
            <tr><th style="width:36%">Test parameter</th><th style="width:17%">Result</th><th style="width:15%">Unit</th><th style="width:20%">Reference range</th><th style="width:12%">Flag</th></tr>
        </thead>
        <tbody>
            @foreach ($report->results as $row)
                <tr class="{{ in_array($row->flag, ['low', 'high'], true) ? 'abn' : '' }}">
                    <td>{{ $row->parameter }}</td>
                    <td class="result">{{ $row->value }}</td>
                    <td>{{ $row->unit ?? '' }}</td>
                    <td>{{ $row->reference_range ?? '' }}</td>
                    <td>
                        @if ($row->flag === 'high')<span class="flag flag-high">HIGH</span>
                        @elseif ($row->flag === 'low')<span class="flag flag-low">LOW</span>
                        @elseif ($row->flag === 'normal')<span class="flag flag-normal">Normal</span>
                        @endif
                    </td>
                </tr>
            @endforeach
        </tbody>
    </table>
    <div class="summary">
        {{ $report->results->count() }} {{ \Illuminate\Support\Str::plural('parameter', $report->results->count()) }} tested ·
        {{ $abnormal ? $abnormal.' outside the reference range' : 'all within the reference range where one applies' }}.
    </div>
@endif

@if ($report->result_text)
    <div class="block"><h3>Findings</h3><p>{{ $report->result_text }}</p></div>
@endif

@if ($report->notes)
    <div class="block"><h3>Comments</h3><p>{{ $report->notes }}</p></div>
@endif

@if ($report->hasFile())
    <div class="attached">The original report file ({{ $report->file_name }}) is attached to this record in the EHR-BD portal.</div>
@endif

</body>
</html>
