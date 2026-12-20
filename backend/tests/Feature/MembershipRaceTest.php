<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Membership;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

// Separate PHP processes see committed MariaDB rows, so this test manages its own fixtures.
class MembershipRaceTest extends TestCase
{
    private const GROUP = ['name' => 'Runners', 'timezone' => 'UTC', 'emblem' => 'waves'];

    private array $ids = [];

    private function person(): User
    {
        $user = $this->consentingUser(['apple_subject' => 'race:'.bin2hex(random_bytes(16)), 'display_name' => 'Runner']);
        $this->ids[] = $user->id;

        return $user;
    }

    private function race(array ...$commands): array
    {
        $workers = [];
        foreach ($commands as $cmd) {
            $p = proc_open([PHP_BINARY, base_path('tests/race-worker.php')], [['pipe', 'r'], ['pipe', 'w'], STDERR], $pipes);
            $workers[] = [$p, $pipes, $cmd];
        }
        foreach ($workers as [,$pipes]) {
            $this->assertSame("ready\n", fgets($pipes[1]));
        }
        foreach ($workers as [,$pipes,$cmd]) {
            fwrite($pipes[0], json_encode($cmd)."\n");
            fclose($pipes[0]);
        }
        $statuses = [];
        foreach ($workers as [$p,$pipes]) {
            $statuses[] = stream_get_contents($pipes[1]);
            fclose($pipes[1]);
            $this->assertSame(0, proc_close($p));
        }
        sort($statuses);

        return $statuses;
    }

    private function period(User $u): int
    {
        return DB::table('group_memberships')->where('active_user_id', $u->id)->value('id');
    }

    public function test_parallel_membership_transitions(): void
    {
        $this->assertSame('test', getenv('FJ_TARGET'));
        $s = new Membership;
        $a = $s->create($this->person()->id, self::GROUP);
        $b = $s->create($this->person()->id, self::GROUP);
        $invite = fn ($owner) => str_replace('-', '', $s->invite($owner, $this->period($owner))['code']);
        $x = $this->person();
        $this->assertSame(['200', '409'], $this->race(['create', $x->id, self::GROUP], ['join', $x->id, $invite($a)]));
        $y = $this->person();
        $this->assertSame(['200', '409'], $this->race(['join', $y->id, $invite($a)], ['join', $y->id, $invite($b)]));
        foreach ([$x, $y] as $u) {
            $this->assertSame($u->fresh()->current_group_id, DB::table('group_memberships')->find($this->period($u))->group_id);
        }
        $code = $invite($b);
        $this->assertSame(['200', '422'], $this->race(['join', $this->person()->id, $code], ['join', $this->person()->id, $code]));
        $i = $s->invite($a, $this->period($a));
        $who = $this->person();
        $result = $this->race(['join', $who->id, str_replace('-', '', $i['code'])], ['revoke', $a->id, [$this->period($a), $i['id']]]);
        $row = DB::table('group_invitations')->find($i['id']);
        $this->assertSame($row->used_at ? ['200', '404'] : ['200', '422'], $result);
        $this->assertNotSame((bool) $row->used_at, (bool) $row->revoked_at);
        $this->assertSame((bool) $row->used_at, (bool) $who->fresh()->current_group_id);
        $owner = $s->create($this->person()->id, self::GROUP);
        $peer = $s->join($this->person()->id, $invite($owner));
        $this->assertSame(['200', '200'], $this->race(['leave', $owner->id, $this->period($owner)], ['leave', $peer->id, $this->period($peer)]));
        $group = DB::table('groups')->find($owner->current_group_id);
        $this->assertSame(2, DB::table('group_memberships')->where('group_id', $group->id)->distinct()->count('departure_alias'));
        $this->assertNotNull($group->archived_at);
        $this->assertNull($group->owner_id);
    }

    public function test_two_simultaneous_activity_submissions_create_one_record(): void
    {
        $this->assertSame('test', getenv('FJ_TARGET'));
        $owner = (new Membership)->create($this->person()->id, self::GROUP);
        $period = $this->period($owner);
        DB::table('group_memberships')->where('id', $period)->update(['joined_at' => now()->subDay()]);
        $values = ['retry_key' => (string) Str::uuid(), 'sport' => 'walking', 'meters' => 1000, 'seconds' => 900, 'completed_at' => now()->setTime(12, 0)->format('Y-m-d\TH:i:s\Z')];
        // Force a real repair even if the rebuild acquires the group lock first.
        DB::table('group_xp_ledger')->insert(['group_id' => $owner->current_group_id, 'source_type' => 'activity', 'source_id' => 0, 'xp' => 50]);
        $command = ['save', $owner->id, [$period, $values]];
        $this->assertSame(['200', '200', '200'], $this->race($command, $command, ['rebuild', $owner->current_group_id, []]));
        $this->assertSame(400, (int) DB::table('group_xp_ledger')->where('group_id', $owner->current_group_id)->sum('xp'));
        $this->assertSame(1, DB::table('activities')->where('user_id', $owner->id)->count());
        $this->assertSame(1, DB::table('activity_requests')->where('user_id', $owner->id)->count());
    }

    protected function tearDown(): void
    {
        if ($this->ids) {
            DB::table('activity_requests')->whereIn('user_id', $this->ids)->delete();
            DB::table('activities')->whereIn('user_id', $this->ids)->delete();
            $groups = DB::table('group_memberships')->whereIn('user_id', $this->ids)->pluck('group_id');
            DB::table('group_xp_ledger')->whereIn('group_id', $groups)->delete();
            DB::table('group_invitations')->whereIn('group_id', $groups)->delete();
            DB::table('group_memberships')->whereIn('user_id', $this->ids)->delete();
            DB::table('users')->whereIn('id', $this->ids)->update(['current_group_id' => null]);
            DB::table('groups')->whereIn('id', $groups)->delete();
            DB::table('users')->whereIn('id', $this->ids)->delete();
        }
        parent::tearDown();
    }
}
