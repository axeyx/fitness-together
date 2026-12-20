<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('groups', fn (Blueprint $t) => $t->json('goal_summary')->nullable());
        Schema::create('weekly_quest_snapshots', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_id')->constrained()->cascadeOnDelete();
            $t->date('week');
            $t->unsignedSmallInteger('version');
            $t->unsignedTinyInteger('target');
            $t->string('sport', 16)->nullable();
            $t->unsignedInteger('activities');
            $t->boolean('sport_met');
            $t->date('completed_on')->nullable();
            $t->unique(['group_id', 'week']);
        });
        Schema::create('achievement_unlocks', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_id')->constrained()->cascadeOnDelete();
            $t->string('achievement_key', 32);
            $t->unsignedBigInteger('tier');
            $t->unsignedSmallInteger('version');
            $t->date('unlocked_on');
            $t->unique(['group_id', 'achievement_key', 'tier']);
        });
    }

    public function down(): void
    {
        DB::table('group_xp_ledger')->whereIn('source_type', ['quest', 'achievement'])->delete();
        Schema::dropIfExists('achievement_unlocks');
        Schema::dropIfExists('weekly_quest_snapshots');
        Schema::table('groups', fn (Blueprint $t) => $t->dropColumn('goal_summary'));
    }
};
