<?php

use App\Journal\Catalogue;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $genres = array_combine(array_map('mb_strtolower', Catalogue::genres()), Catalogue::genres());
            foreach (DB::table('activities')->where('sport', 'dancing')->select('id', 'metrics')->lazyById() as $row) {
                $old = json_decode($row->metrics, true, flags: JSON_THROW_ON_ERROR)['genre'];
                $genre = $genres[mb_strtolower(trim($old))] ?? 'Other';
                DB::table('activities')->where('id', $row->id)->update(['metrics' => json_encode(compact('genre'), JSON_THROW_ON_ERROR)]);
            }
            DB::table('groups')->increment('journal_revision');
        });

        if (Schema::hasColumn('activities', 'notes')) {
            Schema::table('activities', fn (Blueprint $table) => $table->dropColumn(['notes', 'timezone']));
        }
    }
};
