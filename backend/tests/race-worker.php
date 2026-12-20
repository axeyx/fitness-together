<?php

use App\Journal\ActivityWriter;
use App\Models\User;
use App\Services\Membership;
use App\Services\Progression;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! $app->environment('testing') || getenv('FJ_TARGET') !== 'test') {
    exit(1);
}
DB::connection()->getPdo();
echo "ready\n";
[$operation,$id,$args] = json_decode(fgets(STDIN), true);
$service = new Membership;
try {
    match ($operation) {
        'rebuild' => Progression::rebuild($id, false),
        'save' => (new ActivityWriter)->save(User::findOrFail($id), $args[0], null, $args[1]),
        'join' => $service->join($id, $args),
        'create' => $service->create($id, $args),
        'leave' => $service->leave(User::findOrFail($id), $args),
        'revoke' => $service->revoke(User::findOrFail($id), ...$args)
    };
    echo '200';
} catch (HttpExceptionInterface $e) {
    echo $e->getStatusCode();
}
