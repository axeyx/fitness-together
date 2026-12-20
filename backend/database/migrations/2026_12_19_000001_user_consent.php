<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dateTime('terms_accepted_at', 6)->nullable();
            $table->dateTime('fitness_consented_at', 6)->nullable();
            $table->dateTime('fitness_withdrawn_at', 6)->nullable();
            $table->string('consent_version', 16)->nullable();
            $table->unsignedInteger('consent_revision')->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn([
            'terms_accepted_at', 'fitness_consented_at', 'fitness_withdrawn_at', 'consent_version', 'consent_revision',
        ]));
    }
};
