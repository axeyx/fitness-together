<?php

namespace App\Http\Controllers;

use App\Services\GroupGoals;
use App\Services\JournalEvents;
use App\Services\Progression;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ContributionController
{
    public function seen(Request $request)
    {
        $v = $request->validate(['area' => 'required|in:journey,collection', 'through' => 'required|integer:strict|min:0']);
        abort_if(array_diff_key($request->all(), $v), 422);
        $group = $request->attributes->get('journal_group');
        $max = DB::table('journal_events')->where('group_id', $group->id)->max('id') ?? 0;
        abort_if($v['through'] > $max, 422);
        $column = $v['area'].'_seen';
        $group->members()->where('id', $request->attributes->get('period')->id)->where($column, '<', $v['through'])->update([$column => $v['through']]);

        return response()->noContent();
    }

    public function collection(Request $request)
    {
        abort_if($request->all(), 422);
        $goals = GroupGoals::current($request->attributes->get('journal_group'));

        $times = DB::table('journal_events as e')->join('achievement_unlocks as u', 'u.id', '=', 'e.source')
            ->where('e.group_id', $request->attributes->get('journal_group')->id)->where('e.kind', 'achievement')
            ->get(['u.achievement_key', 'u.tier', 'e.created_at'])->mapWithKeys(fn ($row) => [$row->achievement_key.'.'.$row->tier => CarbonImmutable::parse($row->created_at, 'UTC')->toISOString()]);
        foreach ($goals['cards'] as &$card) {
            foreach ($card['unlocks'] as &$unlock) {
                $unlock['created_at'] = $times->get($card['key'].'.'.$unlock['tier']);
            }
        }

        return response()->json(['cards' => $goals['cards'], 'unique_xp' => config('progression.unique_xp'), 'tier_xp' => config('progression.tier_xp')])->header('Cache-Control', 'private, no-store');
    }

    public function __invoke(Request $request)
    {
        $params = $request->validate(['window' => 'sometimes|in:week,lifetime', 'history' => 'sometimes|integer|between:1,10000', 'page' => 'sometimes|integer|between:1,10000']);
        abort_if(array_diff_key($request->all(), $params), 422);
        $user = $request->user();
        $group = $request->attributes->get('journal_group');
        $goals = GroupGoals::current($group);
        $history = DB::table('weekly_quest_snapshots')->where('group_id', $group->id)->whereNotNull('completed_on')
            ->where('week', '<', $goals['quest']['week'])->orderByDesc('week')->paginate(8, ['week', 'completed_on', 'target', 'sport'], 'history');
        $counts = DB::table('activities')->where('group_id', $group->id)
            ->selectRaw('membership_id, SUM(effort) as contributions')->groupBy('membership_id');
        if (($params['window'] ?? 'week') === 'week') {
            $start = now($group->timezone)->startOfWeek(1)->toImmutable();
            $counts->where('started_at', '>=', $start->utc())->where('started_at', '<', $start->addWeek()->utc());
        }

        // Rank before pagination. Old membership periods stay out even after rejoining.
        $members = $group->members()
            ->join('users as u', 'u.id', '=', 'group_memberships.user_id')
            ->leftJoinSub($counts, 'totals', 'totals.membership_id', '=', 'group_memberships.id')
            ->select('u.display_name as name', 'u.id as user_id')
            ->selectRaw('COALESCE(contributions, 0) as logged, RANK() OVER (ORDER BY COALESCE(contributions, 0) DESC) as position')
            ->orderByDesc('logged')->orderBy('u.display_name')->orderBy('group_memberships.id')
            ->paginate(20);

        $rate = config('progression.activity_xp');

        return response()->json([
            'data' => $members->getCollection()->map(fn ($member) => [
                'name' => $member->name,
                'self' => $member->user_id === $user->id,
                'effort' => (int) $member->logged,
                'rank' => (int) $member->position,
            ]),
            'updates' => JournalEvents::updates($group->id, $request->attributes->get('period')),
            'weekly' => ['quest' => $goals['quest'], 'consistency' => $goals['consistency'], 'xp' => config('progression.quest_xp'), 'history' => $history->items(), 'last_page' => $history->lastPage()],
            'progression' => Progression::summary($group->id),
            'meta' => ['last_page' => $members->lastPage(), 'activity_xp' => $rate],
        ])->header('Cache-Control', 'private, no-store');
    }
}
