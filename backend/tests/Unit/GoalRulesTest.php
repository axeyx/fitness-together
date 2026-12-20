<?php

namespace Tests\Unit;

use App\Services\Achievements;
use App\Services\WeeklyGoals;
use Carbon\CarbonImmutable as Date;
use PHPUnit\Framework\TestCase;

final class GoalRulesTest extends TestCase
{
    private function entry(string $at, string $sport = 'gym', int $user = 1, int $membership = 1): object
    {
        return (object) ['started_at' => $at, 'sport' => $sport, 'user_id' => $user, 'membership_id' => $membership, 'seconds' => 3600, 'metrics' => json_encode(['meters' => 5000])];
    }

    public function test_local_mondays_cross_dst_and_year_boundaries(): void
    {
        foreach ([
            ['2026-03-29 21:59:59', '2026-03-29 22:00', '2026-03-23', '2026-03-30'],
            ['2026-10-25 22:59:59', '2026-10-25 23:00', '2026-10-19', '2026-10-26'],
            ['2025-01-05 22:59:59', '2025-01-05 23:00', '2024-12-30', '2025-01-06'],
        ] as [$before,$after,$first,$second]) {
            $weeks = WeeklyGoals::weeks([$this->entry($before), $this->entry($after)], 'Europe/Luxembourg');
            $this->assertSame([$first, $second], array_keys($weeks));
            $monday = Date::parse($second, 'Europe/Luxembourg');
            $this->assertSame(['active' => 2, 'run' => 2, 'best' => 2], WeeklyGoals::consistency($weeks, $monday->addWeek()));
            $this->assertSame(0, WeeklyGoals::consistency($weeks, $monday->addWeeks(2))['run']);
        }
    }

    public function test_partial_week_empty_weeks_cap_tie_and_fixed_targets(): void
    {
        $created = Date::parse('2026-01-01');
        $rows = array_fill(0, 10, $this->entry('2026-01-02'));
        foreach (['running', 'gym', 'gym', 'running', 'gym', 'running'] as $sport) {
            $rows[] = $this->entry('2026-01-06', $sport);
        }
        $rows[] = $this->entry('2026-02-02');
        $weeks = WeeklyGoals::weeks($rows, 'UTC');
        $now = Date::parse('2026-02-02');
        $snap = WeeklyGoals::snapshots($created, $now, $weeks, []);
        $this->assertCount(6, $snap);
        $this->assertSame(1, $snap['2026-01-05']['target']);
        $this->assertSame(6, $snap['2026-01-12']['target']);
        $this->assertSame(2, $snap['2026-02-02']['target']);
        $this->assertSame('gym', $snap['2026-02-02']['sport']);
        $this->assertNull($snap['2026-02-02']['completed_on']);
        $weeks = WeeklyGoals::weeks([$this->entry('2026-02-02', 'running'), $this->entry('2026-02-03')], 'UTC');
        $revised = WeeklyGoals::snapshots($created, $now->addWeek(), $weeks, $snap);
        $this->assertSame('2026-02-03', $revised['2026-02-02']['completed_on']);
        $this->assertSame(1, $revised['2026-02-09']['target']);
        $this->assertSame('gym', $revised['2026-02-09']['sport']);
    }

    public function test_all_families_thresholds_and_anniversary(): void
    {
        $tier = 1;
        foreach ([5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000] as $expected) {
            $tier = Achievements::nextTier($tier);
            $this->assertSame($expected, $tier);
        }
        $first = Date::parse('2024-02-29');
        $rows = [];
        for ($i = 0; $i < 100; $i++) {
            $at = $first->addDays($i)->toDateString();
            $rows[] = $this->entry($at);
            $rows[] = $this->entry($at, 'gym', 2, 2);
            if ($i < 5) {
                $rows[] = $this->entry($at, 'walking');
            }
            if ($i === 0) {
                $rows[] = $this->entry($at, 'dancing');
                $rows[] = $this->entry($at, 'running');
                $hike = $this->entry($at, 'hiking');
                $hike->metrics = json_encode(['meters' => 5000, 'ascent_m' => 500]);
                $rows[] = $hike;
                $rows[] = $this->entry($at, 'hiking', 2, 2);
            }
        }
        $rows[] = $this->entry('2024-09-01');
        $rows[] = $this->entry('2025-02-28');
        $members = [(object) ['id' => 1, 'joined_at' => '2024-01-01', 'left_at' => null], (object) ['id' => 2, 'joined_at' => '2024-01-01', 'left_at' => null]];
        $result = (new Achievements)->evaluate(WeeklyGoals::weeks($rows, 'UTC'), Date::parse('2025-03-03'), $members);
        $cards = array_column($result['cards'], null, 'key');
        $this->assertCount(20, $cards);
        foreach ($cards as $key => $card) {
            $this->assertNotEmpty($card['unlocks'], $key);
        }
        $this->assertSame('2025-02-28', $result['unlocks']['our_story.0']['unlocked_on']);
        $this->assertSame('2024-09-01', $result['unlocks']['seasons.0']['unlocked_on']);
        $this->assertSame('2024-06-07', $result['unlocks']['stronger_together.0']['unlocked_on']);
        $this->assertSame('2024-03-09', $result['unlocks']['side_by_side.0']['unlocked_on']);
        $this->assertSame([1000, 5000, 10000, 25000], array_column($cards['walking']['unlocks'], 'tier'));
        $this->assertSame(50000, $cards['walking']['target']);
        $this->assertSame(18000, $cards['dancing']['target']);
    }

