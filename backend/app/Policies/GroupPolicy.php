<?php

namespace App\Policies;

use App\Models\Group;
use App\Models\User;

class GroupPolicy
{
    public function view(User $user, Group $group): bool
    {
        return ! $group->archived_at && $user->current_group_id === $group->id && $group->members()->where('user_id', $user->id)->exists();
    }

    public function manage(User $user, Group $group): bool
    {
        return $user->id === $group->owner_id && $this->view($user, $group);
    }
}
