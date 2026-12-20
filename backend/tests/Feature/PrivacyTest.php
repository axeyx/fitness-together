<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Membership;
use App\Services\Progression;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class PrivacyTest extends TestCase
{
    use DatabaseTransactions;

    private const GROUP = ['name' => 'Team', 'timezone' => 'UTC', 'emblem' => 'leaf'];

    private function person(string $name): User
    {
        return $this->consentingUser(['apple_subject' => 'secret:'.$name, 'display_name' => $name]);
    }

    private function period(User $user): int
    {
        return DB::table('group_memberships')->where('active_user_id', $user->id)->value('id');
    }

    private function invite(User $owner): string
    {
        return str_replace('-', '', (new Membership)->invite($owner, $this->period($owner))['code']);
    }

    private function logGym(User $user): int
    {
        Sanctum::actingAs($user->fresh());

        return $this->postJson('/api/v1/journal/'.$this->period($user).'/activities', [
            'sport' => 'gym', 'completed_at' => now()->format('Y-m-d\TH:i:s\Z'), 'seconds' => 900,
            'exercises' => [['name' => 'Dumbbell Bench Press', 'mode' => 'weighted', 'sets' => [['reps' => 10, 'kg' => 12.5]]]], 'retry_key' => (string) Str::uuid(),
        ])->assertCreated()->json('data.id');
    }

    public function test_previous_notice_requires_age_check_and_new_choices(): void
    {
        $user = $this->person('Sam');
        $user->consent_version = '2026-12-19';
        $user->save();
        Sanctum::actingAs($user);
        $this->getJson('/api/v1/me')->assertJsonPath('data.consent.terms', false)->assertJsonPath('data.consent.fitness', false);
        $this->postJson('/api/v1/group', self::GROUP)->assertForbidden();
        $grant = ['fitness' => true, 'revision' => 1, 'version' => User::NOTICE];
        $this->postJson('/api/v1/me/consent', $grant)->assertUnprocessable();
        $this->postJson('/api/v1/me/consent', ['age_eligible' => true, 'age_terms' => true] + $grant)->assertOk();
        $this->assertTrue($user->refresh()->canJournal());
    }

    public function test_explicit_account_choices_survive_new_sessions_and_gate_membership(): void
    {
        $user = User::create(['apple_subject' => 'new', 'display_name' => 'Sam']);
        $url = '/api/v1/me/consent';
        $grant = ['age_eligible' => true, 'age_terms' => true, 'fitness' => true, 'version' => User::NOTICE, 'revision' => 0];
        $this->postJson($url, $grant)->assertUnauthorized();
        $this->withToken($user->createToken('first')->plainTextToken);
        $this->postJson('/api/v1/group', self::GROUP)->assertForbidden();
        foreach ([
            ['PATCH', 'me'], ['GET', 'me/blocks'], ['DELETE', 'me/blocks/1'],
            ['POST', 'group/1/blocks'], ['POST', 'group/1/reports'], ['GET', 'group/catalogue'],
            ['POST', 'group/join'], ['GET', 'journal/1/journey'], ['POST', 'journal/1/activities'],
        ] as [$method, $path]) {
            $this->json($method, '/api/v1/'.$path)->assertForbidden();
        }
        $this->getJson('/api/v1/me/export')->assertOk();
        foreach (['age_eligible' => false, 'age_terms' => false, 'fitness' => false, 'version' => 'unknown', 'user_id' => 7] as $key => $value) {
            $this->postJson($url, [$key => $value] + $grant)->assertUnprocessable();
        }
        $this->postJson($url, array_diff_key($grant, ['age_eligible' => true]))->assertUnprocessable();
        $this->postJson($url, ['age_eligible' => 'true'] + $grant)->assertUnprocessable();
        $this->postJson($url, $grant)->assertOk()->assertJsonPath('data.consent.revision', 1);
        auth()->forgetGuards();
        $this->withToken($user->createToken('second')->plainTextToken);
        $this->getJson('/api/v1/me')->assertJsonPath('data.consent.terms', true)->assertJsonPath('data.consent.fitness', true);
        $this->postJson('/api/v1/group', self::GROUP)->assertCreated();
        $this->deleteJson($url, ['confirm' => 'WITHDRAW', 'revision' => 1])->assertOk();
        $this->assertNotNull(DB::table('groups')->whereNotNull('archived_at')->first());
    }

    public function test_withdrawal_preserves_account_transfers_group_and_erases_fitness_across_memberships(): void
    {
        $m = new Membership;
        $a = $m->create($this->person('Ava')->id, self::GROUP);
        $old = $a->current_group_id;
        $this->logGym($a);
        $a = $m->leave($a, $this->period($a));
        $a = $m->create($a->id, self::GROUP);
        $group = $a->current_group_id;
        $period = $this->period($a);
        $b = $m->join($this->person('Ben')->id, $this->invite($a));
        $survivor = $this->logGym($b);
        $activity = $this->logGym($a);
        $token = $a->createToken('ios')->plainTextToken;
        auth()->forgetGuards();
        $this->withToken($token);
        $url = '/api/v1/me/consent';
        $withdraw = ['confirm' => 'WITHDRAW', 'revision' => 1];
        $this->deleteJson($url, ['revision' => 1])->assertUnprocessable();
        $this->assertDatabaseHas('activities', ['id' => $activity]);
        $this->deleteJson($url, $withdraw)->assertOk()->assertJsonPath('data.group', null)
            ->assertJsonPath('data.consent.terms', true)->assertJsonPath('data.consent.fitness', false);
        auth()->forgetGuards();
        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.id', $a->id);
        $this->getJson('/api/v1/me/export')->assertJsonCount(0, 'activities');
        $this->assertDatabaseMissing('activities', ['user_id' => $a->id]);
        $this->assertDatabaseMissing('activity_requests', ['user_id' => $a->id]);
        $this->assertDatabaseMissing('workout_exercises', ['activity_id' => $activity]);
        $this->assertDatabaseHas('activities', ['id' => $survivor]);
        $this->assertDatabaseHas('groups', ['id' => $group, 'owner_id' => $b->id]);
        $this->assertFalse(Progression::rebuild($old, true));
        $this->assertFalse(Progression::rebuild($group, true));
        $this->postJson('/api/v1/group', self::GROUP)->assertForbidden();
        $this->getJson("/api/v1/journal/$period/activities")->assertForbidden();
        $grant = ['fitness' => true, 'version' => User::NOTICE, 'revision' => 2];
        $this->postJson($url, ['revision' => 0] + $grant)->assertConflict();
        $this->postJson($url, $grant)->assertOk()->assertJsonPath('data.group', null);
        $this->deleteJson($url, $withdraw)->assertConflict();
        $this->assertTrue($a->fresh()->canJournal());
    }

    public function test_export_and_erasure_across_groups_and_expired_sessions(): void
    {
        $this->getJson('/api/v1/me/export')->assertUnauthorized();
        $m = new Membership;
        $a = $m->create($this->person('Ava')->id, self::GROUP);
        $first = $a->current_group_id;
        $b = $m->join($this->person('Ben')->id, $this->invite($a));
        $activity = $this->logGym($a);
        $exercise = DB::table('workout_exercises')->where('activity_id', $activity)->value('id');
        $survivor = $this->logGym($b);
        $this->postJson('/api/v1/group/'.$this->period($b).'/reports', ['activity' => $activity, 'reason' => 'spam'])->assertNoContent();
        $a = $m->leave($a, $this->period($a));
        $a = $m->create($a->id, self::GROUP);
        $second = $a->current_group_id;
        $this->logGym($a);
        $a = $m->leave($a, $this->period($a));
        $token = $a->createToken('test')->plainTextToken;
        $a->createToken('other');
        auth()->forgetGuards();
        $this->withToken($token);
        $this->getJson('/api/v1/me/export?user=2')->assertUnprocessable();
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonCount(2, 'activities')
            ->assertJsonPath('activities.0.exercises.0.sets.0.kg', '12.50')->assertJsonMissingPath('activities.0.notes')->assertJsonMissingPath('activities.0.timezone')
            ->assertDontSee(json_encode('Ben'), false)->assertDontSee('secret:')->assertDontSee('retry_key')->assertDontSee('membership_id');
        $this->deleteJson('/api/v1/me')->assertUnprocessable();
        $this->deleteJson('/api/v1/me', ['confirm' => 'DELETE', 'id' => $b->id])->assertUnprocessable();
        $this->deleteJson('/api/v1/me', ['confirm' => 'DELETE'])->assertNoContent();
        auth()->forgetGuards();
        $this->getJson('/api/v1/me')->assertUnauthorized();
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $a->id]);
        $this->assertDatabaseMissing('users', ['id' => $a->id]);
        foreach (['activities', 'activity_requests', 'group_memberships'] as $table) {
            $this->assertDatabaseMissing($table, ['user_id' => $a->id]);
        }
        $this->assertDatabaseMissing('content_reports', ['target_id' => $a->id]);
        $this->assertDatabaseMissing('workout_sets', ['workout_exercise_id' => $exercise]);
        $this->assertDatabaseMissing('group_invitations', ['creator_id' => $a->id]);
        $this->assertDatabaseMissing('journal_events', ['kind' => 'activity', 'source' => $activity]);
        $this->assertDatabaseHas('activities', ['id' => $survivor]);
        foreach ([$first, $second] as $group) {
            $this->assertFalse(Progression::rebuild($group, true));
        }
        $this->assertSame(0, Progression::summary($second)['lifetime_xp']);
    }

    public function test_delete_owner_then_last_member(): void
    {
        $m = new Membership;
        $a = $m->create($this->person('One')->id, self::GROUP);
        $b = $m->join($this->person('Two')->id, $this->invite($a));
        $this->invite($a);
        $group = $a->current_group_id;
        Sanctum::actingAs($a);
        $this->deleteJson('/api/v1/me', ['confirm' => 'DELETE'])->assertNoContent();
        $this->assertDatabaseHas('groups', ['id' => $group, 'owner_id' => $b->id]);
        Sanctum::actingAs($b->fresh());
        $this->deleteJson('/api/v1/me', ['confirm' => 'DELETE'])->assertNoContent();
        $this->assertNotNull(DB::table('groups')->find($group)->archived_at);
    }

    public function test_export_security_limits_and_native_origin(): void
    {
        foreach (['capacitor://localhost', 'https://outside.invalid'] as $origin) {
            $response = $this->withHeaders(['Origin' => $origin, 'Access-Control-Request-Method' => 'DELETE'])->options('/api/v1/me');
            // Single-origin CORS always emits the same literal, even for an untrusted request.
            $response->assertHeader('Access-Control-Allow-Origin', 'capacitor://localhost')
                ->assertHeaderMissing('Access-Control-Allow-Credentials');
        }
        Sanctum::actingAs($this->person('Example'));
        $this->deleteJson('/api/v1/me?confirm=DELETE')->assertUnprocessable();
        $this->deleteJson('/api/v1/me', ['confirm' => str_repeat('a', 5000)])->assertStatus(413);
        for ($i = 0; $i < 5; $i++) {
            $this->getJson('/api/v1/me/export')->assertOk()->assertHeader('Cache-Control', 'no-store, private');
        }
        $this->getJson('/api/v1/me/export')->assertTooManyRequests();
    }

    public function test_reported_exercise_can_be_redacted_without_erasing_performance(): void
    {
        $m = new Membership;
        $a = $m->create($this->person('Lily')->id, self::GROUP);
        $b = $m->join($this->person('Leo')->id, $this->invite($a));
        $activity = $this->logGym($a);
        Sanctum::actingAs($b);
        $this->postJson('/api/v1/group/'.$this->period($b).'/reports', ['activity' => $activity, 'reason' => 'offensive'])->assertNoContent();
        $report = DB::table('content_reports')->where('actor_id', $b->id)->value('id');
        $this->artisan('reports:resolve', ['id' => (string) $report, 'action' => 'redact'])->assertSuccessful();
        $this->assertDatabaseHas('activities', ['id' => $activity, 'seconds' => 900]);
        $this->assertDatabaseHas('workout_exercises', ['activity_id' => $activity, 'name' => 'Other']);
        $this->assertDatabaseMissing('content_reports', ['id' => $report]);
        $this->assertFalse(Progression::rebuild($a->current_group_id, true));
    }

    public function test_group_reports_are_scoped_and_only_pending_cases_are_listed(): void
    {
        $m = new Membership;
        $owner = $m->create($this->person('First')->id, self::GROUP);
        $guest = $m->join($this->person('Second')->id, $this->invite($owner));
        $route = '/api/v1/group/'.$this->period($guest).'/reports';
        $body = ['group' => true, 'reason' => 'name'];
        Sanctum::actingAs($owner);
        $this->postJson($route, $body)->assertConflict();
        $this->postJson('/api/v1/group/'.$this->period($owner).'/reports', $body)->assertNotFound();
        Sanctum::actingAs($guest);
        $this->postJson($route, $body + ['member' => 1])->assertUnprocessable();
        $this->postJson($route, $body)->assertNoContent();
        $this->assertDatabaseHas('content_reports', ['group_id' => $owner->current_group_id, 'actor_id' => $guest->id, 'target_id' => $owner->id, 'reason' => 'group_name']);
        $id = DB::table('content_reports')->where('actor_id', $guest->id)->value('id');
        $time = DB::table('content_reports')->where('id', $id)->value('created_at');
        $this->artisan('reports:list --json')->expectsOutput(json_encode([
            ['id' => $id, 'time' => $time.' UTC', 'type' => 'group', 'reason' => 'group_name'],
        ]))->assertSuccessful();
        $this->artisan('reports:list')->expectsOutputToContain("#$id ")->assertSuccessful();
        $this->artisan('reports:resolve', ['id' => (string) $id, 'action' => 'dismiss'])->assertSuccessful();
        $this->artisan('reports:list --json')->expectsOutput('[]')->assertSuccessful();
        $this->artisan('reports:list')->doesntExpectOutputToContain("#$id ")->assertSuccessful();
    }

    public function test_private_reports_filter_block_third_party_invites_and_unblock(): void
    {
        $m = new Membership;
        $owner = $m->create($this->person('Owner')->id, self::GROUP);
        $a = $m->join($this->person('Member')->id, $this->invite($owner));
        $b = $m->join($this->person('Peer')->id, $this->invite($owner));
        $other = $m->create($this->person('Other')->id, self::GROUP);
        $foreign = $this->logGym($other);
        Sanctum::actingAs($a);
        $path = '/api/v1/group/'.$this->period($a);
        $this->patchJson('/api/v1/me', ['display_name' => 'Go DIE'])->assertUnprocessable();
        $this->postJson("$path/reports", ['activity' => $foreign, 'reason' => 'spam'])->assertNotFound();
        $this->postJson("$path/reports", ['member' => $this->period($other), 'reason' => 'spam'])->assertNotFound();
        $this->postJson("$path/reports", ['member' => $this->period($a), 'reason' => 'spam'])->assertNotFound();
        $target = ['member' => $this->period($b)];
        $this->postJson("$path/reports", $target + ['reason' => 'abuse'])->assertNoContent();
        $this->getJson("$path/reports")->assertStatus(405);
        $this->postJson("$path/blocks", $target)->assertUnprocessable();
        $this->postJson("$path/blocks", $target + ['confirm' => 'LEAVE'])->assertNoContent();
        $this->assertNull($a->fresh()->current_group_id);
        Sanctum::actingAs($a->fresh());
        $id = $this->getJson('/api/v1/me/blocks')->assertJsonMissingPath('data.0.target_id')->json('data.0.id');
        $invite = ['code' => $this->invite($owner)];
        $this->postJson('/api/v1/group/join', $invite)->assertUnprocessable()->assertJsonValidationErrors('blocked_member');
        $this->postJson('/api/v1/group/join', ['code' => str_repeat('A', 20)])->assertUnprocessable()->assertJsonMissingPath('errors.blocked_member');
        Sanctum::actingAs($b);
        $this->deleteJson("/api/v1/me/blocks/$id")->assertNotFound();
        Sanctum::actingAs($a->fresh());
        $this->deleteJson("/api/v1/me/blocks/$id")->assertNoContent();
        $this->postJson('/api/v1/group/join', $invite)->assertOk();
        $report = DB::table('content_reports')->where('actor_id', $a->id)->value('id');
        $this->artisan('reports:list')->expectsOutputToContain("#$report")->assertSuccessful();
        $this->artisan('reports:show', ['id' => (string) $report])->expectsOutputToContain('Peer')->assertSuccessful();
        $this->artisan('reports:resolve', ['id' => (string) $report, 'action' => 'restrict'])->assertSuccessful();
        $this->assertNull($b->fresh()->current_group_id);
        Sanctum::actingAs($b->fresh());
        $this->postJson('/api/v1/group', self::GROUP)->assertUnprocessable();
        $this->getJson('/api/v1/me/export')->assertOk();
    }
}
