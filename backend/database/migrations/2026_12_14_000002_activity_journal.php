<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exercises', function (Blueprint $t) {
            $t->id();
            $t->string('source', 100)->nullable()->unique();
            $t->foreignId('user_id')->nullable()->constrained();
            $t->string('name');
            $t->string('normalized')->index();
            $t->string('equipment')->nullable();
            $t->json('muscles')->nullable();
            $t->string('mode', 16);
            $t->unique(['user_id', 'normalized', 'mode']);
        });
        Schema::create('exercise_aliases', function (Blueprint $t) {
            $t->id();
            $t->foreignId('exercise_id')->constrained()->cascadeOnDelete();
            $t->string('alias')->index();
            $t->unique(['exercise_id', 'alias']);
        });
        Schema::create('activities', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->foreignId('group_id')->constrained();
            $t->foreignId('membership_id')->constrained('group_memberships');
            $t->string('sport', 16);
            $t->dateTime('started_at');
            $t->string('timezone', 64);
            $t->unsignedInteger('seconds');
            $t->json('metrics');
            $t->string('notes', 500)->nullable();
            $t->unsignedInteger('effort');
            $t->unsignedSmallInteger('score_version');
            $t->string('photo', 32)->nullable()->unique();
            $t->unsignedInteger('revision')->default(1);
            $t->timestamps();
            foreach (['user_id', 'group_id'] as $key) {
                $t->index([$key, 'started_at', 'id']);
            }
        });
        Schema::create('activity_requests', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->uuid('retry_key');
            $t->char('digest', 64);
            $t->foreignId('activity_id')->nullable()->constrained()->nullOnDelete();
            $t->unique(['user_id', 'retry_key']);
        });
        Schema::create('workout_exercises', function (Blueprint $t) {
            $t->id();
            $t->foreignId('activity_id')->constrained()->cascadeOnDelete();
            $t->foreignId('exercise_id')->constrained();
            $t->string('name');
            $t->string('mode', 16);
            $t->unsignedSmallInteger('position');
            $t->unique(['activity_id', 'position']);
        });
        Schema::create('workout_sets', function (Blueprint $t) {
            $t->id();
            $t->foreignId('workout_exercise_id')->constrained()->cascadeOnDelete();
            $t->unsignedSmallInteger('position');
            $t->unsignedInteger('reps')->nullable();
            $t->decimal('kg', 7, 2)->nullable();
            $t->unsignedInteger('seconds')->nullable();
            $t->unique(['workout_exercise_id', 'position']);
        });
    }

    public function down(): void
    {
        foreach (['workout_sets', 'workout_exercises', 'activity_requests', 'activities', 'exercise_aliases', 'exercises'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
