<?php

use Illuminate\Support\Facades\Route;

/*
| The web front end is a single-page app; every client-side route serves its shell
| and React Router takes over. All data flows through /api/v1.
|
| Excluded so they 404 normally instead of returning the HTML shell:
| - api/, sanctum/, build/, storage/, docs/ (API reference) and the /up health check
| - anything that looks like a file (has an extension), e.g. a stale JS chunk
*/
Route::view('/{any?}', 'app')
    ->where('any', '^(?!(?:api|sanctum|build|storage|docs)(?:/|$)|up$)(?!.*\.[A-Za-z0-9]+$).*$')
    ->name('spa');
