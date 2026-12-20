<?php

namespace App\Services;

use App\Models\Group;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class Membership
{
    private function availableUser(int $id): User
    {
        $user = User::lockForUpdate()->findOrFail($id);
        abort_unless($user->canJournal(), 403);
        abort_if($user->current_group_id !== null, 409);
        abort_unless(filled($user->display_name) && ! $user->restricted, 422);

        return $user;
    }

    private function enter(User $user, Group $group): User
    {
        $now = now()->format('Y-m-d H:i:s.u');
        $last = DB::table('journal_events')->where('group_id', $group->id)->max('id') ?? 0;
        $group->increment('journal_revision');
        DB::table('group_memberships')->insert(['journey_seen' => $last, 'collection_seen' => $last, 'user_id' => $user->id, 'group_id' => $group->id, 'joined_at' => $now, 'owner_since' => $group->owner_id === $user->id ? $now : null]);
        $user->current_group_id = $group->id;
        $user->save();

        return $user;
    }

    public function create(int $id, array $data): User
    {
        return DB::transaction(function () use ($id, $data) {
            $user = $this->availableUser($id);
            $group = new Group($data);
            $group->owner_id = $user->id;
            $group->save();

            return $this->enter($user, $group);
        }, 3);
    }

    public function join(int $id, string $code): User
    {
        $digest = hash('sha256', $code);
        // This lookup is only a lock-order hint. Recheck every condition under the group lock.
        $groupId = DB::table('group_invitations')->where('digest', $digest)->value('group_id');
        abort_unless($groupId, 422);

        return DB::transaction(function () use ($groupId, $id, $digest) {
            $group = Group::lockForUpdate()->find($groupId);
            abort_if(! $group || $group->archived_at, 422);
            $user = $this->availableUser($id);
            // Only explain conflicts to the holder of a live, unused code.
            $invite = $group->invitations()->where('digest', $digest)->where('creator_id', $group->owner_id);
            abort_unless((clone $invite)->lockForUpdate()->first(), 422);
            $peers = $group->members()->select('user_id');
            if (DB::table('member_blocks')->where('actor_id', $id)->whereIn('target_id', $peers)->lockForUpdate()->first()) {
                throw ValidationException::withMessages(['blocked_member' => ['You blocked someone in this group. Review blocked members in Privacy before joining.']]);
            }
            // Never disclose another member’s private block.
            abort_if(DB::table('member_blocks')->where('target_id', $id)->whereIn('actor_id', $peers)->lockForUpdate()->first(), 422);
            $used = $invite->update(['used_at' => now()]);
            abort_unless($used === 1, 422);

            return $this->enter($user, $group);
        }, 3);
    }

    // All transitions in an existing group lock group, then acting user, then dependent rows.
    private function change(User $actor, int $period, callable $action, bool $ownerOnly = true): mixed
    {
        abort_unless($actor->current_group_id, 403);

        return DB::transaction(function () use ($actor, $period, $action, $ownerOnly) {
            $group = Group::lockForUpdate()->findOrFail($actor->current_group_id);
            $user = User::lockForUpdate()->findOrFail($actor->id);
            Gate::forUser($user)->authorize($ownerOnly ? 'manage' : 'view', $group);
            abort_unless($group->members()->where('id', $period)->where('user_id', $user->id)->exists(), 409);

            return $action($group, $user);
        }, 3);
    }

    public function update(User $actor, int $period, array $data): User
    {
        return $this->change($actor, $period, function (Group $group, User $user) use ($data) {
            $group->update(['name' => $data['name'], 'emblem' => $data['emblem']]);

            return $user;
        });
    }

    public function invite(User $actor, int $period): array
    {
        return $this->change($actor, $period, function (Group $group, User $user) {
            $group->invitations()->update(['revoked_at' => now()]);
            $code = strtoupper(bin2hex(random_bytes(10)));
            $expires = now()->addHours(48)->startOfSecond();
            $id = DB::table('group_invitations')->insertGetId(['group_id' => $group->id, 'creator_id' => $user->id, 'digest' => hash('sha256', $code), 'created_at' => now(), 'expires_at' => $expires]);

            return ['id' => $id, 'code' => implode('-', str_split($code, 5)), 'expires_at' => $expires->toISOString()];
        });
    }

    public function revoke(User $actor, int $period, int $invitation): void
    {
        $this->change($actor, $period, function (Group $group) use ($invitation) {
            abort_unless($group->invitations()->where('id', $invitation)->update(['revoked_at' => now()]), 404);
        });
    }

    // Called with the group locked. Use every nickname before starting a numbered round.
    private function departureAlias(Group $group): string
    {
        $names = ['Tired Runner', 'Sleepy Sprinter', 'Dizzy Dancer', 'Wandering Waffle', 'Resting Squat', 'Slow Sloth'];
        $used = DB::table('group_memberships')->where('group_id', $group->id)
            ->whereNotNull('departure_alias')->pluck('departure_alias')->flip();

        for ($round = 1; ; $round++) {
            $available = [];
            foreach ($names as $name) {
                $alias = $round === 1 ? $name : $name.' '.$round;
                if (! $used->has($alias)) {
                    $available[] = $alias;
                }
            }
            if ($available) {
                return $available[random_int(0, count($available) - 1)];
            }
        }
    }

    public function leave(User $actor, int $period): User
    {
        return $this->change($actor, $period, function (Group $group, User $user) use ($period) {
            $now = now()->format('Y-m-d H:i:s.u');
            $group->increment('journal_revision');
            $group->members()->where('id', $period)->update([
                'left_at' => $now,
                'departure_alias' => $this->departureAlias($group),
            ]);
            $user->current_group_id = null;
            $user->save();
            if ($group->owner_id === $user->id) {
                $group->invitations()->update(['revoked_at' => now()]);
                $next = $group->members()->orderBy('joined_at')->orderBy('user_id')->lockForUpdate()->first();
                $group->owner_id = $next?->user_id;
                if ($next) {
                    $group->members()->where('id', $next->id)->update(['owner_since' => $now]);
                } else {
                    $group->archived_at = $now;
                }
                $group->save();
            }

            return $user;
        }, false);
    }
}