    public function test_distinct_people_and_full_week_membership_across_dst(): void
    {
        $start = Date::parse('2026-03-23', 'Europe/Luxembourg');
        $members = [(object) ['id' => 1, 'joined_at' => '2026-03-22 23:00', 'left_at' => null], (object) ['id' => 2, 'joined_at' => '2026-03-22 23:00', 'left_at' => '2026-03-29 22:00'], (object) ['id' => 3, 'joined_at' => '2026-03-22 23:00:00.001', 'left_at' => null]];
        $entries = [$this->entry('2026-03-23 23:10'), $this->entry('2026-03-24', 'gym', 1, 4)];
        $evaluate = fn ($rows, $date, $m) => (new Achievements)->evaluate(WeeklyGoals::weeks($rows, 'Europe/Luxembourg'), $date, $m)['unlocks'];
        $one = $evaluate($entries, $start->addWeek(), [$members[0]]);
        $this->assertArrayNotHasKey('better_together.0', $one);
        $this->assertArrayNotHasKey('everyone_counts.0', $one);
        $entries[] = $this->entry('2026-03-24', 'gym', 2, 2);
        $this->assertArrayNotHasKey('everyone_counts.0', $evaluate($entries, $start, $members));
        $closed = $evaluate($entries, $start->addWeek(), $members);
        $this->assertSame('2026-03-30', $closed['everyone_counts.0']['unlocked_on']);
        $this->assertSame('2026-03-24', $closed['better_together.0']['unlocked_on']);
        $members[1]->left_at = '2026-03-29 21:59:59.999';
        $this->assertArrayNotHasKey('everyone_counts.0', $evaluate($entries, $start->addWeek(), $members));
    }

    public function test_rotating_weekly_goals_freeze_and_require_available_contributors(): void
    {
        $start = Date::parse('2026-01-05', 'UTC');
        $rows = [];
        for ($i = 0; $i < 9; $i++) {
            foreach ([1 => 'running', 2 => 'gym'] as $member => $sport) {
                $row = $this->entry($start->addWeeks($i)->addDays($member)->toDateString(), $sport, $member, $member);
                $row->effort = 90;
                $rows[] = $row;
            }
        }
        $weeks = WeeklyGoals::weeks($rows, 'UTC');
        $end = $start->addWeeks(8);
        $all = WeeklyGoals::snapshots($start, $end, $weeks, [], 2);
        $single = WeeklyGoals::snapshots($start, $end, $weeks, [], 1);
        $frozen = WeeklyGoals::snapshots($start, $end, [], $all);
        $amounts = ['effort' => 180, 'days' => 2, 'sports' => 2, 'members' => 2, 'duration' => 120];
        $recent = array_slice($all, -5, null, true);
        $this->assertEqualsCanonicalizing(array_keys($amounts), array_column($recent, 'goal'));
        foreach ($recent as $key => $rule) {
            $this->assertSame($amounts[$rule['goal']], $rule['amount']);
            $this->assertSame($rule['amount'], $rule['progress']);
            $this->assertNotNull($rule['completed_on']);
            $this->assertSame($rule['goal'], $frozen[$key]['goal']);
            $this->assertNull($frozen[$key]['completed_on']);
            $this->assertNotSame('members', $single[$key]['goal']);
        }
    }
}
