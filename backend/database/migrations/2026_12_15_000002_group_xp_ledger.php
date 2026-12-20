<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('group_xp_ledger', function (Blueprint $table) {
            $table->foreignId('group_id')->constrained();
            $table->string('source_type', 24);
            $table->unsignedBigInteger('source_id');
            $table->unsignedInteger('xp');
            $table->primary(['group_id', 'source_type', 'source_id']);
        });

        // Include closed membership periods and archived groups.
        DB::table('group_xp_ledger')->insertUsing(
            ['group_id', 'source_type', 'source_id', 'xp'],
            DB::table('activities')->selectRaw('group_id, ?, id, ?', ['activity', config('progression.activity_xp')])
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('group_xp_ledger');
    }
};
