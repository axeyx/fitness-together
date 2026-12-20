<?php

namespace App\Services;

use Carbon\CarbonImmutable as Date;

final class WeeklyGoals
{
    // Rows arrive in UTC start order with ID as the tie-break.
    public static function weeks(iterable $rows, string $zone): array
    {
        $weeks = [];
        foreach ($rows as $row) {
            $local = Date::parse($row->started_at, 'UTC')->setTimezone($zone);
            $row->day = $local->toDateString();
            $weeks[$local->startOfWeek(Date::MONDAY)->toDateString()][] = $row;
        }
        ksort($weeks);

        return $weeks;
    }

    public static function snapshots(Date $created, Date $current, array $weeks, array $stored, int $activeMembers = 1): array
    {
        $start = $created->startOfWeek(Date::MONDAY);
        $firstFull = $created->equalTo($start) ? $start : $start->addWeek();
        $result = [];
        for ($date = $start; $date <= $current; $date = $date->addWeek()) {
            $key = $date->toDateString();
            if (isset($stored[$key])) {
                $rule = array_intersect_key($stored[$key], array_flip(['version', 'target', 'sport', 'goal', 'amount']));
            } else {
                $counts = [];
                $priorRows = [];
                $n = 0;
                for ($prior = $date->subWeek(); $prior >= $firstFull && $n < 4; $prior = $prior->subWeek()) {
                    $n++;
                    foreach ($weeks[$prior->toDateString()] ?? [] as $row) {
                        $priorRows[] = $row;
                        $counts[$row->sport] = ($counts[$row->sport] ?? 0) + 1;
                    }
                }
                ksort($counts);
                $rule = ['version' => 2, 'target' => max(1, min(14, (int) ceil(array_sum($counts) / max(1, $n)))),
                    'sport' => count($counts) > 1 ? array_search(max($counts), $counts, true) : null];
                // Introduce variety after four full weeks with a usable baseline.
                if ($n === 4 && count($priorRows) >= 8) {
                    $options = ['days', 'duration', 'sports', 'members', 'effort'];
                    $goal = $options[((int) $date->format('W')) % count($options)];
                    $amount = match ($goal) {
                        'days' => min(5, (int) ceil(count(array_unique(array_column($priorRows, 'day'))) / 4)),
                        'duration' => min(180, (int) ceil(array_sum(array_column($priorRows, 'seconds')) / 240)),
                        'effort' => min(400, (int) ceil(array_sum(array_column($priorRows, 'effort')) / 4)),
                        'sports' => min(2, count($counts)),
                        'members' => min(2, $activeMembers, count(array_unique(array_column($priorRows, 'user_id'))))
                    };
                    if ($amount > 1) {
                        $rule['sport'] = null;
                        $rule['goal'] = $goal;
                        $rule['amount'] = $amount;
                    }
                }
            }
            $rule += ['goal' => null, 'amount' => 0];
            $seen = [];
            $progress = 0;
            $met = false;
            $completed = null;
            $entries = $weeks[$key] ?? [];
            foreach ($entries as $i => $entry) {
                $met = $met || $entry->sport === $rule['sport'];
                $field = match ($rule['goal']) {
                    'days' => 'day','members' => 'user_id','sports' => 'sport',default => null
                };
                if ($field) {
                    $seen[$entry->$field] = true;
                }
                $progress = match ($rule['goal']) {
                    'duration' => $progress + $entry->seconds,
                    'effort' => $progress + $entry->effort,
                    default => count($seen)
                };
                if (! $completed && $i + 1 >= $rule['target'] && (! $rule['sport'] || $met) && $progress >= $rule['amount'] * ($rule['goal'] === 'duration' ? 60 : 1)) {
                    $completed = $entry->day;

                }
            }
            $result[$key] = $rule + ['progress' => $rule['goal'] === 'duration' ? intdiv($progress, 60) : $progress, 'week' => $key, 'activities' => count($entries), 'sport_met' => (int) $met, 'completed_on' => $completed];
        }

        return $result;
    }

    public static function consistency(array $weeks, Date $current): array
    {
        $last = null;
        $run = $best = $active = 0;
        foreach ($weeks as $key => $rows) {
            if ($key > $current->toDateString()) {
                break;
            }
            $day = Date::parse($key);
            $active++;
            $run = $last && $last->addWeek()->equalTo($day) ? $run + 1 : 1;
            $best = max($best, $run);
            $last = $day;
        }
        if (! $last || $last->toDateString() < $current->subWeek()->toDateString()) {
            $run = 0;
        }

        return compact('active', 'run', 'best');
    }
}
