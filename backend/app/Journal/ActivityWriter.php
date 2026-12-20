<?php

namespace App\Journal;

use App\Models\Activity;
use App\Models\Group;
use App\Models\User;
use App\Services\GroupGoals;
use App\Services\Progression;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class ActivityWriter
{
    private function lock(User $user, int $period, ?int $originalGroup): object
    {
        // A member can correct their own history after joining a different group.
        $ids = array_filter([$user->current_group_id, $originalGroup]);
        $groups = Group::whereKey($ids)->orderBy('id')->lockForUpdate()->get();
        $group = $groups->find($user->current_group_id);
        abort_unless($group, 403);
        $membership = $group->members()->where('id', $period)->where('user_id', $user->id)->first();
        abort_unless($membership && ! $group->archived_at, 403);

        return $membership;
    }

    private function workout(Activity $activity, array $items): void
    {
        DB::table('workout_exercises')->where('activity_id', $activity->id)->delete();
        foreach ($items as $i => $item) {
            $row = DB::table('workout_exercises')->insertGetId(['activity_id' => $activity->id, 'name' => trim($item['name']), 'mode' => $item['mode'], 'position' => $i]);
            $sets = [];
            foreach ($item['sets'] as $j => $set) {
                $sets[] = ['workout_exercise_id' => $row, 'position' => $j, 'seconds' => $set['seconds'] ?? null, 'kg' => $set['kg'] ?? null, 'reps' => $set['reps'] ?? null];
            }
            DB::table('workout_sets')->insert($sets);
        }
    }

    // JSON object keys may arrive in any order. Exercise and set order is significant.
    private function orderedFields(array $data): array
    {
        if (! array_is_list($data)) {
            ksort($data);
        }
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = $this->orderedFields($value);
            }
        }

        return $data;
    }

    public function save(User $user, int $period, ?int $id, array $v): Activity
    {
        $original = $id ? Activity::where('user_id', $user->id)->whereKey($id)->value('group_id') : null;

        return DB::transaction(function () use ($user, $period, $id, $v, $original) {
            $current = $this->lock($user, $period, $original);
            $digest = hash('sha256', json_encode([$period, $id, $this->orderedFields($v)], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
            $key = ['user_id' => $user->id, 'retry_key' => $v['retry_key']];
            $receipt = DB::table('activity_requests')->where($key)->first();
            if ($receipt) {
                abort_unless($receipt->digest === $digest && $receipt->activity_id, 409);

                return Activity::findOrFail($receipt->activity_id);
            }
            $a = new Activity;
            if ($id !== null) {
                $a = Activity::visible($user)->lockForUpdate()->findOrFail($id);
                Gate::forUser($user)->authorize('update', $a);
                abort_unless($a->revision === $v['revision'], 409);
                $a->revision++;
            } else {
                $a->user_id = $user->id;
                $a->membership_id = $period;
                $a->group_id = $current->group_id;
            }
            $group = Group::findOrFail($a->group_id);
            GroupGoals::current($group);
            $end = Carbon::parse($v['completed_at'], 'UTC');
            $start = $end->copy()->subSeconds($v['seconds']);
            $a->started_at = $start;
            $a->seconds = $v['seconds'];
            $a->sport = $v['sport'];
            $a->metrics = Sports::metrics($v);
            $a->effort = Sports::score($v, $a->metrics);
            $a->score_version = Sports::VERSION;
            $a->save();
            $this->workout($a, $v['exercises'] ?? []);
            Progression::reconcile($a);
            GroupGoals::sync($group, false);
            DB::table('activity_requests')->insert($key + ['activity_id' => $a->id, 'digest' => $digest]);

            return $a;
        });
    }

    public function delete(User $user, int $period, int $id, int $revision): void
    {
        $original = Activity::where('user_id', $user->id)->whereKey($id)->value('group_id');

        DB::transaction(function () use ($user, $period, $id, $revision, $original) {
            $this->lock($user, $period, $original);
            $a = Activity::visible($user)->lockForUpdate()->findOrFail($id);
            Gate::forUser($user)->authorize('update', $a);
            abort_unless($a->revision === $revision, 409);
            $group = Group::findOrFail($a->group_id);
            GroupGoals::current($group);
            $a->delete();
            Progression::reconcile($a);
            GroupGoals::sync($group, false);
        });
    }
}
