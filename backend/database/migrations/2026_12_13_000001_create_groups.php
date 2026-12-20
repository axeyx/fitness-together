<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('groups', function (Blueprint $t) {
            $t->id();
            $t->foreignId('owner_id')->nullable()->constrained('users');
            $t->string('name', 60);
            $t->string('timezone', 64);
            $t->string('emblem', 24);
            $t->dateTime('archived_at', 6)->nullable();
            $t->timestamps();
        });
        Schema::table('users', function (Blueprint $t) {
            $t->foreignId('current_group_id')->nullable()->constrained('groups');
        });
        Schema::create('group_memberships', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_id')->constrained();
            $t->foreignId('user_id')->constrained();
            $t->dateTime('joined_at', 6);
            $t->dateTime('owner_since', 6)->nullable();
            $t->dateTime('left_at', 6)->nullable();
            $t->string('departure_alias', 48)->nullable();
            // Closed periods map to NULL, allowing any number of historical memberships.
            $t->unsignedBigInteger('active_user_id')->virtualAs('IF(left_at IS NULL, user_id, NULL)')->unique();
            $t->index(['group_id', 'left_at', 'joined_at', 'user_id']);
            $t->index(['user_id', 'joined_at']);
        });
        Schema::create('group_invitations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_id')->constrained();
            $t->foreignId('creator_id')->constrained('users');
            $t->char('digest', 64)->unique();
            $t->dateTime('created_at');
            $t->dateTime('expires_at');
            $t->dateTime('revoked_at')->nullable();
            $t->dateTime('used_at')->nullable();
            $t->index(['group_id', 'used_at', 'revoked_at', 'expires_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('group_invitations');
        Schema::dropIfExists('group_memberships');
        Schema::table('users', fn (Blueprint $t) => $t->dropConstrainedForeignId('current_group_id'));
        Schema::dropIfExists('groups');
    }
};
