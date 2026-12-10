@php
    /** @var \App\Models\Sale $sale */
    $site = app(\App\Support\SiteSettings::class);
    $clinic = $site->clinic();
    $customer = $sale->patient?->name ?? $sale->customer_name ?? 'Walk-in customer';
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $sale->invoice_no }}</title>
<style>
    @page { margin: 12px 10px; }
    body { font-family: "DejaVu Sans", sans-serif; font-size: 8.5px; color: #111; line-height: 1.4; }
    .c { text-align: center; }
    .r { text-align: right; }
    .name { font-size: 12px; font-weight: bold; }
    .muted { color: #555; }
    .rule { border-top: 1px dashed #777; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    td { vertical-align: top; padding: 1px 0; }
    .item td { padding-top: 3px; }
    .total td { font-size: 11px; font-weight: bold; padding-top: 3px; }
    .badge { display: inline-block; border: 1px solid #111; padding: 1px 5px; font-weight: bold; letter-spacing: 1px; font-size: 8px; }
</style>
</head>
<body>
<div class="c">
    @if ($clinic['logo'])<img src="{{ $clinic['logo'] }}" alt="" style="height:30px; max-width:150px; margin-bottom:4px"><br>@endif
    <div class="name">{{ $clinic['name'] }} Pharmacy</div>
    @if ($clinic['address'])<div class="muted">{{ $clinic['address'] }}</div>@endif
    @if ($clinic['phone'])<div class="muted">Phone: {{ $clinic['phone'] }}</div>@endif
    <div style="margin-top:5px"><span class="badge">{{ $sale->isDispensing() ? 'PRESCRIPTION BILL' : 'CASH MEMO' }}</span></div>
</div>
<div class="rule"></div>
<table>
    <tr><td>Invoice</td><td class="r"><strong>{{ $sale->invoice_no }}</strong></td></tr>
    <tr><td>Date</td><td class="r">{{ $sale->created_at->copy()->setTimezone($tz)->format('d M Y, h:i A') }}</td></tr>
    <tr><td>Customer</td><td class="r">{{ $customer }}</td></tr>
    @if ($sale->customer_phone)<tr><td>Phone</td><td class="r">{{ $sale->customer_phone }}</td></tr>@endif
    @if ($sale->prescription)
        <tr><td>Prescription</td><td class="r">{{ $sale->prescription->doctor?->name }}</td></tr>
    @endif
</table>
<div class="rule"></div>
<table>
    <tr class="muted"><td>Item</td><td class="r">Qty × Price</td><td class="r">Amount</td></tr>
    @foreach ($sale->items as $item)
        <tr class="item">
            <td colspan="3"><strong>{{ $item->medicine_name }}</strong><br><span class="muted">Batch {{ $item->batch_no }}@if ($item->expires_on) · Exp {{ $item->expires_on->format('m/Y') }}@endif</span></td>
        </tr>
        <tr>
            <td></td>
            <td class="r">{{ $item->quantity }} × {{ number_format((float) $item->unit_price, 2) }}</td>
            <td class="r">{{ number_format((float) $item->line_total, 2) }}</td>
        </tr>
    @endforeach
</table>
<div class="rule"></div>
<table>
    <tr><td>Subtotal</td><td class="r">{{ number_format((float) $sale->subtotal, 2) }}</td></tr>
    @if ((float) $sale->discount > 0)<tr><td>Discount</td><td class="r">−{{ number_format((float) $sale->discount, 2) }}</td></tr>@endif
    <tr class="total"><td>TOTAL (BDT)</td><td class="r">{{ number_format((float) $sale->total, 2) }}</td></tr>
    <tr><td>Paid by</td><td class="r">{{ $sale->payment_method->label() }}</td></tr>
    @foreach ($sale->returns as $return)
        <tr><td>Returned {{ $return->return_no }}</td><td class="r">−{{ number_format((float) $return->amount, 2) }}</td></tr>
    @endforeach
    @if ((float) $sale->refunded > 0)
        <tr class="total"><td>NET PAID (BDT)</td><td class="r">{{ number_format((float) $sale->netTotal(), 2) }}</td></tr>
    @endif
</table>
<div class="rule"></div>
<div class="c muted">
    Served by {{ $sale->seller?->name ?? 'Pharmacy' }}<br>
    Medicines once sold are not returned without the receipt.<br>
    {{ $site->get('receipt_footer') }}
</div>
</body>
</html>
