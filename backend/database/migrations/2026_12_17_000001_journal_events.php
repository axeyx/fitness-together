<?php

use App\Journal\Sports;
use App\Models\Activity;
use App\Models\Group;
use App\Services\JournalEvents;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('groups', fn (Blueprint $t) => $t->unsignedBigInteger('journal_revision')->default(0));
        Schema::table('group_memberships', function (Blueprint $t) {
            $t->unsignedBigInteger('journey_seen')->default(0);
            $t->unsignedBigInteger('collection_seen')->default(0);
        });
        Schema::table('weekly_quest_snapshots', function (Blueprint $t) {
            $t->string('goal', 16)->nullable();
            $t->unsignedInteger('amount')->default(0);
            $t->unsignedInteger('progress')->default(0);
        });
        Schema::create('journal_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_id')->constrained()->cascadeOnDelete();
            $t->string('kind', 16);
            $t->unsignedBigInteger('source');
            $t->unsignedInteger('xp');
            $t->dateTime('created_at', 6);
            $t->unique(['group_id', 'kind', 'source']);
            $t->index(['group_id', 'id']);
            $t->index(['group_id', 'created_at']);
        });
        DB::transaction(function () {
            Activity::chunkById(100, function ($rows) {
                foreach ($rows as $a) {
                    $v = ['sport' => $a->sport, 'seconds' => $a->seconds, 'exercises' => $a->sport === 'gym' ? $a->workout() : []];
                    DB::table('activities')->where('id', $a->id)->update(['score_version' => Sports::VERSION, 'effort' => Sports::score($v, $a->metrics)]);
                }
            });
            foreach (Group::lazyById() as $group) {
                JournalEvents::sync($group, true);
                $last = DB::table('journal_events')->where('group_id', $group->id)->max('id') ?? 0;
                $group->members()->update(['journey_seen' => $last, 'collection_seen' => $last]);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('journal_events');
        Schema::table('groups', fn (Blueprint $t) => $t->dropColumn('journal_revision'));
        Schema::table('group_memberships', fn (Blueprint $t) => $t->dropColumn(['journey_seen', 'collection_seen']));
        Schema::table('weekly_quest_snapshots', fn (Blueprint $t) => $t->dropColumn(['goal', 'amount', 'progress']));
    }
};
