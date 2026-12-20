<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Every performed exercise already has its own name, mode and ordered sets.
        if (Schema::hasColumn('workout_exercises', 'exercise_id')) {
            Schema::table('workout_exercises', fn (Blueprint $table) => $table->dropConstrainedForeignId('exercise_id'));
        }
        Schema::dropIfExists('exercise_aliases');
        Schema::dropIfExists('exercises');
    }

    public function down(): void
    {
        throw new RuntimeException('Restore a pre-migration backup to recover the removed exercise catalogue and IDs.');
    }
};
