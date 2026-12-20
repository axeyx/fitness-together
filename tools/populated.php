<?php

// Called only after the disposable database guard and a populated reset.
use App\Journal\ActivityWriter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

if (! isset($people,$scenario) || $scenario !== 'populated') {
    exit(1);
}
$start = now()->startOfDay()->subDays(10);
DB::table('groups')->update(['created_at' => $start]);
DB::table('group_memberships')->update(['joined_at' => $start]);
DB::table('group_memberships')->whereNotNull('owner_since')->update(['owner_since' => $start]);
$gym = [
    ['name' => 'Leg Press', 'mode' => 'weighted', 'sets' => [['reps' => 10, 'kg' => '50.25'], ['reps' => 8, 'kg' => '55.00']]],
    ['name' => 'Pushups', 'mode' => 'bodyweight', 'sets' => [['reps' => 12, 'kg' => 0]]],
    ['name' => 'Pullups', 'mode' => 'assisted', 'sets' => [['reps' => 5, 'kg' => 20]]],
    ['name' => 'Plank', 'mode' => 'timed', 'sets' => [['seconds' => 60]]],
];
$writer = new ActivityWriter;
foreach (['alex', 'emma', 'lucas'] as $name) {
    $person = $people[$name]->fresh();
    $membership = DB::table('group_memberships')->where('active_user_id', $person->id)->value('id');
    foreach ([
        ['sport' => 'gym', 'exercises' => $gym],
        ['sport' => 'running', 'meters' => 5010],
        ['sport' => 'dancing', 'genre' => 'Salsa'],
        ['sport' => 'walking', 'meters' => 2350],
    ] as $day => $data) {
        $writer->save($person, $membership, null, $data + ['retry_key' => (string) Str::uuid(), 'seconds' => 1800, 'completed_at' => $start->copy()->addDays($day + 1)->addHours(12)->format('Y-m-d\TH:i:s\Z')]);
    }
}
