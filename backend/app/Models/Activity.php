<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Activity extends Model
{
    protected function casts(): array
    {
        return ['started_at' => 'immutable_datetime', 'metrics' => 'array'];
    }

    public function scopeVisible($query, User $user)
    {
        return $query->where(fn ($q) => $q->where('activities.group_id', $user->current_group_id)->orWhere('activities.user_id', $user->id));
    }

    public function scopeAttributed($query)
    {
        return $query->join('group_memberships as m', 'm.id', '=', 'activities.membership_id')->join('users as u', 'u.id', '=', 'activities.user_id')
            ->select('activities.*', 'm.left_at', 'm.departure_alias', 'u.display_name');
    }

    public function workout(): array
    {
        $rows = DB::table('workout_exercises')->where('activity_id', $this->id)->orderBy('position')->get();
        $sets = DB::table('workout_sets')->whereIn('workout_exercise_id', $rows->pluck('id'))->orderBy('position')->get()->groupBy('workout_exercise_id');

        return $rows->map(fn ($row) => ['name' => $row->name, 'mode' => $row->mode, 'sets' => $sets[$row->id]->map(fn ($s) => array_filter(['reps' => $s->reps, 'kg' => $s->kg, 'seconds' => $s->seconds], fn ($v) => $v !== null))->values()])->all();
    }
}
