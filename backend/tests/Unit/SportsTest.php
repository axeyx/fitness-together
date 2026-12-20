<?php

namespace Tests\Unit;

use App\Journal\Sports;
use PHPUnit\Framework\TestCase;

class SportsTest extends TestCase
{
    public function test_rates_are_bounded_and_balanced(): void
    {
        foreach (range(1, 120) as $minutes) {
            $seconds = $minutes * 60;
            foreach (['running', 'walking', 'dancing', 'hiking'] as $sport) {
                $s = Sports::score(compact('sport', 'seconds'), ['meters' => 10000000, 'ascent_m' => 100000]);
                $this->assertLessThanOrEqual(ceil(155 * $minutes / 60), $s);
            }
        }
        foreach ([['hiking', 4000, 75], ['walking', 5000, 84], ['running', 10000, 119], ['dancing', 0, 100]] as [$sport, $meters, $expected]) {
            $this->assertSame($expected, Sports::score(['sport' => $sport, 'seconds' => 3600], compact('meters')));
        }
        $gym = fn ($mode, $sets) => Sports::score(['sport' => 'gym', 'seconds' => 3600, 'exercises' => [compact('mode', 'sets')]], []);
        $sets = array_fill(0, 15, ['reps' => 10, 'kg' => 40]);
        $this->assertSame(95, $gym('weighted', $sets));
        $this->assertGreaterThan(95, $gym('weighted', array_merge($sets, $sets)));
        $this->assertLessThan(95, $gym('assisted', $sets));
        $this->assertGreaterThan(95, $gym('bodyweight', $sets));
        $this->assertSame(95, $gym('timed', array_fill(0, 15, ['seconds' => 45])));
    }
}
