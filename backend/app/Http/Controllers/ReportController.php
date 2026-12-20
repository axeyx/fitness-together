<?php

namespace App\Http\Controllers;

use App\Http\Resources\ActivityResource;
use App\Journal\Sports;
use App\Models\Activity;
use App\Services\GroupGoals;
use App\Services\Statistics;
use Carbon\CarbonImmutable as Date;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class ReportController
{
    public function journey(Request $request)
    {
        $params = $request->validate(['before' => 'sometimes|integer|min:1', 'timezone' => 'sometimes|string|timezone']);
        abort_if(array_diff_key($request->all(), $params), 422);
        $group = $request->attributes->get('journal_group');
        GroupGoals::current($group);
        $zone = $params['timezone'] ?? $group->timezone;
        $query = DB::table('journal_events as e')->where('e.group_id', $group->id);
        $rows = (clone $query)->when(isset($params['before']), fn ($q) => $q->where('e.id', '<', $params['before']))
            ->leftJoin('achievement_unlocks as u', fn ($j) => $j->on('u.id', '=', 'e.source')->where('e.kind', 'achievement'))
            ->leftJoin('weekly_quest_snapshots as w', fn ($j) => $j->on('w.id', '=', 'e.source')->where('e.kind', 'quest'))
            ->orderByDesc('e.id')->limit(16)->get(['e.*', 'u.achievement_key', 'u.tier', 'w.week']);
        $items = $rows->take(15);
        $ids = $items->where('kind', 'activity')->pluck('source');
        $entries = Activity::attributed()->where('activities.group_id', $group->id)->whereIn('activities.id', $ids)->get()->keyBy('id');
        $chapters = [];
        foreach ($items as $row) {
            $time = Date::parse($row->created_at, 'UTC');
            $local = $time->setTimezone($zone);
            $month = $local->format('Y-m');
            if (! isset($chapters[$month])) {
                $start = $local->startOfMonth();
                $total = (clone $query)->leftJoin('activities as a', fn ($j) => $j->on('a.id', '=', 'e.source')->on('a.group_id', '=', 'e.group_id')->where('e.kind', 'activity'))
                    ->where('e.created_at', '>=', $start->utc())->where('e.created_at', '<', $start->addMonth()->utc())
                    ->selectRaw('COUNT(a.id) as sessions, SUM(a.seconds) as duration,SUM(e.xp) as xp')->first();
                $chapters[$month] = ['month' => $month, 'count' => $total->sessions, 'seconds' => (int) $total->duration, 'xp' => (int) $total->xp];
            }
            $item = ['type' => $row->kind, 'id' => $row->source, 'event_id' => $row->id, 'created_at' => $time->toISOString(), 'day' => $local->toDateString(), 'xp' => $row->xp];
            $chapters[$month]['events'][] = $item + match ($row->kind) {
                'activity' => ['entry' => (new ActivityResource($entries[$row->source]))->resolve($request)],
                'achievement' => ['key' => $row->achievement_key, 'tier' => $row->tier],
                'quest' => ['week' => $row->week],
                'level' => []
            };
        }

        return response()->json(['chapters' => array_values($chapters), 'next' => $rows->count() > 15 ? $items->last()->id : null, 'timezone' => $zone])->header('Cache-Control', 'private, no-store');
    }

    public function statistics(Request $request)
    {
        $params = $request->validate([
            'scope' => 'sometimes|in:group,mine', 'sport' => ['sometimes', Rule::in(['all', ...Sports::TYPES])],
            'range' => 'sometimes|in:week,month,year,all,custom',
            'timezone' => 'required_if:scope,mine|string|max:64|timezone',
            'from' => 'required_if:range,custom|date_format:Y-m-d',
            'to' => 'required_if:range,custom|date_format:Y-m-d|after_or_equal:from',
            'page' => 'sometimes|integer|between:1,100000',
        ]);
        abort_if(array_diff_key($request->all(), $params), 422);
        $mine = ($params['scope'] ?? 'group') === 'mine';
        $range = $params['range'] ?? 'week';
        abort_if(($range !== 'custom' && (isset($params['from']) || isset($params['to']))) || (! $mine && isset($params['timezone'])), 422);
        $group = $request->attributes->get('journal_group');
        $zone = $mine ? $params['timezone'] : $group->timezone;
        $today = Date::instance(now())->setTimezone($zone)->startOfDay();
        [$from,$until] = match ($range) {
            'week' => [$today->startOfWeek(Date::MONDAY), $today->startOfWeek(Date::MONDAY)->addWeek()],
            'month' => [$today->startOfMonth(), $today->startOfMonth()->addMonth()],
            'year' => [$today->startOfYear(), $today->startOfYear()->addYear()],
            'custom' => [Date::parse($params['from'], $zone), Date::parse($params['to'], $zone)->addDay()],
            default => [null, null]
        };
        $sport = $params['sport'] ?? 'all';
        $query = DB::table('activities as a')->where($mine ? 'a.user_id' : 'a.group_id', $mine ? $request->user()->id : $group->id);
        if ($from) {
            $query->where('a.started_at', '>=', $from->utc())->where('a.started_at', '<', $until->utc());
        }
        if ($sport !== 'all') {
            $query->where('a.sport', $sport);
        }
        $report = Statistics::report($query, $sport, $mine, $today, (int) ($params['page'] ?? 1), $from, $until);

        return response()->json($report + ['timezone' => $zone, 'from' => $from?->toDateString(), 'to' => $until?->subDay()->toDateString()])->header('Cache-Control', 'private, no-store');
    }
}
