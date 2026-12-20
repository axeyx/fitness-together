<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

final class RequiresConsent
{
    public function handle(Request $request, Closure $next)
    {
        abort_unless($request->user()->canJournal(), 403);

        return $next($request);
    }
}
