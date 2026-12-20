<?php

namespace App\Services;

use Carbon\CarbonImmutable as Date;
use Illuminate\Database\Query\Builder;

final class Statistics
{
    public static function report(Builder $query, string $sport, bool $mine, Date $today, int $page, ?Date $from, ?Date $until): array
    {
        $zone = $today->timezoneName;
        $distribution = (clone $query)->groupBy('sport')->orderBy('sport')->selectRaw('sport, COUNT(*) AS sessions, SUM(seconds) AS duration')->get()
            ->map(fn ($row) => ['sport' => $row->sport, 'count' => $row->sessions, 'seconds' => (int) $row->duration]);
        $result = ['count' => $distribution->sum('count'), 'seconds' => $distribution->sum('seconds'), 'distribution' => $distribution];

        // MariaDB installations need not have named zone tables. Only read UTC starts
        // and the measurements needed for the chart, never individual identities.
        $distance = in_array($sport, ['walking', 'running', 'hiking'], true);
        $dates = (clone $query)->orderBy('started_at')->select('started_at', 'seconds');
        if ($distance) {
            $dates->selectRaw("JSON_VALUE(metrics, '$.meters') AS meters");
        }
        if ($sport === 'hiking') {
            $dates->selectRaw("JSON_VALUE(metrics, '$.ascent_m') AS ascent_m");
        }
        $gain = $highest = $recorded = 0;
        $days = $weeks = [];
        $meters = $longest = 0;
        foreach ($dates->cursor() as $row) {
            $local = Date::parse($row->started_at, 'UTC')->setTimezone($zone);
            $day = $local->toDateString();
            $weeks[$local->startOfWeek(Date::MONDAY)->toDateString()] = true;
            $days[$day] ??= ['count' => 0, 'seconds' => 0, 'meters' => 0];
            $days[$day]['count']++;
            $days[$day]['seconds'] += $row->seconds;
            $m = (int) ($row->meters ?? 0);
            $days[$day]['meters'] += $m;
            $meters += $m;
            $longest = max($longest, $m);
            if (isset($row->ascent_m)) {
                $recorded++;
                $gain += (int) $row->ascent_m;
                $highest = max($highest, (int) $row->ascent_m);
            }
        }
        ksort($weeks);
        ksort($days);
        $result += ['days' => count($days), 'weeks' => count($weeks), 'consistency' => WeeklyGoals::consistency($weeks, $today->startOfWeek(Date::MONDAY)),
            'series' => self::series($days, $from, $until)];
        if ($distance) {
            $result += ['meters' => $meters, 'longest' => $longest];
        }
        if ($sport === 'hiking') {
            $result += ['ascent_m' => $recorded ? $gain : null, 'max_ascent_m' => $recorded ? $highest : null, 'ascent_count' => $recorded];
        }
        if ($sport === 'gym') {
            $sets = (clone $query)->join('workout_exercises as e', 'e.activity_id', '=', 'a.id')->join('workout_sets as s', 's.workout_exercise_id', '=', 'e.id');
            $totals = (clone $sets)->selectRaw("COUNT(*) AS total, SUM(s.reps) AS reps, SUM(IF(e.mode='weighted',s.kg*s.reps,0)) AS volume")->first();
            $result += ['sets' => $totals->total, 'reps' => (int) $totals->reps, 'volume_kg' => (float) $totals->volume];
            if ($mine) {
                // One best weighted set per exercise and workout. Unlisted movements are not comparable.
                $loads = $sets->where('e.mode', 'weighted')->where('e.name', '!=', 'Other')->selectRaw('a.id, a.started_at, MIN(e.name) AS label, MAX(s.kg) AS load_kg, MAX(MAX(s.kg)) OVER (PARTITION BY BINARY LOWER(TRIM(e.name))) AS record_kg')
                    ->groupBy('a.id', 'a.started_at')->groupByRaw('BINARY LOWER(TRIM(e.name))')
                    ->orderByDesc('a.started_at')->orderByDesc('a.id')->orderByRaw('BINARY LOWER(TRIM(e.name))');
                $result += self::details($loads, $page, fn ($row) => ['label' => $row->label, 'day' => Date::parse($row->started_at, 'UTC')->setTimezone($zone)->toDateString(), 'kg' => (float) $row->load_kg, 'record' => (float) $row->record_kg]);
            }
        }
        if ($sport === 'dancing') {
            $field = "JSON_VALUE(metrics, '$.genre')";
            $breakdown = (clone $query)->selectRaw("MIN($field) AS label, COUNT(*) AS sessions, SUM(seconds) AS duration")
                ->groupByRaw("BINARY LOWER($field)")->orderByDesc('sessions')->orderByRaw("BINARY LOWER($field)");
            $result += self::details($breakdown, $page, fn ($row) => ['label' => $row->label, 'count' => $row->sessions, 'seconds' => (int) $row->duration]);
        }

        return $result;
    }

    private static function details(Builder $query, int $page, callable $format): array
    {
        $rows = $query->paginate(10, ['*'], 'page', $page);

        return ['details' => array_map($format, $rows->items()), 'last_page' => $rows->lastPage(), 'distinct' => $rows->total()];
    }

    private static function series(array $days, ?Date $from, ?Date $until): array
    {
        if (! $days) {
            return [];
        }
        $start = Date::parse($from?->toDateString() ?? array_key_first($days), 'UTC');
        $end = Date::parse($until?->subDay()->toDateString() ?? array_key_last($days), 'UTC');
        $unit = match (true) {
            $start->addDays(31) >= $end => 'day',
            $start->addMonthsNoOverflow(24) >= $end => 'month',
            default => 'year'
        };
        $series = [];
        foreach ($days as $date => $values) {
            $key = Date::parse($date, 'UTC')->startOf($unit)->toDateString();
            $series[$key] ??= ['count' => 0, 'seconds' => 0, 'meters' => 0];
            foreach ($values as $field => $value) {
                $series[$key][$field] += $value;
            }
        }
        $points = [];
        for ($d = $start->startOf($unit); $d <= $end; $d = $d->addUnit($unit)) {
            $key = $d->toDateString();
            $points[] = ['date' => $key, 'unit' => $unit] + ($series[$key] ?? ['count' => 0, 'seconds' => 0, 'meters' => 0]);
        }

        return $points;
    }
}
