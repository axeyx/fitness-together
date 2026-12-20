<?php

use App\Models\Group;
use App\Services\GroupGoals;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            foreach (Group::lockForUpdate()->lazyById() as $group) {
                DB::table('activities')->where('group_id', $group->id)
                    ->update(['metrics' => DB::raw("JSON_REMOVE(metrics, '$.city', '$.city_key', '$.location')")]);

                // Reconcile cached cards, retired unlocks, XP and timeline events together.
                GroupGoals::sync($group, false);
            }
        });
    }
};
