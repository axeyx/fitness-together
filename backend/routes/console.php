<?php

use App\Models\User;
use App\Services\AccountDeletion;
use App\Services\AppleIdentity;
use App\Services\Moderation;
use App\Services\Progression;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('progression:rebuild {--check : Report differences without writing}', function () {
    $check = (bool) $this->option('check');
    $scanned = $different = 0;
    foreach (DB::table('groups')->select('id')->lazyById(100) as $group) {
        $scanned++;
        $different += (int) Progression::rebuild($group->id, $check);
    }
    logger()->info('progression.rebuild', compact('check', 'scanned', 'different'));
    $this->info("Groups checked: $scanned. ".($check ? 'Differences' : 'Repaired').": $different.");

    return $check && $different ? 1 : 0;
})->purpose('Compare or reconcile group activity XP with stored activities');

Artisan::command('reports:list {--json : Minimal monitoring snapshot}', function () {
    $rows = [];
    foreach (DB::table('content_reports')->select('id', 'created_at', 'activity_id', 'reason')->lazyById() as $row) {
        $type = $row->activity_id ? 'activity' : (str_starts_with($row->reason, 'group_') ? 'group' : 'member');
        if ($this->option('json')) {
            $rows[] = ['id' => $row->id, 'time' => $row->created_at.' UTC', 'type' => $type, 'reason' => $row->reason];

            continue;
        }
        $this->line("#{$row->id} {$row->created_at} UTC · $type · {$row->reason}");
    }
    if ($this->option('json')) {
        $this->line(json_encode($rows, JSON_THROW_ON_ERROR | JSON_HEX_TAG));
    }
})->purpose('List pending private reports');

Artisan::command('reports:show {id}', function () {
    $report = DB::table('content_reports')->find($this->argument('id'));
    if (! $report) {
        return 1;
    }
    $this->line(json_encode(['reason' => $report->reason] + Moderation::review($report), JSON_HEX_TAG | JSON_THROW_ON_ERROR));
})->purpose('Inspect current reported text on a private terminal');

Artisan::command('reports:resolve {id} {action}', function () {
    $choice = $this->argument('action');
    if (! in_array($choice, ['dismiss', 'redact', 'restrict'], true) || ! ctype_digit($this->argument('id'))) {
        return 1;
    }
    app(Moderation::class)->resolve((int) $this->argument('id'), $choice);
})->purpose('Dismiss, redact or redact and restrict the reported account');

Artisan::command('privacy:retry', function () {
    $failed = 0;
    foreach (DB::table('pending_revocations')->select('id')->lazyById() as $row) {
        if (! app(AccountDeletion::class)->retry($row->id)) {
            $failed++;
        }
    }
    $this->info("Pending revocations: $failed");

    return $failed ? 1 : 0;
})->purpose('Retry pending Apple token revocations');

Artisan::command('apple:check-sessions', function (AppleIdentity $apple) {
    $results = ['verified' => 0, 'changed' => 0, 'invalidated' => 0, 'unavailable' => 0];
    $users = User::whereNotNull('apple_refresh_token')
        ->whereHas('tokens', fn ($query) => $query->where('expires_at', '>', now()));
    foreach ($users->lazyById(50) as $user) {
        $results[$apple->checkSession($user)]++;
    }
    logger()->log($results['unavailable'] ? 'warning' : 'info', 'apple.sessions', $results);
    $this->line(json_encode($results, JSON_THROW_ON_ERROR));

    return $results['unavailable'] ? 1 : 0;
})->purpose('Check active Apple grants once daily and invalidate rejected sessions');

Schedule::command('apple:check-sessions')->dailyAt('02:15')->withoutOverlapping();
Schedule::command('privacy:retry')->hourly()->withoutOverlapping(60);
Schedule::command('sanctum:prune-expired --hours=0')->daily();
