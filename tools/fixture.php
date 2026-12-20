<?php

use App\Models\User;
use App\Services\Membership;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Laravel\Sanctum\PersonalAccessToken;

require __DIR__.'/../backend/vendor/autoload.php';
$app = require __DIR__.'/../backend/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

function refuse(): never
{
    fwrite(STDERR, "Unsafe local configuration or unknown command.\n");
    exit(1);
}
$target = getenv('FJ_TARGET');
if (PHP_SAPI !== 'cli' || ! in_array($target, ['sandbox', 'test'], true)) {
    refuse();
}
$dir = dirname(__DIR__).'/.local/'.$target;
$config = json_decode(file_get_contents($dir.'/config.json'), true);
$shared = ($config['sharedDevice'] ?? false) === true;
$media = $dir.'/media';
if ($shared) {
    if ($target !== 'sandbox' || ! getenv('HOME')) {
        refuse();
    }
    $device = getenv('HOME').'/Library/Application Support/FitnessJournal/Device';
    $settings = json_decode(file_get_contents($device.'/laravel.json'), true);
    $name = $settings['DB_DATABASE'] ?? '';
    $media = $device.'/media';
    if (($settings['APP_ENV'] ?? '') !== 'device' || ($settings['PRIVATE_ROOT'] ?? '') !== $media) {
        refuse();
    }
} else {
    $name = $config['name'];
}
$pattern = $shared ? '/^fj[a-f0-9]{14}device$/D' : '/^fj[a-f0-9]{12}'.$target.'$/D';
$db = config('database.connections.mariadb');
if (! preg_match($pattern, $name)
 || ! $app->environment($target === 'test' ? 'testing' : 'local')
 || config('database.default') !== 'mariadb' || $db['host'] !== '127.0.0.1' || $db['url'] || $db['unix_socket']
 || (int) $db['port'] !== 3306 || $db['database'] !== $name || $db['username'] !== $name
 || config('filesystems.disks.local.root') !== $media || realpath($media) !== $media
 || config('app.url') !== 'http://127.0.0.1:'.($target === 'test' ? '18761' : '18751')) {
    refuse();
}
$id = DB::selectOne('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
if ($id->db !== $name || $id->account !== $name.'@127.0.0.1' || ! str_contains($id->version, 'MariaDB')) {
    refuse();
}

$names = ['alex', 'emma', 'lucas', 'sophia', 'noah'];
$action = $argv[1] ?? '';
if ($shared && $action === 'reset') {
    fwrite(STDERR, "Reset refused. Chrome and iPhone share persistent development data.\n");
    exit(1);
}
// The shared development database is never a disposable sandbox scenario.
if ($action === 'reset-shared-device') {
    if (! $shared || $argc !== 2 || ($settings['DB_USERNAME'] ?? '') !== $name
        || ($settings['DB_HOST'] ?? '') !== '127.0.0.1' || ($settings['DB_PORT'] ?? '') !== '3306'
        || ($settings['DB_CONNECTION'] ?? '') !== 'mariadb' || ! empty($settings['DB_URL']) || ! empty($settings['DB_SOCKET'])) {
        refuse();
    }
    $action = 'reset';
}
if ($target === 'test' && $action === 'measure') {
    require __DIR__.'/measure.php';
    exit;
}
if ($action === 'guard') {
    exit;
}
if ($action === 'reset' || $action === 'seed') {
    if ($action === 'reset') {
        $scenario = $argv[2] ?? 'empty';
        if (! in_array($scenario, ['members', 'empty', 'populated'], true) || Artisan::call('migrate:fresh', ['--force' => true]) !== 0) {
            refuse();
        }
        if (! File::cleanDirectory($media) || ! File::isEmptyDirectory($media)) {
            refuse();
        }
    }
    foreach ($names as $n) {
        $people[$n] = User::firstOrCreate(['apple_subject' => 'fixture:'.$n], ['display_name' => ucfirst($n)]);
        if ($people[$n]->wasRecentlyCreated && in_array($scenario ?? null, ['members', 'populated'], true)) {
            $people[$n]->recordConsent();
        }
    }
    if (in_array($scenario ?? null, ['members', 'populated'], true)) {
        $service = new Membership;
        $owner = $service->create($people['alex']->id, ['name' => 'Sunday crew', 'timezone' => 'Europe/Luxembourg', 'emblem' => 'sunrise']);
        $period = DB::table('group_memberships')->where('user_id', $owner->id)->value('id');
        foreach (['emma', 'lucas'] as $member) {
            $invite = $service->invite($owner, $period);
            $service->join($people[$member]->id, str_replace('-', '', $invite['code']));
        }
        $service->create($people['sophia']->id, ['name' => 'Hill walkers', 'timezone' => 'Europe/Luxembourg', 'emblem' => 'trees']);
        if ($scenario === 'populated') {
            require __DIR__.'/populated.php';
        }
    }
    exit;
}
if ($action === 'issue' && in_array($argv[2] ?? '', $names, true)) {
    $user = User::where('apple_subject', 'fixture:'.$argv[2])->firstOrFail();
    echo $user->createToken('local-browser', ['*'], now()->addMinutes(30))->plainTextToken;
    exit;
}
if ($action === 'revoke') {
    $query = PersonalAccessToken::where('name', 'local-browser');
    if (isset($argv[2])) {
        $query->whereKey((int) $argv[2]);
    }
    $query->delete();
    exit;
}
refuse();
