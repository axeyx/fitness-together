<?php

namespace Tests\Unit;

use App\Services\Progression;
use PHPUnit\Framework\TestCase;

class ProgressionTest extends TestCase
{
    public function test_thresholds_and_large_jumps_use_integer_arithmetic(): void
    {
        $this->assertSame(['lifetime_xp' => 0, 'level' => 1, 'level_xp' => 0, 'level_cost' => 100, 'remaining_xp' => 100], Progression::level(0));
        foreach ([2, 3, 4, 5, 10, 20, 1234567, 1500000] as $level) {
            $threshold = Progression::threshold($level);
            $before = Progression::level($threshold - 1);
            $this->assertSame($level - 1, $before['level']);
            $this->assertSame(1, $before['remaining_xp']);
            foreach ([0, 1] as $offset) {
                $values = Progression::level($threshold + $offset);
                $this->assertSame($level, $values['level']);
                $this->assertSame($offset, $values['level_xp']);
                $this->assertSame(100 * $level + 5 * ($level - 1) * ($level - 2) - $offset, $values['remaining_xp']);
            }
        }
        $max = Progression::level(PHP_INT_MAX);
        $this->assertGreaterThan(0, $max['remaining_xp']);
        $this->assertSame(PHP_INT_MAX, Progression::threshold($max['level']) + $max['level_xp']);
    }
}
