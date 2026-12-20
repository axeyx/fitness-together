<?php

namespace App\Services;

use Carbon\CarbonImmutable as Date;

final class Achievements
{
    // One-time goals use tier zero. Repeatable goals use the threshold in base units.
    // The original two variety milestones keep their original four requirements.
    private const ORIGINAL_SPORTS = ['walking', 'running', 'gym', 'dancing'];

    private const UNIQUE = [
        'beginning' => 1, 'better_together' => 1, 'side_by_side' => 10, 'beyond_barrier' => 4,
        'all_rounders' => 4, 'balanced_team' => 4, 'everyone_counts' => 1, 'comeback' => 1,
        'seasons' => 4, 'stronger_together' => 100, 'our_story' => 1,
        'high_ground' => 500, 'trail_mates' => 1,
    ];

    private const SCALE = ['gym' => 1, 'walking' => 1000, 'running' => 1000, 'dancing' => 3600, 'active_weeks' => 1, 'hiking' => 1000, 'hiking_ascent' => 100];

    private array $values = [];

    private array $next = self::SCALE;

    private array $awards = [];

    public static function nextTier(int $n): int
    {
        if ($n === 1) {
            return 5;
        }
        $power = 1;
        while ($n >= 10 * $power) {
            $power *= 10;
        }

        return match ($n) {
            $power => intdiv(5 * $power, 2),
            5 * $power => 10 * $power,
            default => 5 * $power,
        };
    }

    private function record(string $key, int $value, string $day): void
    {
        $this->values[$key] = max($value, $this->values[$key] ?? 0);
        if (isset(self::UNIQUE[$key])) {
            if ($value >= self::UNIQUE[$key]) {
                $this->awards[$key][0] ??= $day;
            }

            return;
        }
        $scale = self::SCALE[$key];
        while ($value >= $this->next[$key]) {
            $tier = $this->next[$key];
            $this->awards[$key][$tier] = $day;
            $this->next[$key] = self::nextTier(intdiv($tier, $scale)) * $scale;
        }
    }

    public function evaluate(array $weeks, Date $current, iterable $members): array
    {
        $seasons = $sports = $days = $gymDays = $hikeDays = [];
        $first = $previous = $lastWeek = null;
        $run = 0;
        foreach ($weeks as $key => $rows) {
            $week = Date::parse($key, $current->timezone);
            $weekly = $logged = [];
            if ($week <= $current) {
                $run = $lastWeek && $lastWeek->addWeek()->equalTo($week) ? $run + 1 : 1;
                $lastWeek = $week;
                $this->record('beyond_barrier', $run, $rows[0]->day);
                $this->record('active_weeks', ($this->values['active_weeks'] ?? 0) + 1, $rows[0]->day);
            }
            foreach ($rows as $row) {
                $day = $row->day;
                $date = Date::parse($day);
                $first ??= $date;
                $sport = $row->sport;
                if (in_array($sport, self::ORIGINAL_SPORTS, true)) {
                    $sports[$sport] = $weekly[$sport] = true;
                }
                $logged[$row->membership_id] = true;
                $days[$day][$row->user_id] = true;
                if ($sport === 'gym') {
                    $gymDays[$day][$row->user_id] = true;
                }
                $seasons[intdiv($date->month % 12, 3)] = true;
                $metrics = json_decode($row->metrics, true, flags: JSON_THROW_ON_ERROR);
                if ($sport === 'hiking') {
                    $hikeDays[$day][$row->user_id] = true;
                    $gain = $metrics['ascent_m'] ?? 0;
                    $this->record('high_ground', $gain, $day);
                    $this->record('hiking_ascent', ($this->values['hiking_ascent'] ?? 0) + $gain, $day);
                    if (count($hikeDays[$day]) >= 2) {
                        $this->record('trail_mates', 1, $day);
                    }
                }
                $amount = match ($sport) {
                    'gym' => 1,'dancing' => $row->seconds,'running','walking','hiking' => $metrics['meters'],
                };
                $this->record($sport, ($this->values[$sport] ?? 0) + $amount, $day);
                $this->record('beginning', 1, $day);
                $this->record('all_rounders', count($sports), $day);
                $this->record('balanced_team', count($weekly), $day);
                $this->record('seasons', count($seasons), $day);
                if ($date >= $first->addYearNoOverflow()) {
                    $this->record('our_story', 1, $day);
                }
                if ($previous && $date >= $previous->addDays(15)) {
                    $this->record('comeback', 1, $day);
                }
                $previous = $date;
            }
            if ($week < $current) {
                $eligible = [];
                $start = $week->utc();
                $end = $week->addWeek()->utc();
                foreach ($members as $member) {
                    if (Date::parse($member->joined_at, 'UTC') <= $start &&
                        (! $member->left_at || Date::parse($member->left_at, 'UTC') >= $end)) {
                        $eligible[$member->id] = true;
                    }
                }
                if (count($eligible) >= 2 && ! array_diff_key($eligible, $logged)) {
                    $this->record('everyone_counts', 1, $week->addWeek()->toDateString());
                }
            }
        }
        foreach ($days as $day => $people) {
            if (count($people) >= 2) {
                $this->record('better_together', 1, $day);
                $this->record('side_by_side', ($this->values['side_by_side'] ?? 0) + 1, $day);
            }
            if (count($gymDays[$day] ?? []) >= 2) {
                $this->record('stronger_together', ($this->values['stronger_together'] ?? 0) + 1, $day);
            }
        }
        $cards = $unlocks = [];
        foreach (self::UNIQUE + $this->next as $key => $target) {
            $dates = [];
            foreach ($this->awards[$key] ?? [] as $tier => $date) {
                $unlocks[$key.'.'.$tier] = ['achievement_key' => $key, 'tier' => $tier, 'version' => 1, 'unlocked_on' => $date];
                $dates[] = ['tier' => $tier, 'date' => $date];
            }
            $cards[] = ['key' => $key, 'repeatable' => isset(self::SCALE[$key]), 'value' => $this->values[$key] ?? 0, 'target' => $target, 'unlocks' => $dates];
        }

        return compact('cards', 'unlocks');
    }
}
