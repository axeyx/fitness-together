<?php

namespace App\Services;

use App\Models\Group;
use Carbon\CarbonImmutable as Date;
use Illuminate\Support\Facades\DB;

final class GroupGoals
{
    private static function monday(Group $group): Date
    {
        return Date::instance(now())->setTimezone($group->timezone)->startOfWeek(Date::MONDAY);
    }

    // Caller holds the group write lock. Polls only recalculate at the local week boundary.
    public static function current(Group $group): array
    {
        $summary = json_decode($group->goal_summary ?? 'null', true);
        if (($summary['version'] ?? null) !== 3 || ($summary['quest']['week'] ?? null) !== self::monday($group)->toDateString()) {
            self::sync($group, false);
            $summary = json_decode($group->goal_summary, true);
        }

        return $summary;
    }

    // Compare the same projected rows for dry runs and writes. Retain source IDs on corrections.
    private static function reconcileRows(string $table, int $group, array $old, array $rows, bool $check, bool &$changed): array
    {
        $ids = [];
        foreach ($rows as $key => $row) {
            $existing = $old[$key] ?? null;
            unset($old[$key]);
            if ($existing) {
                $ids[$key] = $existing['id'];
                unset($existing['id'],$existing['group_id']);
                if ($existing == $row) {
                    continue;
                }
            }
            $changed = true;
            if ($check) {
                continue;
            }
            if ($existing) {
                DB::table($table)->where('id', $ids[$key])->update($row);
            } else {
                $ids[$key] = DB::table($table)->insertGetId(['group_id' => $group] + $row);
            }
        }
        if ($old && $table === 'achievement_unlocks') {
            $changed = true;
            if (! $check) {
                DB::table($table)->whereIn('id', array_column($old, 'id'))->delete();
            }
        }

        return $ids;
    }

    public static function sync(Group $group, bool $check): bool
    {
        $started = hrtime(true);
        $id = $group->id;
        $current = self::monday($group);
        $created = Date::instance($group->created_at)->setTimezone($group->timezone);
        $stored = DB::table('weekly_quest_snapshots')->where('group_id', $id)->get()->keyBy('week')->map(fn ($r) => (array) $r)->all();
        $old = DB::table('achievement_unlocks')->where('group_id', $id)->get()->keyBy(fn ($r) => $r->achievement_key.'.'.$r->tier)->map(fn ($r) => (array) $r)->all();
        $rows = DB::table('activities')->where('group_id', $id)->orderBy('started_at')->orderBy('id')
            ->get(['user_id', 'membership_id', 'started_at', 'sport', 'metrics', 'seconds', 'effort']);
        $weeks = WeeklyGoals::weeks($rows, $group->timezone);
        $members = DB::table('group_memberships')->where('group_id', $id)->get(['id', 'joined_at', 'left_at']);
        $quests = WeeklyGoals::snapshots($created, $current, $weeks, $stored, $members->whereNull('left_at')->count());
        $result = (new Achievements)->evaluate($weeks, $current, $members);
        $changed = false;
        $questIds = self::reconcileRows('weekly_quest_snapshots', $id, $stored, $quests, $check, $changed);
        $unlockIds = self::reconcileRows('achievement_unlocks', $id, $old, $result['unlocks'], $check, $changed);
        $expected = [];
        foreach ($questIds as $key => $source) {
            if ($quests[$key]['completed_on']) {
                $expected['quest.'.$source] = config('progression.quest_xp');
            }
        }
        foreach ($unlockIds as $key => $source) {
            $expected['achievement.'.$source] = config($result['unlocks'][$key]['tier'] ? 'progression.tier_xp' : 'progression.unique_xp');
        }
        $ledger = DB::table('group_xp_ledger')->where('group_id', $id)->whereIn('source_type', ['quest', 'achievement']);
        $actual = $ledger->get()->mapWithKeys(fn ($row) => [$row->source_type.'.'.$row->source_id => $row->xp])->all();
        if ($actual != $expected) {
            $changed = true;
            if (! $check) {
                foreach (array_diff_key($actual, $expected) as $key => $xp) {
                    [$type,$source] = explode('.', $key);
                    (clone $ledger)->where('source_type', $type)->where('source_id', $source)->delete();
                }
                $awards = [];
                foreach (array_diff_assoc($expected, $actual) as $key => $xp) {
                    [$type,$source] = explode('.', $key);
                    $awards[] = ['group_id' => $id, 'source_type' => $type, 'source_id' => $source, 'xp' => $xp];
                }
                if ($awards) {
                    DB::table('group_xp_ledger')->upsert($awards, ['group_id', 'source_type', 'source_id'], ['xp']);
                }
            }
        }
        $summary = json_encode(['version' => 3, 'quest' => end($quests), 'consistency' => WeeklyGoals::consistency($weeks, $current), 'cards' => $result['cards']], JSON_THROW_ON_ERROR);
        if ($group->goal_summary !== $summary) {
            $changed = true;
            if (! $check) {
                DB::table('groups')->where('id', $id)->update(['goal_summary' => $summary]);
                $group->goal_summary = $summary;
            }
        }
        if (! $check) {
            JournalEvents::sync($group);
        }
        if ($changed && ! $check) {
            logger()->info('progression.goals', ['outcome' => 'updated', 'ms' => round((hrtime(true) - $started) / 1e6)]);
        }

        return $changed;
    }
}
