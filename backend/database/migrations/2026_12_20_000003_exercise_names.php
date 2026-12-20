<?php

use App\Journal\Catalogue;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $exercises = array_combine(array_map('mb_strtolower', Catalogue::exercises()), Catalogue::exercises());
            foreach (DB::table('workout_exercises')->select('id', 'name')->lazyById() as $row) {
                $name = $exercises[mb_strtolower(trim($row->name))] ?? 'Other';
                if ($name !== $row->name) {
                    DB::table('workout_exercises')->where('id', $row->id)->update(['name' => $name]);
                }
            }
            DB::table('groups')->increment('journal_revision');
        });
    }
};
