<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $t) {
            $t->id();
            $t->string('apple_subject')->collation('utf8mb4_bin')->unique();
            $t->text('apple_refresh_token')->nullable();
            $t->string('display_name', 60)->nullable();
            $t->timestamps();
        });
        Schema::create('apple_challenges', function (Blueprint $t) {
            $t->char('digest', 64)->primary();
            $t->timestamp('expires_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('apple_challenges');
        Schema::dropIfExists('users');
    }
};
