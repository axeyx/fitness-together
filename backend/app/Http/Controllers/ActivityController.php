<?php

namespace App\Http\Controllers;

use App\Http\Requests\ActivityRequest;
use App\Http\Resources\ActivityResource;
use App\Journal\ActivityWriter;
use App\Models\Activity;
use Illuminate\Http\Request;

class ActivityController
{
    public function __construct(private ActivityWriter $writer) {}

    public function index(Request $request)
    {
        $v = $request->validate(['page' => 'sometimes|integer|between:1,100000', 'scope' => 'sometimes|in:mine,group']);
        abort_if(array_diff_key($request->all(), $v) !== [], 422);
        $user = $request->user();
        $query = Activity::attributed();
        if (($v['scope'] ?? 'group') === 'mine') {
            $query->where('activities.user_id', $user->id);
        } else {
            $query->where('activities.group_id', $user->current_group_id);
        }

        return ActivityResource::collection($query->orderByDesc('activities.id')->paginate(15));
    }

    public function show(Request $request, int $period, int $activity)
    {
        $v = $request->validate(['scope' => 'sometimes|in:mine,group']);
        abort_if(array_diff_key($request->all(), $v) !== [], 422);
        $a = Activity::visible($request->user())->attributed()->findOrFail($activity);
        abort_if($request->input('scope') === 'mine' && $a->user_id !== $request->user()->id, 404);

        return new ActivityResource($a);
    }

    public function save(ActivityRequest $request, int $period, ?int $activity = null)
    {
        $a = $this->writer->save($request->user(), $period, $activity, $request->validated());

        return (new ActivityResource(Activity::attributed()->findOrFail($a->id)))->response()->setStatusCode($activity ? 200 : 201);
    }

    public function destroy(Request $request, int $period, int $activity)
    {
        $v = $request->validate(['revision' => 'required|integer:strict|min:1']);
        abort_if(array_diff_key($request->all(), $v) !== [], 422);
        $this->writer->delete($request->user(), $period, $activity, $v['revision']);

        return response()->noContent();
    }
}
