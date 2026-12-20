<?php

namespace Tests\Feature;

use App\Http\Resources\Member;
use App\Models\Group;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class GroupTest extends TestCase
{
    use DatabaseTransactions;

    private const BASE = '/api/v1/group';

    private const DETAILS = ['name' => 'Weekend crew', 'timezone' => 'Europe/Luxembourg', 'emblem' => 'trees'];

    private function member(string $name): User
    {
        return $this->consentingUser(['apple_subject' => 'test:'.$name, 'display_name' => $name]);
    }

    private function asUser(User $user): self
    {
        Sanctum::actingAs($user->fresh());

        return $this;
    }

    private function createGroup(User $user): string
    {
        $id = $this->asUser($user)->postJson(self::BASE, self::DETAILS)->assertCreated()->assertJsonPath('data.group.count', 1)->assertJsonPath('data.group.owner', true)->json('data.group.membership_id');

        $this->asUser($user);

        return self::BASE.'/'.$id;
    }

    private function issue(User $user, string $url): array
    {
        return $this->asUser($user)->postJson($url.'/invitations')->assertCreated()->json();
    }

    private function joinGroup(User $user, string $code): string
    {
        $id = $this->asUser($user)->postJson(self::BASE.'/join', ['code' => strtolower($code)])->assertOk()->assertJsonPath('data.group.owner', false)->json('data.group.membership_id');

        $this->asUser($user);

        return self::BASE.'/'.$id;
    }

    public function test_private_group_and_owner_permissions(): void
    {
        $this->getJson(self::BASE.'/catalogue')->assertUnauthorized();
        $a = $this->member('Alex');
        $b = $this->member('Emma');
        $c = $this->member('Noah');
        $this->asUser($a)->getJson(self::BASE.'/catalogue')->assertJsonPath('emblems.trees', 'Forest');
        foreach ([['owner_id' => 2], ['emblem' => 'https://invalid'], ['name' => ' '], ['timezone' => 'Mars/Somewhere'], ['avatar' => 'data:image/png'], ['role' => 'owner']] as $bad) {
            $this->postJson(self::BASE, $bad + self::DETAILS)->assertUnprocessable();
        }
        $url = $this->createGroup($a);
        $this->postJson(self::BASE, self::DETAILS)->assertConflict();
        $this->patchJson($url, ['name' => 'Sunday', 'emblem' => 'sunrise'])->assertOk()->assertJsonPath('data.group.name', 'Sunday');
        $this->patchJson($url, ['timezone' => 'UTC'] + self::DETAILS)->assertUnprocessable();
        $invite = $this->issue($a, $url);
        $this->assertSame(hash('sha256', str_replace('-', '', $invite['code'])), DB::table('group_invitations')->find($invite['id'])->digest);
        $this->getJson('/api/v1/me')->assertJsonMissingPath('data.group.invitation.code');
        $bUrl = $this->joinGroup($b, $invite['code']);
        $this->getJson($bUrl.'/members')->assertJsonCount(2, 'data')->assertJsonPath('data.0.role', 'owner')->assertJsonPath('data.1.self', true)->assertJsonMissingPath('data.0.user_id');
        $this->patchJson($bUrl, ['name' => 'Other', 'emblem' => 'waves'])->assertForbidden();
        $this->postJson($bUrl.'/invitations')->assertForbidden();
        $this->deleteJson($bUrl.'/invitations/'.$invite['id'])->assertForbidden();
        $this->deleteJson($url)->assertConflict();
        $this->asUser($c)->getJson($url.'/members')->assertForbidden();
        $this->postJson(self::BASE.'/join', ['code' => $invite['code']])->assertUnprocessable();
        $cUrl = $this->createGroup($c);
        $this->getJson($url.'/members')->assertConflict();
        $new = $this->issue($a, $url);
        $this->asUser($c)->deleteJson($cUrl.'/invitations/'.$new['id'])->assertNotFound();
        $this->postJson(self::BASE.'/join', ['code' => $new['code']])->assertConflict();
        $this->assertNull(DB::table('group_invitations')->find($new['id'])->used_at);
    }

    public function test_revocation_expiry_replacement_archive_and_rate_limit(): void
    {
        $a = $this->member('One');
        $b = $this->member('Two');
        $url = $this->createGroup($a);
        $old = $this->issue($a, $url);
        $new = $this->issue($a, $url);
        $this->deleteJson($url.'/invitations/'.$old['id'])->assertNotFound();
        $this->deleteJson($url.'/invitations/'.$new['id'])->assertNoContent();
        $expired = $this->issue($a, $url);
        $this->travel(48)->hours();
        $this->asUser($a)->getJson('/api/v1/me')->assertJsonPath('data.group.invitation', null);
        $last = $this->issue($a, $url);
        $this->deleteJson($url)->assertOk()->assertJsonPath('data.group', null);
        $this->asUser($b);
        foreach ([$old, $new, $expired, $last] as $invite) {
            $this->postJson(self::BASE.'/join', ['code' => $invite['code']])->assertUnprocessable();
        }
        for ($i = 0; $i < 6; $i++) {
            $this->postJson(self::BASE.'/join', ['code' => 'bad'])->assertUnprocessable();
        }
        $this->postJson(self::BASE.'/join', ['code' => 'bad'])->assertTooManyRequests();
    }

    public function test_codes_cannot_be_redeemed_after_replacement_or_expiry_in_an_active_group(): void
    {
        $owner = $this->member('Owner');
        $guest = $this->member('Guest');
        $url = $this->createGroup($owner);
        $first = $this->issue($owner, $url);
        $second = $this->issue($owner, $url);
        $this->asUser($guest)->postJson(self::BASE.'/join', ['code' => $first['code']])->assertUnprocessable();
        $this->travel(48)->hours();
        $this->postJson(self::BASE.'/join', ['code' => $second['code']])->assertUnprocessable();
        $this->assertNull($guest->fresh()->current_group_id);
        $this->joinGroup($guest, $this->issue($owner, $url)['code']);
    }

    public function test_successor_tie_history_rejoining_and_archive(): void
    {
        $a = $this->member('A');
        $b = $this->member('B');
        $c = $this->member('C');
        $this->freezeTime();
        $url = $this->createGroup($a);
        $group = Group::findOrFail($a->fresh()->current_group_id);
        $cUrl = $this->joinGroup($c, $this->issue($a, $url)['code']);
        $bUrl = $this->joinGroup($b, $this->issue($a, $url)['code']);
        $pending = $this->issue($a, $url);
        $this->deleteJson($url)->assertOk()->assertJsonPath('data.group', null);
        $this->asUser($a)->getJson($url.'/members')->assertForbidden();
        $this->postJson(self::BASE.'/join', ['code' => $pending['code']])->assertUnprocessable();
        $this->assertSame($b->id, $group->fresh()->owner_id);
        $past = DB::table('group_memberships')->where('user_id', $a->id)->first();
        $this->assertNotEmpty($past->departure_alias);
        $this->assertSame(['name' => $past->departure_alias, 'emblem' => 'skull', 'label' => 'Former member'], (new Member($past))->resolve());
        $again = $this->joinGroup($a, $this->issue($b, $bUrl)['code']);
        $this->assertNotSame($again, $url);
        $this->deleteJson($url)->assertConflict();
        $this->deleteJson($again)->assertOk();
        $this->assertSame($past->departure_alias, DB::table('group_memberships')->find($past->id)->departure_alias);
        $this->asUser($b)->deleteJson($bUrl)->assertOk();
        $this->assertSame($c->id, $group->fresh()->owner_id);
        $this->asUser($c)->deleteJson($cUrl)->assertOk();
        $this->assertNull($group->fresh()->owner_id);
        $this->assertNotNull($group->fresh()->archived_at);
        $this->assertSame(0, $group->members()->count());
    }

    public function test_departure_aliases_survive_rejoining_and_exhaustion_of_the_name_list(): void
    {
        $owner = $this->member('Owner');
        $guest = $this->member('Guest');
        $url = $this->createGroup($owner);
        $aliases = [];
        for ($i = 0; $i < 7; $i++) {
            $period = $this->joinGroup($guest, $this->issue($owner, $url)['code']);
            $this->deleteJson($period)->assertOk();
            $history = DB::table('group_memberships')->where('user_id', $guest->id)
                ->orderBy('id')->pluck('departure_alias')->all();
            $this->assertSame($aliases, array_slice($history, 0, $i));
            $aliases = $history;
        }
        $this->assertCount(7, array_unique($aliases));
        $this->assertContains(substr($aliases[6], 0, -2), array_slice($aliases, 0, 6));
        $this->assertStringEndsWith(' 2', $aliases[6]);

        $other = $this->member('Other');
        $otherUrl = $this->createGroup($other);
        $this->deleteJson($otherUrl)->assertOk();
        DB::table('group_memberships')->where('user_id', $other->id)->update(['departure_alias' => $aliases[0]]);
        $this->expectException(UniqueConstraintViolationException::class);
        DB::table('group_memberships')->where('user_id', $guest->id)->where('departure_alias', $aliases[6])
            ->update(['departure_alias' => $aliases[0]]);
    }

    public function test_mariadb_prevents_a_second_open_period(): void
    {
        $a = $this->member('A');
        $b = $this->member('B');
        $this->createGroup($a);
        $this->createGroup($b);
        $this->expectException(UniqueConstraintViolationException::class);
        DB::table('group_memberships')->insert(['user_id' => $a->id, 'group_id' => $b->fresh()->current_group_id, 'joined_at' => now()]);
    }
}
