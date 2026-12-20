<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Original aliases were all unnumbered. Keep the earliest departure unchanged.
        DB::statement(<<<'SQL'
            UPDATE group_memberships AS m
            JOIN (
                SELECT id, ROW_NUMBER() OVER (
                    PARTITION BY group_id, departure_alias ORDER BY left_at, id
                ) AS occurrence
                FROM group_memberships
                WHERE departure_alias IS NOT NULL
            ) AS ranked ON ranked.id = m.id
            SET m.departure_alias = CONCAT(m.departure_alias, ' ', ranked.occurrence)
            WHERE ranked.occurrence > 1
        SQL);

        Schema::table('group_memberships', function (Blueprint $table) {
            $table->unique(['group_id', 'departure_alias']);
        });
    }

    public function down(): void
    {
        Schema::table('group_memberships', function (Blueprint $table) {
            $table->dropUnique(['group_id', 'departure_alias']);
        });
    }
};
