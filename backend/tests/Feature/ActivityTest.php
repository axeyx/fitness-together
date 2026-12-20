<?php

namespace Tests\Feature;

use App\Journal\Catalogue;
use App\Journal\Sports;
use App\Models\Activity;
use App\Models\User;
use App\Services\Membership;
use App\Services\Progression;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ActivityTest extends TestCase
{
    use DatabaseTransactions;

    private User $a;

    private User $b;

    private string $url;

    private string $other;

    private function person(string $name): User
    {
        return $this->consentingUser(['apple_subject' => 'activity:'.$name, 'display_name' => $name]);
    }

    private function period(User $u): int
    {
        return DB::table('group_memberships')->where('active_user_id', $u->id)->value('id');
    }

    private function login(User $u): void
    {
        Sanctum::actingAs($u->fresh());
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->travel(-2)->days();
        $s = new Membership;
        $this->a = $s->create($this->person('A')->id, ['name' => 'Group', 'timezone' => 'UTC', 'emblem' => 'leaf']);
        $code = $s->invite($this->a, $this->period($this->a))['code'];
        $this->b = $s->join($this->person('B')->id, str_replace('-', '', $code));
        $this->travelBack();
        $this->login($this->a);
        $this->url = '/api/v1/journal/'.$this->period($this->a).'/activities';
        $this->other = '/api/v1/journal/'.$this->period($this->b).'/activities';
    }

    private function input(array $changes = []): array
    {
        return $changes + ['sport' => 'running', 'seconds' => 1500, 'completed_at' => now()->subMinute()->format('Y-m-d\TH:i:s\Z'), 'retry_key' => (string) Str::uuid()];
    }

    public function test_retry_correction_conflict_permissions_and_deletion(): void
    {
        $data = $this->input(['meters' => 5059]);
        $id = $this->postJson($this->url, $data)->assertCreated()->assertJsonPath('data.effort', 53)->assertJsonPath('data.revision', 1)->json('data.id');
        $this->postJson($this->url, $data)->assertCreated()->assertJsonPath('data.id', $id);
        $this->postJson($this->url, ['meters' => 4000] + $data)->assertConflict();
        $this->getJson($this->url)->assertJsonCount(1, 'data')->assertJsonMissingPath('data.0.effort');
        $edit = $this->input(['revision' => 1, 'meters' => 99]);
        $this->patchJson("$this->url/$id", $edit)->assertOk()->assertJsonPath('data.effort', 19);
        $this->patchJson("$this->url/$id", $edit)->assertOk()->assertJsonPath('data.revision', 2);
        $this->patchJson("$this->url/$id", ['retry_key' => (string) Str::uuid()] + $edit)->assertConflict();
        $this->login($this->b);
        $this->getJson("$this->other/$id")->assertOk()->assertJsonMissingPath('data.effort');
        $this->deleteJson("$this->other/$id", ['revision' => 2])->assertForbidden();
        $this->login($this->a);
        $this->deleteJson("$this->url/$id", ['revision' => 2])->assertNoContent();
        $this->postJson($this->url, $data)->assertConflict();
        $this->getJson("$this->url/$id")->assertNotFound();
    }

    public function test_validation_time_windows_walking_and_dance(): void
    {
        foreach ([now()->addMinute(), now()->subDays(2)] as $when) {
            $time = $when->format('Y-m-d\TH:i:s\Z');
            $this->postJson($this->url, $this->input(['meters' => 1000, 'completed_at' => $time]))->assertCreated()->assertJsonPath('data.completed_at', $time);
        }
        foreach ([['sport' => 'cycling'], ['effort' => 10], ['group_id' => 1], ['seconds' => 0], ['seconds' => 604801], ['meters' => -1], ['meters' => 10000001], ['meters' => 1.5], ['sport' => 'walking', 'city' => 'Paris'], ['location' => 'Paris'], ['timezone' => 'UTC'], ['completed_at' => 'invalid'], ['notes' => 'removed']] as $bad) {
            $this->postJson($this->url, $this->input($bad + ['meters' => 1000]))->assertUnprocessable();
        }
        $id = $this->postJson($this->url, $this->input(['sport' => 'walking', 'meters' => 1899]))->assertCreated()->assertJsonPath('data.effort', 33)->json('data.id');
        $this->assertSame(['meters' => 1899], Activity::find($id)->metrics);
        $this->postJson($this->url, $this->input(['sport' => 'dancing', 'genre' => 'Custom genre']))->assertUnprocessable();
        $this->postJson($this->url, $this->input(['sport' => 'dancing', 'genre' => 'Other']))->assertCreated();
        $this->postJson($this->url, $this->input(['sport' => 'dancing', 'genre' => 'Salsa', 'seconds' => 179]))->assertCreated()->assertJsonPath('data.effort', 5);
    }

    public function test_location_cleanup_removes_old_metrics_and_award(): void
    {
        $id = $this->postJson($this->url, $this->input(['sport' => 'walking', 'meters' => 1200]))->assertCreated()->json('data.id');
        $group = $this->a->current_group_id;
        $xp = DB::table('group_xp_ledger')->where('group_id', $group)->sum('xp');
        DB::table('activities')->where('id', $id)->update(['metrics' => json_encode(['meters' => 1200, 'city' => 'Town', 'city_key' => 'town'])]);
        $award = DB::table('achievement_unlocks')->insertGetId(['group_id' => $group, 'achievement_key' => 'city_explorers', 'tier' => 0, 'version' => 1, 'unlocked_on' => today()]);
        DB::table('group_xp_ledger')->insert(['group_id' => $group, 'source_type' => 'achievement', 'source_id' => $award, 'xp' => 100]);
        DB::table('journal_events')->insert(['group_id' => $group, 'kind' => 'achievement', 'source' => $award, 'xp' => 100, 'created_at' => now()]);

        (require database_path('migrations/2026_12_20_000001_remove_activity_locations.php'))->up();

        $this->assertSame(['meters' => 1200], Activity::findOrFail($id)->metrics);
        $this->assertDatabaseMissing('achievement_unlocks', ['id' => $award]);
        $this->assertDatabaseMissing('journal_events', ['kind' => 'achievement', 'source' => $award]);
        $this->assertSame($xp, DB::table('group_xp_ledger')->where('group_id', $group)->sum('xp'));
    }

    public function test_catalogue_cleanup_preserves_measurements_and_excludes_other_from_records(): void
    {
        $this->assertFalse(DB::getSchemaBuilder()->hasColumn('activities', 'notes'));
        $this->assertFalse(DB::getSchemaBuilder()->hasColumn('activities', 'timezone'));
        $exercise = ['name' => 'Other', 'mode' => 'weighted', 'sets' => [['reps' => 5, 'kg' => 20]]];
        $id = $this->postJson($this->url, $this->input(['sport' => 'gym', 'exercises' => [$exercise]]))->assertCreated()->json('data.id');
        $dance = $this->postJson($this->url, $this->input(['sport' => 'dancing', 'genre' => 'Salsa']))->assertCreated()->json('data.id');
        DB::table('workout_exercises')->where('activity_id', $id)->update(['name' => 'Unknown movement']);
        DB::table('activities')->where('id', $dance)->update(['metrics' => json_encode(['genre' => 'SALSA'])]);
        (require database_path('migrations/2026_12_20_000002_simplify_activity_data.php'))->up();
        (require database_path('migrations/2026_12_20_000003_exercise_names.php'))->up();
        $this->getJson("$this->url/$id")->assertJsonPath('data.exercises.0.name', 'Other');
        $this->getJson("$this->url/$dance")->assertJsonPath('data.metrics.genre', 'Salsa');
        $this->getJson(dirname($this->url).'/statistics?scope=mine&timezone=UTC&range=all&sport=gym')
            ->assertJsonPath('volume_kg', 100)->assertJsonCount(0, 'details');
    }

    public function test_every_bundled_exercise_passes_gym_validation(): void
    {
        $names = Catalogue::exercises();
        $this->assertCount(898, array_unique($names));
        foreach (array_chunk($names, 30) as $batch) {
            $exercises = array_map(fn ($name) => ['name' => $name, 'mode' => 'timed', 'sets' => [['seconds' => 30]]], $batch);
            $this->assertTrue(validator(compact('exercises'), Sports::rules('gym'))->passes());
        }
    }

    public function test_catalogue_exercise_names_modes_and_order(): void
    {
        $path = dirname($this->url).'/exercises';
        $this->getJson($path)->assertNotFound();
        $this->postJson($path)->assertNotFound();
        $this->assertFalse(DB::getSchemaBuilder()->hasTable('exercises'));
        $this->assertFalse(DB::getSchemaBuilder()->hasTable('exercise_aliases'));
        $this->assertFalse(DB::getSchemaBuilder()->hasColumn('workout_exercises', 'exercise_id'));
        $sets = [['name' => 'Other', 'mode' => 'timed', 'sets' => [['seconds' => 40]]], ['name' => 'Barbell Incline Bench Press - Medium Grip', 'mode' => 'weighted', 'sets' => [['kg' => '10.25', 'reps' => 10], ['kg' => 20, 'reps' => 3]]], ['name' => 'Barbell Incline Bench Press - Medium Grip', 'mode' => 'bodyweight', 'sets' => [['kg' => 0, 'reps' => 3]]], ['name' => 'Barbell Incline Bench Press - Medium Grip', 'mode' => 'assisted', 'sets' => [['kg' => 15, 'reps' => 10]]]];
        $input = $this->input(['sport' => 'gym', 'exercises' => $sets]);
        $id = $this->postJson($this->url, $input)->assertCreated()->assertJsonPath('data.effort', 33)->assertJsonPath('data.metrics.volume_kg', 162.5)->assertJsonPath('data.exercises.1.sets.0.kg', '10.25')->json('data.id');
        $replay = $input;
        $replay['exercises'][1]['sets'][0] = array_reverse($replay['exercises'][1]['sets'][0], true);
        $this->postJson($this->url, $replay)->assertCreated()->assertJsonPath('data.id', $id);
        $replay['exercises'] = array_reverse($sets);
        $this->postJson($this->url, $replay)->assertConflict();
        $this->getJson("$this->url/$id")->assertJsonPath('data.exercises.0.name', 'Other')->assertJsonPath('data.exercises.1.name', 'Barbell Incline Bench Press - Medium Grip')->assertJsonMissingPath('data.exercises.1.exercise_id');
        foreach (['Custom lift', '   ', str_repeat('x', 256), null, 123, "lift\nsecond"] as $name) {
            $invalid = $input;
            $invalid['exercises'][0]['name'] = $name;
            $this->postJson($this->url, $invalid)->assertUnprocessable();
        }
        $invalid = $input;
        $invalid['exercises'][0]['exercise_id'] = 1;
        $this->postJson($this->url, $invalid)->assertUnprocessable();
        foreach ([['seconds' => 0], ['reps' => 4], ['seconds' => 86401], ['seconds' => 10, 'extra' => 1]] as $bad) {
            $invalid = $input;
            $invalid['exercises'][0]['sets'][0] = $bad;
            $this->postJson($this->url, $invalid)->assertUnprocessable();
        }
        $invalid = $input;
        $invalid['exercises'][1]['sets'][0]['kg'] = 1.234;
        $this->postJson($this->url, $invalid)->assertUnprocessable();
        $sets[0]['name'] = 'Plank';
        $this->patchJson("$this->url/$id", $this->input(['revision' => 1, 'sport' => 'gym', 'exercises' => array_reverse($sets)]))->assertOk()->assertJsonPath('data.exercises.0.mode', 'assisted');
        $this->login($this->b);
        $this->getJson("$this->other/$id")->assertOk()->assertJsonMissingPath('data.exercises.0.exercise_id');
        $this->getJson("$this->other/$id")->assertJsonPath('data.exercises.3.name', 'Plank');
        $this->postJson($this->other, $input)->assertCreated()->assertJsonPath('data.exercises.0.name', 'Other');
    }

    public function test_history_pages_are_stable_and_isolated_across_membership_periods(): void
    {
        $items = [];
        for ($i = 0; $i < 16; $i++) {
            $items[] = $this->postJson($this->url, $this->input(['meters' => 500 + $i]))->assertCreated()->json('data.id');
        }
        $this->getJson($this->url)->assertJsonCount(15, 'data')->assertJsonPath('data.0.id', $items[15]);
        $this->getJson($this->url.'?page=2')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $items[0]);
        $this->getJson($this->url.'?scope=someone')->assertUnprocessable();
        $s = new Membership;
        $third = $s->create($this->person('C')->id, ['name' => 'Other', 'emblem' => 'leaf', 'timezone' => 'UTC']);
        $this->login($third);
        $path = '/api/v1/journal/'.$this->period($third).'/activities';
        $this->getJson($path.'/'.$items[0])->assertNotFound();
        $this->getJson($this->url)->assertConflict();
        $s->leave($this->a, $this->period($this->a));
        $code = $s->invite($this->b->fresh(), $this->period($this->b))['code'];
        $again = $s->join($this->a->id, str_replace('-', '', $code));
        $this->login($again);
        $new = '/api/v1/journal/'.$this->period($again).'/activities';
        $this->getJson($this->url)->assertConflict();
        $this->getJson($new.'/'.$items[0])->assertJsonPath('data.former', true)->assertJsonPath('data.own', false)->assertJsonMissingPath('data.effort');
        $this->getJson($new.'/'.$items[0].'?scope=mine')->assertJsonPath('data.own', true);
        $this->postJson($new, $this->input(['meters' => 1000]))->assertCreated();
        $this->travel(2)->hours();
        $original = Activity::findOrFail($items[0])->membership_id;
        $this->patchJson($new.'/'.$items[0], $this->input(['meters' => 1000, 'revision' => 1]))->assertOk();
        $this->assertSame($original, Activity::findOrFail($items[0])->membership_id);
    }

    public function test_private_ranking_counts_only_current_memberships_and_survives_retries(): void
    {
        $path = dirname($this->url).'/contributions';
        $this->getJson($path.'?group_id=1')->assertUnprocessable();
        $this->getJson($path)->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.effort', 0)->assertJsonPath('data.1.rank', 1);
        $run = $this->input(['meters' => 1234, 'completed_at' => '2023-01-10T12:00:00Z']);
        $id = $this->postJson($this->url, $run)->assertCreated()->json('data.id');
        $this->postJson($this->url, $run)->assertCreated();
        $this->getJson($path)->assertJsonPath('data.0.effort', 0);
        $path .= '?window=lifetime';
        $this->getJson($path)->assertJsonCount(2, 'data')->assertJson(['data' => [
            ['name' => 'A', 'rank' => 1, 'self' => true, 'effort' => 26],
            ['name' => 'B', 'rank' => 2, 'self' => false, 'effort' => 0],
        ], 'progression' => ['lifetime_xp' => 250, 'level' => 2, 'level_xp' => 150, 'level_cost' => 200, 'remaining_xp' => 50], 'meta' => ['last_page' => 1, 'activity_xp' => 50]]);
        $this->patchJson("$this->url/$id", $this->input(['revision' => 1, 'meters' => 199]))->assertOk();
        $this->postJson($this->url, $this->input(['sport' => 'dancing', 'seconds' => 179, 'genre' => 'Salsa']))->assertCreated();
        $this->getJson($path)->assertJsonPath('data.0.effort', 24);
        $this->deleteJson("$this->url/$id", ['revision' => 2])->assertNoContent();
        $this->getJson($path)->assertJsonPath('data.0.effort', 5);
        $s = new Membership;
        $s->leave($this->a, $this->period($this->a));
        $this->login($this->a);
        $this->getJson($path)->assertForbidden();
        $this->login($this->b);
        $this->getJson(dirname($this->other).'/contributions')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'B');
        $code = $s->invite($this->b->fresh(), $this->period($this->b))['code'];
        $again = $s->join($this->a->id, str_replace('-', '', $code));
        $this->login($again);
        $this->getJson($path)->assertConflict();
        $this->getJson('/api/v1/journal/'.$this->period($again).'/contributions')->assertJsonPath('data.0.effort', 0);
        $third = $s->create($this->person('C')->id, ['name' => 'Other', 'emblem' => 'leaf', 'timezone' => 'UTC']);
        $this->login($third);
        $this->getJson($path)->assertConflict();
        $this->getJson('/api/v1/journal/'.$this->period($third).'/contributions')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'C');
    }

    public function test_ranking_ties_span_pages(): void
    {
        $service = new Membership;
        for ($i = 1; $i <= 19; $i++) {
            $code = $service->invite($this->a, $this->period($this->a))['code'];
            $service->join($this->person("C$i")->id, str_replace('-', '', $code));
        }
        $this->postJson($this->url, $this->input(['meters' => 5000]))->assertCreated();
        $path = dirname($this->url).'/contributions';
        $this->getJson($path)->assertJsonCount(20, 'data')->assertJsonPath('data.0.effort', 53)->assertJsonPath('data.1.rank', 2);
        $this->getJson($path.'?page=2')->assertJsonCount(1, 'data')->assertJsonPath('data.0.rank', 2);
    }

    public function test_two_identical_gym_times_preserve_xp_through_departure_and_old_group_corrections(): void
    {
        $gym = $this->input(['sport' => 'gym', 'completed_at' => now()->setTime(12, 0)->format('Y-m-d\TH:i:s\Z'), 'exercises' => [['name' => 'Leg Press', 'mode' => 'weighted', 'sets' => [['reps' => 10, 'kg' => 40]]]]]);
        $path = dirname($this->url).'/contributions';
        $this->getJson($path)->assertJsonPath('progression.lifetime_xp', 0);
        $this->postJson($this->url, $gym + ['xp' => 900])->assertUnprocessable();
        $this->postJson($this->url, $gym)->assertCreated();
        $this->login($this->b);
        $gym['exercises'][0]['sets'][0]['kg'] = 25;
        $id = $this->postJson($this->other, $gym)->assertCreated()->json('data.id');
        $stats = dirname($this->other).'/statistics?range=all&sport=gym';
        $this->getJson($stats)->assertOk()->assertJsonPath('count', 2)->assertJsonPath('seconds', 3000)->assertJsonPath('volume_kg', 650);
        $this->getJson($stats.'&scope=mine&timezone=UTC')->assertJsonPath('seconds', 1500)->assertJsonPath('volume_kg', 250);
        $events = $this->getJson(dirname($this->other).'/journey')->assertOk()->json('chapters.0.events');
        $this->assertContains('quest', array_column($events, 'type'));
        $s = new Membership;
        $s->leave($this->b, $this->period($this->b));
        $this->login($this->a);
        $this->travel(52)->weeks();
        $this->getJson($path)->assertJsonCount(1, 'data')->assertJsonPath('data.0.effort', 0)->assertJsonPath('progression.level', 3)->assertJsonPath('progression.lifetime_xp', 550);
        $this->travelBack();
        $new = $s->create($this->b->id, ['name' => 'Other', 'emblem' => 'leaf', 'timezone' => 'UTC']);
        $this->login($new);
        $base = '/api/v1/journal/'.$this->period($new);
        $this->getJson("$base/journey")->assertJsonCount(0, 'chapters');
        $this->getJson("$base/statistics?range=all")->assertJsonPath('count', 0);
        $this->getJson("$base/statistics?scope=mine&timezone=UTC&range=all&sport=gym")->assertJsonPath('volume_kg', 250)->assertJsonMissingPath('group_id');
        $this->patchJson("$base/activities/$id", $this->input(['meters' => 500, 'completed_at' => $gym['completed_at'], 'revision' => 1]))->assertOk();
        $this->getJson("$base/contributions")->assertJsonPath('progression.lifetime_xp', 0);
        $this->assertSame(550, (int) DB::table('group_xp_ledger')->where('group_id', $this->a->current_group_id)->sum('xp'));
        $this->deleteJson("$base/activities/$id", ['revision' => 2])->assertNoContent();
        $this->login($this->a);
        $this->getJson($path)->assertJsonPath('progression.lifetime_xp', 400)->assertJsonPath('progression.level', 3);
    }

    public function test_read_only_comparison_detects_equal_total_wrong_source_and_repairs_idempotently(): void
    {
        $id = $this->postJson($this->url, $this->input(['meters' => 1000]))->assertCreated()->json('data.id');
        $ledger = DB::table('group_xp_ledger')->where('source_type', 'activity')->where('group_id', $this->a->current_group_id);
        $ledger->update(['source_id' => $id + 1]);
        $this->artisan('progression:rebuild --check')->assertExitCode(1);
        $this->assertSame($id + 1, $ledger->value('source_id'));
        $this->artisan('progression:rebuild')->assertSuccessful();
        $this->assertSame($id, $ledger->value('source_id'));
        $ledger->update(['xp' => 5]);
        $this->getJson(dirname($this->url).'/contributions')->assertJsonPath('data.0.effort', 24)->assertJsonPath('progression.lifetime_xp', 355);
        $this->artisan('progression:rebuild --check')->assertExitCode(1);
        $this->artisan('progression:rebuild')->assertSuccessful();
        $this->assertSame(50, $ledger->value('xp'));
        $ledger->delete();
        $this->artisan('progression:rebuild --check')->assertExitCode(1);
        $this->artisan('progression:rebuild')->assertSuccessful();
        $this->artisan('progression:rebuild')->assertSuccessful();
        $this->artisan('progression:rebuild --check')->assertSuccessful();
        $this->assertSame(1, $ledger->count());
        $this->assertSame(50, $ledger->value('xp'));
    }

    public function test_removed_features_are_unavailable(): void
    {
        foreach (['photo' => 'data', 'shared' => true, 'linked_activity_ids' => [1]] as $key => $value) {
            $this->postJson($this->url, $this->input(['meters' => 1000, $key => $value]))->assertUnprocessable();
        }
        $id = $this->postJson($this->url, $this->input(['meters' => 2000]))->assertCreated()->assertJsonMissingPath('data.has_photo')->assertJsonMissingPath('data.photo_version')->json('data.id');
        $this->getJson("$this->url/$id/photo/full")->assertNotFound();
        $this->getJson("$this->url/$id/photo/thumb")->assertNotFound();
        $this->postJson("$this->url/$id/link")->assertNotFound();
    }

    public function test_departure_preserves_personal_access(): void
    {
        $this->login($this->b);
        $this->postJson($this->other, $this->input(['sport' => 'gym', 'exercises' => [['exercise_id' => 999999999, 'mode' => 'timed', 'sets' => [['seconds' => 1]]]]]))->assertUnprocessable();
        $id = $this->postJson($this->other, $this->input(['meters' => 1000]))->assertCreated()->json('data.id');
        $this->patchJson("$this->other/$id", $this->input(['meters' => 1100, 'revision' => 1]))->assertOk();
        $this->login($this->a);
        $this->patchJson("$this->url/$id", $this->input(['meters' => 1100, 'revision' => 2]))->assertForbidden();
        $this->login($this->b);
        $this->deleteJson('/api/v1/group/'.$this->period($this->b))->assertOk();
        $this->login($this->b);
        $this->getJson($this->other)->assertForbidden();
        $this->login($this->a);
        $this->getJson("$this->url/$id")->assertJsonPath('data.former', true)->assertJsonMissingPath('data.notes')->assertJsonMissingPath('data.timezone');
        $new = (new Membership)->create($this->b->id, ['name' => 'new', 'emblem' => 'leaf', 'timezone' => 'UTC']);
        $this->login($new);
        $base = '/api/v1/journal/'.$this->period($new).'/activities';
        $this->getJson($base)->assertJsonCount(0, 'data');
        $this->getJson($base.'?scope=mine')->assertJsonCount(1, 'data');
        $this->deleteJson("$base/$id", ['revision' => 2])->assertNoContent();
    }

    public function test_statistics_filtered_by_start_local_calendar_and_author(): void
    {
        $base = dirname($this->url);
        DB::table('groups')->where('id', $this->a->current_group_id)->update(['timezone' => 'Europe/Luxembourg']);
        foreach ([['2026-03-28T23:10:00Z', 600, 1000], ['2026-03-29T22:10:00Z', 1800, 4000], ['2026-03-29T22:20:00Z', 600, 1200]] as [$date,$seconds,$meters]) {
            $this->postJson($this->url, $this->input(['completed_at' => $date, 'meters' => $meters, 'seconds' => $seconds]))->assertCreated();
        }
        $filter = 'range=custom&from=2026-03-29&to=2026-03-29&sport=running';
        $this->getJson("$base/statistics?$filter")->assertOk()->assertJsonPath('count', 2)->assertJsonPath('seconds', 2400)->assertJsonPath('meters', 5000)->assertJsonPath('longest', 4000)->assertJsonPath('days', 1)->assertJsonPath('series.0.meters', 5000);
        $this->getJson("$base/statistics?$filter&scope=mine&timezone=UTC")->assertOk()->assertJsonPath('meters', 5200);
        $this->getJson("$base/statistics?range=all")->assertOk()->assertJsonPath('count', 3)->assertJsonPath('weeks', 2);
        foreach (['scope=mine', 'scope=other', 'scope=mine&timezone=nope', 'range=custom', 'sport=other', 'from=2025-01-01', 'user_id=12', 'range=custom&from=2026-03-29&to=2026-03-28', 'range=custom&from=2026-02-29&to=2026-03-01'] as $bad) {
            $this->getJson("$base/statistics?$bad")->assertUnprocessable();
        }
        $this->login($this->b);
        $this->getJson("$base/statistics")->assertConflict();
        $this->getJson(dirname($this->other).'/statistics?scope=mine&timezone=UTC&range=all')->assertOk()->assertJsonPath('count', 0)->assertJsonCount(0, 'series');
    }

    public function test_gym_history_and_volume_use_only_comparable_weighted_loads(): void
    {
        $base = dirname($this->url);
        foreach ([[$this->a, $this->url, 25], [$this->b, $this->other, 70], [$this->a, $this->url, 42.25]] as [$user,$url,$kg]) {
            $this->login($user);
            $this->postJson($url, $this->input(['sport' => 'gym', 'exercises' => [
                ['name' => 'Dumbbell Bench Press', 'mode' => 'weighted', 'sets' => [['reps' => 10, 'kg' => $kg]]],
                ['name' => 'Dumbbell Bench Press', 'mode' => 'assisted', 'sets' => [['reps' => 3, 'kg' => 80]]],
                ['name' => 'Dumbbell Bench Press', 'mode' => 'bodyweight', 'sets' => [['reps' => 4, 'kg' => 2]]],
                ['name' => 'Dumbbell Bench Press', 'mode' => 'timed', 'sets' => [['seconds' => 10]]],
            ]]))->assertCreated();
        }
        $path = "$base/statistics?range=all&sport=gym";
        $this->getJson($path)->assertOk()->assertJsonPath('count', 3)->assertJsonPath('sets', 12)->assertJsonPath('reps', 51)->assertJsonPath('volume_kg', 1372.5)->assertJsonMissingPath('details');
        $this->getJson($path.'&scope=mine&timezone=UTC')->assertOk()->assertJsonCount(2, 'details')->assertJsonPath('details.1.record', 42.25)->assertJsonPath('details.1.kg', 25)->assertJsonPath('volume_kg', 672.5);
    }

    public function test_journey_pagination_privacy_and_corrections(): void
    {
        $base = dirname($this->url);
        $ids = [];
        for ($i = 0; $i < 12; $i++) {
            $ids[] = $this->postJson($this->url, $this->input(['sport' => 'walking', 'meters' => 1100]))->assertCreated()->json('data.id');
        }
        $stats = "$base/statistics?range=all&sport=walking";
        $this->getJson($stats)->assertOk()->assertJsonMissingPath('details')->assertJsonMissingPath('distinct')->assertJsonPath('meters', 13200);
        $page = $this->getJson("$base/journey")->assertOk()->assertJsonPath('chapters.0.count', 12)->assertJsonPath('chapters.0.seconds', 18000)->json();
        $events = collect();
        while (true) {
            $events = $events->concat(collect($page['chapters'])->pluck('events')->flatten(1));
            if (! $page['next']) {
                break;
            }
            $page = $this->getJson("$base/journey?before=".$page['next'])->assertOk()->json();
        }
        $this->assertSame(array_reverse($ids), $events->where('type', 'activity')->pluck('id')->all());
        $this->assertSame($this->getJson("$base/contributions")->json('progression.lifetime_xp'), $events->sum('xp'));
        $this->assertContains('level', $events->pluck('type'));
        $this->assertContains('achievement', $events->pluck('type'));
        $this->patchJson("$this->url/$ids[0]", $this->input(['revision' => 1, 'sport' => 'dancing', 'genre' => 'Waltz']))->assertOk();
        $this->deleteJson("$this->url/$ids[1]", ['revision' => 1])->assertNoContent();
        $this->getJson($stats)->assertJsonPath('count', 10);
        $this->getJson("$base/statistics?range=all&sport=dancing")->assertJsonPath('details.0.seconds', 1500);
        (new Membership)->leave($this->a, $this->period($this->a));
        $this->login($this->b);
        $path = dirname($this->other);
        $feed = $this->getJson("$path/journey")->assertOk()->assertJsonPath('chapters.0.count', 11)->json('chapters.0.events');
        $entry = collect($feed)->firstWhere('type', 'activity')['entry'];
        $this->assertTrue($entry['former']);
        $this->assertNotSame('A', $entry['author']);
        $this->assertArrayNotHasKey('notes', $entry);
        $this->getJson("$path/statistics?range=all")->assertJsonPath('count', 11);
    }

    public function test_statistics_calendar_filters_and_monthly_boundaries(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(12, 0));
        $base = dirname($this->url);
        foreach (['2025-12-31', '2026-01-01', '2026-12-01', '2026-12-15'] as $date) {
            $this->postJson($this->url, $this->input(['completed_at' => $date.'T12:00:00Z', 'meters' => 2000]))->assertCreated();
        }
        foreach (['week' => 1, 'month' => 2, 'year' => 3, 'all' => 4] as $range => $count) {
            foreach (['group', 'mine&timezone=UTC'] as $scope) {
                $data = $this->getJson("$base/statistics?range=$range&scope=$scope&sport=running")->assertOk()->assertJsonPath('count', $count)->json();
                $this->assertSame($count * 2000, array_sum(array_column($data['series'], 'meters')));
                $this->assertSame($count * 1500, array_sum(array_column($data['series'], 'seconds')));
            }
        }
        $this->getJson("$base/journey")->assertJsonPath('chapters.0.month', '2026-12')->assertJsonPath('chapters.0.count', 4);
    }

    public function test_system_order_unusual_speed_and_membership_scoped_receipts(): void
    {
        $base = dirname($this->url);
        $other = dirname($this->other);
        $input = $this->input(['meters' => 100000, 'seconds' => 120, 'completed_at' => '2020-03-01T04:05:06Z']);
        $id = $this->postJson($this->url, $input)->assertCreated()->assertJsonPath('data.effort', 5)->json('data.id');
        $this->postJson($this->url, $input)->assertCreated();
        $result = $this->getJson("$base/contributions")->assertJsonPath('data.0.effort', 0)->json('updates');
        $this->getJson("$base/contributions?window=lifetime")->assertJsonPath('data.0.effort', 5);
        $this->assertContains('running', $result['new_keys']);
        $events = $this->getJson("$base/journey?timezone=Pacific%2FAuckland")->assertOk()->json('chapters.0.events');
        $first = end($events);
        $this->assertSame('activity', $first['type']);
        $this->assertSame($id, $first['id']);
        $this->assertStringEndsWith('Z', $first['created_at']);
        $this->assertSame(now('UTC')->toDateString(), substr($first['created_at'], 0, 10));
        $this->assertGreaterThan($first['event_id'], $events[0]['event_id']);
        $receipt = ['through' => $result['latest'], 'area' => 'journey'];
        $this->postJson("$other/seen", $receipt)->assertConflict();
        $this->postJson("$base/seen", ['through' => $result['latest'] + 1] + $receipt)->assertUnprocessable();
        $this->postJson("$base/seen", $receipt)->assertNoContent();
        $this->postJson("$base/seen", ['through' => 0] + $receipt)->assertNoContent();
        $this->getJson("$base/contributions")->assertJsonPath('updates.unseen', 0)->assertJsonPath('updates.new_keys', $result['new_keys']);
        $this->postJson("$base/seen", ['area' => 'collection'] + $receipt)->assertNoContent();
        $this->getJson("$base/contributions")->assertJsonPath('updates.new_keys', []);
        $this->login($this->b);
        $this->getJson("$other/contributions")->assertJsonPath('updates.unseen', $result['unseen']);
    }

    public function test_hiking_scores_statistics_unlocks_and_corrections(): void
    {
        $base = dirname($this->url);
        $stats = "$base/statistics?range=all&sport=hiking";
        $a = $this->input(['sport' => 'hiking', 'meters' => 4000, 'seconds' => 3600, 'ascent_m' => 300]);
        foreach ([-1, 0.1, '12', 100001] as $gain) {
            $this->postJson($this->url, ['ascent_m' => $gain] + $a)->assertUnprocessable();
        }
        $this->postJson($this->url, ['sport' => 'running'] + $a)->assertUnprocessable();
        $this->postJson($this->url, $a)->assertCreated()->assertJsonPath('data.effort', 93);
        $this->postJson($this->url, $a)->assertCreated();
        $this->getJson("$base/contributions?window=lifetime")->assertJsonPath('data.0.effort', 93);
        $this->login($this->b);
        $b = $this->input(['sport' => 'hiking', 'meters' => 6000, 'seconds' => 3600, 'completed_at' => $a['completed_at']]);
        $id = $this->postJson($this->other, $b)->assertCreated()->assertJsonMissingPath('data.metrics.ascent_m')->json('data.id');
        $this->getJson(dirname($this->other).'/statistics?range=all&sport=hiking&scope=mine&timezone=UTC')
            ->assertJsonPath('count', 1)->assertJsonPath('ascent_count', 0)->assertJsonPath('ascent_m', null);
        $this->patchJson("$this->other/$id", ['retry_key' => (string) Str::uuid(), 'revision' => 1, 'ascent_m' => 500] + $b)->assertOk();
        $this->login($this->a);
        $this->getJson($stats)->assertJsonPath('count', 2)->assertJsonPath('meters', 10000)->assertJsonPath('seconds', 7200)
            ->assertJsonPath('longest', 6000)->assertJsonPath('ascent_m', 800)->assertJsonPath('max_ascent_m', 500)->assertJsonPath('ascent_count', 2);
        $cards = fn () => array_column($this->getJson("$base/collection")->assertOk()->json('cards'), null, 'key');
        $before = $cards();
        $this->assertSame([1000, 5000, 10000], array_column($before['hiking']['unlocks'], 'tier'));
        $this->assertSame([100, 500], array_column($before['hiking_ascent']['unlocks'], 'tier'));
        $this->assertCount(1, $before['trail_mates']['unlocks']);
        $this->assertCount(1, $before['high_ground']['unlocks']);
        $this->assertSame(0, $before['all_rounders']['value']);
        $this->assertSame(0, $before['balanced_team']['value']);
        $this->assertFalse(Progression::rebuild($this->a->current_group_id, true));
        $this->login($this->b);
        $this->deleteJson("$this->other/$id", ['revision' => 2])->assertNoContent();
        $this->login($this->a);
        $after = $cards();
        $this->assertSame([], $after['trail_mates']['unlocks']);
        $this->assertSame([], $after['high_ground']['unlocks']);
        $this->assertSame([100], array_column($after['hiking_ascent']['unlocks'], 'tier'));
        $this->getJson($stats)->assertJsonPath('meters', 4000);
    }
}
