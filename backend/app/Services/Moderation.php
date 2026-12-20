<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Group;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Validator;

final class Moderation
{
    // Apply to shared text only, never to Apple credentials or invitation codes.
    public static function check(Validator $validator): void
    {
        if ($validator->errors()->isNotEmpty()) {
            return;
        }
        $fields = $validator->getData();
        $text = array_intersect_key($fields, array_flip(['name', 'display_name']));
        foreach ($text as $key => $value) {
            $normalized = Str::lower(Str::ascii((string) $value));
            if (preg_match('/\b(kill\W*yourself|i\W*will\W*kill\W*you|go\W*die|fuck\W*you|asshole|cunt|nigger|faggot)\b/i', $normalized)) {
                $validator->errors()->add($key, 'Please remove offensive or threatening language.');
            }
        }
    }

    // Only the reported text goes to the operator. Never return credentials or reporter identity.
    public static function review(object $report): array
    {
        if ($report->activity_id) {
            $activity = Activity::where('group_id', $report->group_id)->where('user_id', $report->target_id)->findOrFail($report->activity_id);

            return ['fields' => array_intersect_key($activity->metrics, ['genre' => 1]),
                'exercises' => DB::table('workout_exercises')->where('activity_id', $activity->id)->pluck('name')];
        }

        return str_starts_with($report->reason, 'group_') ? ['group' => Group::findOrFail($report->group_id)->name] :
            ['name' => User::findOrFail($report->target_id)->display_name];
    }

    public function resolve(int $id, string $action): void
    {
        abort_unless(in_array($action, ['redact', 'restrict', 'dismiss'], true), 422);
        DB::transaction(function () use ($id, $action) {
            $report = DB::table('content_reports')->where('id', $id)->lockForUpdate()->first();
            abort_unless($report, 404);
            if ($action !== 'dismiss') {
                $group = Group::lockForUpdate()->findOrFail($report->group_id);
                $user = User::lockForUpdate()->findOrFail($report->target_id);
                if ($report->activity_id) {
                    $activity = Activity::where('user_id', $user->id)->where('group_id', $group->id)->findOrFail($report->activity_id);
                    if ($activity->sport === 'dancing') {
                        $activity->metrics = ['genre' => 'Other'];
                    }
                    $activity->revision++;
                    $activity->save();
                    DB::table('workout_exercises')->where('activity_id', $activity->id)->update(['name' => 'Other']);
                    GroupGoals::sync($group, false);
                } elseif (str_starts_with($report->reason, 'group_')) {
                    $group->update(['name' => 'Training group']);
                } else {
                    $user->display_name = 'Member';
                    $user->save();
                }
                $group->increment('journal_revision');
                if ($action === 'restrict') {
                    $user->restricted = true;
                    $user->save();
                    if ($user->current_group_id) {
                        $period = Group::lockForUpdate()->findOrFail($user->current_group_id)->members()->where('user_id', $user->id)->value('id');
                        app(Membership::class)->leave($user, $period);
                    }
                    $user->tokens()->delete();
                }
            }
            DB::table('content_reports')->where('id', $id)->delete();
        }, 3);
        logger()->info('safety.review', ['action' => $action]);
    }
}
