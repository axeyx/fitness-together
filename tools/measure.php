<?php

// Only invoked after fixture.php has verified the disposable MariaDB account.
use App\Journal\Sports;
use App\Services\Progression;
use Illuminate\Support\Facades\DB;

if (($target ?? null) !== 'test' || ($action ?? null) !== 'measure') {
    exit(1);
}
$members = DB::table('group_memberships')->orderBy('id')->limit(3)->get();
$group = $members->first()->group_id;
if ($members->count() !== 3 || $members->pluck('group_id')->unique()->count() !== 1) {
    refuse();
}
$bytes = function () {
    DB::select('ANALYZE TABLE activities, activity_requests, group_xp_ledger, journal_events, achievement_unlocks, weekly_quest_snapshots');

    return (int) DB::selectOne('SELECT SUM(data_length+index_length) AS bytes FROM information_schema.tables WHERE table_schema=DATABASE()')->bytes;
};
if ($argv[2] === 'seed' && ! DB::table('activities')->exists()) {
    $before = $bytes();
    $start = now('UTC')->startOfDay()->subDays(1095);
    DB::table('groups')->where('id', $group)->update(['created_at' => $start]);
    DB::table('group_memberships')->where('group_id', $group)->update(['joined_at' => $start]);
    $run = ['sport' => 'running', 'seconds' => 1800, 'meters' => 5000];
    $metrics = Sports::metrics($run);
    $rows = [];
    for ($i = 0; $i < 1095; $i++) {
        $member = $members[$i % 3];
        $at = $start->copy()->addDays($i);
        $rows[] = ['user_id' => $member->user_id, 'membership_id' => $member->id, 'group_id' => $group,
            'sport' => 'running', 'seconds' => 1800, 'started_at' => $at, 'created_at' => $at, 'updated_at' => $at,
            'timezone' => 'UTC', 'score_version' => Sports::VERSION, 'effort' => Sports::score($run, $metrics),
            'metrics' => json_encode($metrics)];
    }
    foreach (array_chunk($rows, 200) as $batch) {
        DB::table('activities')->insert($batch);
    }
    echo "Initial allocated bytes $before\n";
} elseif ($argv[2] !== 'check' || DB::table('activities')->count() !== 1098) {
    refuse();
}
$count = 0;
$sql = 0;
DB::listen(function ($event) use (&$count, &$sql) {
    $count++;
    $sql += $event->time;
});
$time = hrtime(true);
$check = $argv[2] === 'check';
if (Progression::rebuild($group, $check) && $check) {
    refuse();
}
printf("Rebuild %s %.1f ms, %d queries, %.1f ms DB, %d bytes peak PHP, %d allocated DB bytes\n", $argv[2], (hrtime(true) - $time) / 1e6, $count, $sql, memory_get_peak_usage(true), $bytes());
