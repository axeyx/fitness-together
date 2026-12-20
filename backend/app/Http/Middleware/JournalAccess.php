<?php

namespace App\Http\Middleware;

use App\Models\Group;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class JournalAccess
{
    public function handle(Request $request, Closure $next)
    {
        // Keep authorization and the corresponding read in the same membership period.
        if ($request->isMethod('get')) {
            return DB::transaction(fn () => $this->access($request, $next, true));
        }
        abort_if(strlen($request->getContent()) > 256 * 1024, 413);

        return $this->access($request, $next, false);
    }

    private function access(Request $request, Closure $next, bool $read)
    {
        $user = $request->user();
        abort_unless($user->current_group_id, 403);
        $goals = $request->routeIs('journal.goals.*');
        $group = Group::query()->when($read, fn ($query) => $goals ? $query->lockForUpdate() : $query->sharedLock())->findOrFail($user->current_group_id);
        Gate::authorize('view', $group);
        $period = $group->members()->where('user_id', $user->id)->where('id', $request->route('period'))->first();
        abort_unless($period, 409);
        $request->attributes->set('journal_group', $group);
        $request->attributes->set('period', $period);

        return $next($request);
    }
}
