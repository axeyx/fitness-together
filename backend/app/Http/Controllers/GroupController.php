<?php

namespace App\Http\Controllers;

use App\Http\Requests\GroupRequest;
use App\Http\Resources\Account;
use App\Http\Resources\Member;
use App\Models\Group;
use App\Services\Membership;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class GroupController
{
    public function __construct(private Membership $memberships) {}

    public function catalogue()
    {
        return ['emblems' => Group::EMBLEMS];
    }

    public function create(GroupRequest $request)
    {
        return (new Account($this->memberships->create($request->user()->id, $request->validated())))->response()->setStatusCode(201);
    }

    public function join(GroupRequest $request)
    {
        return new Account($this->memberships->join($request->user()->id, $request->validated('code')));
    }

    public function update(GroupRequest $request, int $period)
    {
        return new Account($this->memberships->update($request->user(), $period, $request->validated()));
    }

    public function members(GroupRequest $request, int $period)
    {
        $user = $request->user();
        abort_unless($user->current_group_id, 403);

        // A departure cannot commit between authorization and reading the roster.
        return DB::transaction(function () use ($user, $period) {
            $group = Group::sharedLock()->findOrFail($user->current_group_id);
            Gate::authorize('view', $group);
            abort_unless($group->members()->where('id', $period)->where('user_id', $user->id)->exists(), 409);
            $members = $group->members()->join('users', 'users.id', '=', 'group_memberships.user_id')
                ->select('group_memberships.id as period', 'user_id', 'display_name', 'owner_since', 'left_at')->orderBy('joined_at')->orderBy('user_id')->paginate(20);

            return Member::collection($members);
        });
    }

    public function invite(GroupRequest $request, int $period)
    {
        return response()->json($this->memberships->invite($request->user(), $period), 201)->header('Cache-Control', 'private, no-store');
    }

    public function revoke(GroupRequest $request, int $period, int $invitation)
    {
        $this->memberships->revoke($request->user(), $period, $invitation);

        return response()->noContent();
    }

    public function leave(GroupRequest $request, int $period)
    {
        return new Account($this->memberships->leave($request->user(), $period));
    }
}
