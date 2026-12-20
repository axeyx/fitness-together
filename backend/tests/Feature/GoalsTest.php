<?php

namespace Tests\Feature;

use App\Services\Membership;
use App\Services\Progression;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class GoalsTest extends TestCase
{
    use DatabaseTransactions;

    public function test_backdating_freezes_targets_and_reconciles_unlocks_and_bonuses(): void
    {
        $this->travelTo(Carbon::parse('2026-03-15 12:00'));
        $service = new Membership;
        $user = $service->create($this->consentingUser(['apple_subject' => 'goals', 'display_name' => 'A'])->id, ['name' => 'Group', 'timezone' => 'Europe/Luxembourg', 'emblem' => 'leaf']);
        $group = $user->current_group_id;
        $period = DB::table('group_memberships')->where('group_id', $group)->value('id');
        $route = '/api/v1/journal/'.$period;
        $this->getJson("$route/collection")->assertUnauthorized();
        Sanctum::actingAs($user);
        $this->getJson('/api/v1/journal/'.($period + 1).'/collection')->assertConflict();
        $this->getJson("$route/collection?group=3")->assertUnprocessable();
        $this->getJson("$route/collection")->assertJsonCount(20, 'cards')->assertJsonMissingPath('cards.0.user_id');
        $this->getJson("$route/contributions")->assertJsonPath('weekly.quest.target', 1)->assertJsonPath('weekly.quest.sport', null);
        $this->travelTo(Carbon::parse('2026-03-24 12:00'));
        $input = fn (string $at) => ['retry_key' => (string) Str::uuid(), 'sport' => 'running', 'meters' => 26000, 'seconds' => 7200, 'completed_at' => $at];
        $walk = ['sport' => 'walking', 'seconds' => 600, 'meters' => 500] + $input('2026-03-24T11:00:00Z');
        $this->postJson("$route/activities", $walk)->assertCreated();
        $this->postJson("$route/activities", $input('2026-03-25T09:00:00Z'))->assertCreated();
        $this->travelTo(Carbon::parse('2026-03-29 22:00:00'));
        $old = $input('2026-03-17T10:00:00Z');
        $id = $this->postJson("$route/activities", $old)->assertCreated()->json('data.id');
        $this->postJson("$route/activities", $old)->assertCreated();
        $this->getJson("$route/contributions")->assertJsonPath('weekly.quest.week', '2026-03-30')
            ->assertJsonPath('weekly.quest.target', 1)->assertJsonPath('weekly.quest.sport', 'running')
            ->assertJsonPath('weekly.consistency.run', 2)->assertJsonCount(2, 'weekly.history');
        $this->assertSame(4, DB::table('weekly_quest_snapshots')->where('group_id', $group)->count());
        $now = $input('2026-03-30T00:00:00Z');
        $latest = $this->postJson("$route/activities", $now)->assertCreated()->json('data.id');
        $this->getJson("$route/contributions")->assertJsonPath('weekly.quest.completed_on', '2026-03-30')
            ->assertJsonPath('weekly.quest.sport_met', 1)->assertJsonPath('weekly.consistency.run', 3)
            ->assertJsonPath('data.0.effort', DB::table('activities')->where('id', $latest)->value('effort'));
        $ledger = DB::table('group_xp_ledger')->where('group_id', $group)->where('source_type', 'quest');
        $this->assertSame(450, (int) $ledger->sum('xp'));
        $this->deleteJson("$route/activities/$latest", ['revision' => 1])->assertNoContent();
        $this->patchJson("$route/activities/$id", ['revision' => 1, 'meters' => 500, 'seconds' => 600] + $input('2026-03-24T13:00:00Z'))->assertOk();
        $this->getJson("$route/contributions")->assertJsonPath('weekly.quest.target', 1)->assertJsonPath('weekly.quest.sport', 'running')->assertJsonPath('weekly.consistency.run', 1)->assertJsonCount(1, 'weekly.history');
        $this->assertSame(150, (int) $ledger->sum('xp'));
        $unlocks = DB::table('achievement_unlocks')->where('group_id', $group)->where('achievement_key', 'running');
        $this->assertSame([1000, 5000, 10000, 25000], $unlocks->orderBy('tier')->pluck('tier')->all());
        $this->assertFalse(Progression::rebuild($group, true));
        $ledger->update(['xp' => 5]);
        $unlocks->update(['unlocked_on' => '2020-01-01']);
        $this->assertTrue(Progression::rebuild($group, true));
        $this->assertSame(5, (int) $ledger->sum('xp'));
        $this->assertTrue(Progression::rebuild($group, false));
        $this->assertSame(150, (int) $ledger->sum('xp'));
        $this->assertSame('2026-03-25', $unlocks->value('unlocked_on'));
        $this->assertFalse(Progression::rebuild($group, false));
        $service->leave($user, $period);
        Sanctum::actingAs($user->fresh());
        $this->getJson("$route/collection")->assertForbidden();
    }
}
