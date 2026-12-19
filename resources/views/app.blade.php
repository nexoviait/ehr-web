<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="google-site-verification" content="epvCL3f1M4qsnKjFQ5Ds1gEiV6_JPB6tmgyCZIqjsQo" />
@php($site = app(\App\Support\SiteSettings::class))
    <meta name="description" content="{{ $site->get('site_tagline') ?? 'Connected health records, appointments, prescriptions and pharmacy dispensing.' }}">
    <title>{{ $site->get('site_name') }}</title>
    <link rel="icon" href="{{ $site->url('favicon') ?? '/favicon.ico' }}">
    <meta name="clinic-timezone" content="{{ config('app.clinic_timezone') }}">
    <link rel="preconnect" href="https://fonts.bunny.net">
    <link href="https://fonts.bunny.net/css?family=plus-jakarta-sans:400,500,600,700,800|hind-siliguri:400,500,600,700&display=swap" rel="stylesheet">
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/main.tsx'])
</head>
<body class="font-sans antialiased">
    <div id="app"></div>
</body>
</html>
