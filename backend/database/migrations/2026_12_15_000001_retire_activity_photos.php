<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('activities')->whereNotNull('photo')->exists()) {
            throw new RuntimeException('Archive existing attachments and clear their references before migrating.');
        }
        Schema::table('activities', fn (Blueprint $table) => $table->dropColumn('photo'));
    }

    public function down(): void
    {
        Schema::table('activities', fn (Blueprint $table) => $table->string('photo', 32)->nullable()->unique());
    }
};
