<?php

namespace App\Services;

use App\Models\Group;
use Carbon\CarbonImmutable as Date;
use Illuminate\Support\Facades\DB;

// Caller holds the group lock. IDs order events committed in the same instant.
final class JournalEvents
{
    public static function sync(Group $group, bool $backfill = false): void
    {
        $id = $group->id;
        $query = DB::table('journal_events')->where('journal_events.group_id', $id);
        $existing = (clone $query)->get()->keyBy(fn ($e) => $e->kind.'.'.$e->source);
        $pending = [];
        $total = 0;
        $stamp = now('UTC')->format('Y-m-d H:i:s.u');
        $ledger = DB::table('group_xp_ledger')->where('group_id', $id)->orderByRaw("FIELD(source_type,'activity','achievement','quest')")->orderBy('source_id')->get();
        foreach ($ledger as $row) {
            $total += $row->xp;
            $kind = $row->source_type;
            $source = $row->source_id;
            $old = $existing->pull($kind.'.'.$source);
            if ($old) {
                if ($old->xp !== $row->xp) {
                    (clone $query)->where('id', $old->id)->update(['xp' => $row->xp]);
                }

                continue;
            }
            $at = $stamp;
            if ($backfill) {
                [$table,$column] = match ($kind) {
                    'activity' => ['activities', 'created_at'],'quest' => ['weekly_quest_snapshots', 'completed_on'],'achievement' => ['achievement_unlocks', 'unlocked_on']
                };
                $date = DB::table($table)->where('id', $source)->value($column);
                $at = $kind === 'activity' ? Date::parse($date, 'UTC') : Date::parse($date, $group->timezone)->endOfDay()->utc();
                $at = $at->min(now())->format('Y-m-d H:i:s.u');
            }
            $pending[] = ['group_id' => $id, 'kind' => $kind, 'source' => $source, 'xp' => $row->xp, 'created_at' => $at];
        }
        $level = Progression::level($total)['level'];
        $missing = [];
        for ($i = 2; $i <= $level; $i++) {
            if (! $existing->pull('level.'.$i)) {
                $missing[] = $i;
            }
        }
        if ($existing->isNotEmpty()) {
            (clone $query)->whereIn('id', $existing->pluck('id'))->delete();
        }
        if ($backfill) {
            usort($pending, fn ($a, $b) => strcmp($a['created_at'], $b['created_at']));
        }
        $running = $total - array_sum(array_column($pending, 'xp'));
        $insert = [];
        foreach ($pending as $event) {
            $insert[] = $event;
            $running += $event['xp'];
            while ($missing && Progression::threshold($missing[0]) <= $running) {
                $insert[] = ['group_id' => $id, 'kind' => 'level', 'source' => array_shift($missing), 'xp' => 0, 'created_at' => $event['created_at']];
            }
        }
        foreach ($missing as $l) {
            $insert[] = ['group_id' => $id, 'kind' => 'level', 'source' => $l, 'xp' => 0, 'created_at' => $stamp];
        }
        foreach (array_chunk($insert, 500) as $batch) {
            DB::table('journal_events')->insert($batch);
        }
        DB::table('groups')->where('id', $id)->increment('journal_revision');
    }

    public static function updates(int $group, object $member): array
    {
        $events = DB::table('journal_events')->where('journal_events.group_id', $group);
        $last = (int) (clone $events)->max('id');
        $unread = (clone $events)->where('journal_events.id', '>', $member->journey_seen);
        $awards = (clone $events)->where('kind', 'achievement')->where('journal_events.id', '>', $member->collection_seen);
        $keys = (clone $awards)->join('achievement_unlocks as u', 'u.id', '=', 'journal_events.source')->orderByDesc('journal_events.id')->distinct()->pluck('u.achievement_key');
        $recent = (clone $unread)->leftJoin('achievement_unlocks as u', fn ($j) => $j->on('u.id', '=', 'journal_events.source')->where('kind', 'achievement'))
            ->orderByDesc('journal_events.id')->limit(12)->get(['journal_events.id as event_id', 'kind', 'source', 'xp', 'u.achievement_key as code', 'u.tier']);

        return ['latest' => $last, 'unseen' => $unread->count(), 'recent' => $recent, 'new_keys' => $keys, 'delta' => (int) $unread->sum('xp')];
    }
}
