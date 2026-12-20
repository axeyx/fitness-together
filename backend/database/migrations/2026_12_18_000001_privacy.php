<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->boolean('restricted')->default(false));
        Schema::create('member_blocks', function (Blueprint $t) {
            $t->id();
            $t->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('target_id')->constrained('users')->cascadeOnDelete();
            $t->timestamp('created_at');
            $t->unique(['actor_id', 'target_id']);
        });
        Schema::create('content_reports', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_id')->constrained()->cascadeOnDelete();
            $t->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('target_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('activity_id')->nullable()->constrained()->cascadeOnDelete();
            $t->string('reason', 24);
            $t->timestamp('created_at')->index();
        });
        Schema::create('pending_revocations', function (Blueprint $t) {
            $t->id();
            $t->text('credential');
            $t->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pending_revocations');
        Schema::dropIfExists('content_reports');
        Schema::dropIfExists('member_blocks');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('restricted'));
    }
};
