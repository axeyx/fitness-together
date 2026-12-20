<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Group;
use Illuminate\Support\Facades\DB;

final class Progression
{
    // Cost at L = 100L + 5(L-1)(L-2). Divide before multiplying.
    public static function threshold(int $level): ?int
    {
        $n = $level - 1;
        if ($n > 2000000) {
            return null;
        }
        $a = $n;
        $b = $n - 1;
        $c = $n - 2;
        if ($a % 3 === 0) {
            $a = intdiv($a, 3);
        } elseif ($b % 3 === 0) {
            $b = intdiv($b, 3);
        } else {
            $c = intdiv($c, 3);
        }
        $base = 50 * $n * $level;
        $factor = 5 * $a * $b;
        if ($c > 0 && $factor > intdiv(PHP_INT_MAX - $base, $c)) {
            return null;
        }

        return $base + $factor * $c;
    }

    public static function level(int $xp): array
    {
        if ($xp < 0) {
            throw new \InvalidArgumentException('Negative lifetime XP');
        }
        $low = $high = 1;
        while (($threshold = self::threshold($high)) !== null && $threshold <= $xp) {
            $high *= 2;
        }
        while ($high - $low > 1) {
            $mid = intdiv($low + $high, 2);
            $threshold = self::threshold($mid);
            if ($threshold !== null && $threshold <= $xp) {
                $low = $mid;
            } else {
                $high = $mid;
            }
        }
        $progress = $xp - self::threshold($low);
        $cost = 100 * $low + 5 * ($low - 1) * ($low - 2);

        return ['lifetime_xp' => $xp, 'level' => $low, 'level_xp' => $progress, 'level_cost' => $cost, 'remaining_xp' => $cost - $progress];
    }

    public static function summary(int $group): array
    {
        return self::level((int) DB::table('group_xp_ledger')->where('group_id', $group)->sum('xp'));
    }

    // ActivityWriter holds the original group lock for both operations.
    public static function reconcile(Activity $activity): void
    {
        $key = ['group_id' => $activity->group_id, 'source_type' => 'activity', 'source_id' => $activity->id];
        $ledger = DB::table('group_xp_ledger');
        if (! $activity->exists) {
            $ledger->where($key)->delete();

            return;
        }
        $ledger->upsert([$key + ['xp' => config('progression.activity_xp')]], array_keys($key), ['xp']);
    }

    public static function rebuild(int $group, bool $check): bool
    {
        return DB::transaction(function () use ($group, $check) {
            $lock = Group::whereKey($group);
            $model = ($check ? $lock->sharedLock() : $lock->lockForUpdate())->firstOrFail();
            $rate = config('progression.activity_xp');
            $activities = DB::table('activities')->where('group_id', $group);
            $awards = DB::table('group_xp_ledger')->where('group_id', $group)->where('source_type', 'activity');
            $expected = $activities->count();
            $correct = (clone $awards)->where('xp', $rate)->whereIn('source_id', (clone $activities)->select('id'))->count();
            if ($correct === $expected && $awards->count() === $expected) {
                return GroupGoals::sync($model, $check);
            }
            if (! $check) {
                $awards->delete();
                DB::table('group_xp_ledger')->insertUsing(
                    ['group_id', 'source_type', 'source_id', 'xp'],
                    $activities->selectRaw('group_id, ?, id, ?', ['activity', $rate])
                );
            }

            if (! $check) {
                GroupGoals::sync($model, false);
            }

            return true;
        });
    }
}
