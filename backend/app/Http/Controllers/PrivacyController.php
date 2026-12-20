<?php

namespace App\Http\Controllers;

use App\Http\Resources\Account;
use App\Models\Activity;
use App\Models\Group;
use App\Models\User;
use App\Services\AccountDeletion;
use App\Services\Membership;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

final class PrivacyController
{
    private function fields(Request $request, array $rules): array
    {
        abort_if(! $request->isMethod('get') && $request->query->count() > 0, 422);
        abort_if(strlen($request->getContent()) > 4096, 413);
        abort_if(array_diff_key($request->all(), $rules), 422);

        return $request->validate($rules);
    }

    public function consent(Request $request): Account
    {
        $data = $this->fields($request, [
            'version' => 'required|string|in:'.User::NOTICE,
            'revision' => 'required|integer:strict|min:0',
            'age_eligible' => 'sometimes|boolean:strict|accepted',
            'age_terms' => 'sometimes|boolean:strict|accepted',
            'fitness' => 'required|boolean:strict|accepted',
        ]);
        $user = DB::transaction(function () use ($request, $data) {
            $user = User::lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->acceptedTerms() || (($data['age_terms'] ?? false) && ($data['age_eligible'] ?? false)), 422);
            abort_if($user->canJournal() || $user->consent_revision !== $data['revision'], 409);
            $user->recordConsent();

            return $user;
        });
        logger()->info('privacy.consent_recorded');

        return new Account($user);
    }

    public function withdraw(Request $request, AccountDeletion $deletion): Account
    {
        $data = $this->fields($request, ['confirm' => 'required|in:WITHDRAW', 'revision' => 'required|integer:strict|min:1']);
        $deletion->withdraw($request->user()->id, $data['revision']);

        return new Account($request->user()->fresh());
    }

    public function export(Request $request)
    {
        $this->fields($request, []);
        $user = $request->user();
        $result = DB::transaction(function () use ($user) {
            $rows = Activity::where('user_id', $user->id)->orderBy('id')->lazyById(100)->map(fn (Activity $a) => [
                'id' => $a->id, 'sport' => $a->sport, 'started_at' => $a->started_at->toISOString(),
                'completed_at' => $a->started_at->addSeconds($a->seconds)->toISOString(),
                'created_at' => $a->created_at->toISOString(), 'updated_at' => $a->updated_at->toISOString(),
                'seconds' => $a->seconds,
                'metrics' => $a->metrics, 'effort' => $a->effort,
                'score_version' => $a->score_version, 'exercises' => $a->sport === 'gym' ? $a->workout() : [],
            ])->values()->all();

            return ['version' => 1, 'exported_at' => now()->toISOString(), 'display_name' => $user->display_name, 'activities' => $rows];
        });
        logger()->info('privacy.export');

        return response()->json($result)->header('Content-Disposition', 'attachment; filename="journal.json"');
    }

    public function destroy(Request $request, AccountDeletion $deletion)
    {
        $this->fields($request, ['confirm' => 'required|in:DELETE']);
        $deletion->erase($request->user()->id);

        return response()->noContent();
    }

    public function report(Request $request, int $period)
    {
        if ($request->input('group') === true) {
            $v = $this->fields($request, ['group' => 'required|boolean', 'reason' => 'required|in:name,abuse,spam,other']);
            $v['reason'] = 'group_'.$v['reason'];
        } else {
            $v = $this->fields($request, ['reason' => 'required|in:abuse,spam,offensive,group_name,other',
                'member' => 'required_without:activity|prohibits:activity|integer:strict|min:1',
                'activity' => 'required_without:member|integer:strict|min:1']);
        }
        $this->act($request, $period, $v, false);

        return response()->noContent();
    }

    public function block(Request $request, int $period)
    {
        $v = $this->fields($request, ['member' => 'required|integer:strict|min:1', 'confirm' => 'required|in:LEAVE']);
        $this->act($request, $period, $v, true);

        return response()->noContent();
    }

    private function act(Request $request, int $period, array $v, bool $block): void
    {
        $actor = $request->user();
        abort_unless($actor->current_group_id, 403);
        DB::transaction(function () use ($actor, $period, $v, $block) {
            $group = Group::lockForUpdate()->findOrFail($actor->current_group_id);
            abort_unless($group->members()->where('id', $period)->where('user_id', $actor->id)->exists(), 409);
            $target = match (true) {
                isset($v['group']) => $group->owner_id,
                isset($v['activity']) => Activity::where('group_id', $group->id)->whereKey($v['activity'])->value('user_id'),
                default => $group->members()->where('id', $v['member'])->value('user_id')
            };
            abort_if(! $target || $target === $actor->id, 404);
            abort_if(($v['reason'] ?? null) === 'group_name' && ($target !== $group->owner_id || isset($v['activity'])), 422);
            $row = ['target_id' => $target, 'actor_id' => $actor->id, 'created_at' => now()];
            if ($block) {
                app(Membership::class)->leave($actor, $period);
                DB::table('member_blocks')->insert($row);
            } else {
                DB::table('content_reports')->insert($row + ['group_id' => $group->id, 'reason' => $v['reason'], 'activity_id' => $v['activity'] ?? null]);
            }
        }, 3);
        logger()->info($block ? 'safety.blocked' : 'safety.reported');

    }

    public function blocks(Request $request)
    {
        $this->fields($request, ['page' => 'sometimes|integer|min:1|max:10000']);

        return DB::table('member_blocks')->where('actor_id', $request->user()->id)->orderByDesc('id')
            ->select('id', 'created_at')->paginate(20)->through(fn ($r) => ['id' => $r->id, 'created_at' => Carbon::parse($r->created_at)->toISOString()]);
    }

    public function unblock(Request $request, int $block)
    {
        $this->fields($request, []);
        abort_unless(DB::table('member_blocks')->where('actor_id', $request->user()->id)->where('id', $block)->delete(), 404);

        return response()->noContent();
    }
}
