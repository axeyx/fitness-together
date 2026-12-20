<?php

namespace App\Journal;

use Illuminate\Validation\Rule;

final class Sports
{
    public const TYPES = ['walking', 'running', 'dancing', 'gym', 'hiking'];

    public const VERSION = 2;

    public static function rules(mixed $type): array
    {
        $distance = ['meters' => 'required|integer:strict|min:1|max:10000000'];

        return match ($type) {
            'walking', 'running' => $distance,
            'hiking' => $distance + ['ascent_m' => 'sometimes|integer:strict|between:0,100000'],
            'dancing' => ['genre' => ['required', 'string', Rule::in(Catalogue::genres())]],
            'gym' => [
                'exercises' => 'required|array|list|min:1|max:30',
                'exercises.*' => 'required|array:name,mode,sets',
                'exercises.*.name' => ['required', 'string', Rule::in(Catalogue::exercises())],
                'exercises.*.mode' => ['required', 'string', Rule::in(['weighted', 'bodyweight', 'assisted', 'timed'])],
                'exercises.*.sets' => 'required|array|list|min:1|max:30',
                'exercises.*.sets.*' => 'required|array:reps,kg,seconds',
                'exercises.*.sets.*.reps' => 'sometimes|integer:strict|between:1,1000',
                'exercises.*.sets.*.seconds' => 'sometimes|integer:strict|between:1,86400',
                'exercises.*.sets.*.kg' => 'sometimes|numeric|decimal:0,2|between:0,2000',
            ],default => []
        };
    }

    public static function metrics(array $v): array
    {
        return match ($v['sport']) {
            'walking', 'running' => ['meters' => $v['meters']],
            'hiking' => array_intersect_key($v, ['meters' => true, 'ascent_m' => true]),
            'dancing' => ['genre' => $v['genre']],
            'gym' => self::gym($v['exercises'])
        };
    }

    private static function gym(array $exercises): array
    {
        $count = $volume = 0;
        foreach ($exercises as $e) {
            foreach ($e['sets'] as $set) {
                $count++;
                if ($e['mode'] === 'weighted') {
                    $volume += (int) round($set['kg'] * 100) * $set['reps'];
                }
            }
        }

        return ['sets' => $count, 'volume_kg' => $volume / 100];
    }

    public static function score(array $v, array $metrics): int
    {
        $hours = $v['seconds'] / 3600;
        $speed = ($metrics['meters'] ?? 0) / 1000 / $hours;
        $climb = ($metrics['ascent_m'] ?? 0) / $hours;
        // Saturating rates keep unusual inputs loggable without unlimited intensity.
        $rate = match ($v['sport']) {
            'walking' => 28 + 112 * $speed ** 2 / (25 + $speed ** 2),
            'running' => 45 + 110 * $speed ** 2 / (49 + $speed ** 2),
            'hiking' => 35 + 80 * $speed ** 2 / (16 + $speed ** 2) + 35 * $climb / (300 + $climb),
            'dancing' => 100,
            'gym' => self::gymRate($v['exercises'], $hours)
        };

        return (int) round($rate * (min(2, $hours) + log1p(max(0, $hours - 2))));
    }

    private static function gymRate(array $exercises, float $hours): float
    {
        $work = 0;
        foreach ($exercises as $exercise) {
            foreach ($exercise['sets'] as $set) {
                $load = (float) ($set['kg'] ?? 0);
                $reps = $set['reps'] ?? 0;
                $work += match ($exercise['mode']) {
                    'timed' => 2 * $set['seconds'] / (45 + $set['seconds']),
                    'weighted' => 2 * $reps / (10 + $reps) * (.65 + .7 * $load / (40 + $load)),
                    'bodyweight' => 2 * $reps / (10 + $reps) * (1 + .35 * $load / (20 + $load)),
                    'assisted' => 2 * $reps / (10 + $reps) * (.55 + .45 * 40 / (40 + $load))
                };
            }
        }

        return 40 + 110 * $work / ($work + 15 * $hours);
    }
}
