import { spawnSync, execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  mkdtempSync,
} from 'node:fs'
import assert from 'node:assert/strict'
import { environment, fixture, local, run } from './local.mjs'
import { start, stop, running } from './servers.mjs'
import { browse } from './browser.mjs'

function isolation() {
  const env = environment('test')
  for (const invalid of [
    { APP_ENV: 'production' },
    { DB_HOST: 'remote.invalid' },
    { DB_DATABASE: 'other' },
    { PRIVATE_ROOT: local + '/sandbox/media' },
    { APP_URL: 'https://remote.invalid' },
  ]) {
    // Probe only the guard. Never execute a destructive command against a simulated target.
    const probe = spawnSync('php', ['tools/fixture.php', 'guard'], {
      env: { ...env, ...invalid },
      encoding: 'utf8',
    })
    assert.equal(probe.status, 1)
    assert.match(probe.stderr, /Unsafe local configuration/)
  }
  assert.equal(
    spawnSync('php', ['tools/fixture.php', 'issue', '123'], { env }).status,
    1,
  )
  // A test target must reject the dedicated development reset.
  assert.equal(
    spawnSync('php', ['tools/fixture.php', 'reset-shared-device'], { env })
      .status,
    1,
  )
  const manual = environment('sandbox')
  assert.notEqual(manual.DB_DATABASE, env.DB_DATABASE)
  assert.notEqual(manual.PRIVATE_ROOT, env.PRIVATE_ROOT)
  assert.notEqual(manual.DB_USERNAME, env.DB_USERNAME)
  const sentinel = manual.PRIVATE_ROOT + '/isolation-' + crypto.randomUUID()
  writeFileSync(sentinel, 'safe', { flag: 'wx' })
  try {
    fixture('test', 'reset', 'members')
    fixture('test', 'reset')
    assert.equal(readFileSync(sentinel, 'utf8'), 'safe')
  } finally {
    rmSync(sentinel, { force: true })
  }
  console.log('Database and media isolation passed')
}

function release() {
  const dir = mkdtempSync(local + '/release-')
  try {
    for (const entry of [
      'app',
      'bootstrap/app.php',
      'bootstrap/providers.php',
      'config',
      'database/migrations',
      'routes',
      'public',
      'artisan',
      'composer.json',
      'composer.lock',
    ]) {
      cpSync('backend/' + entry, dir + '/' + entry, { recursive: true })
    }
    for (const path of [
      'bootstrap/cache',
      'storage/framework/views',
      'storage/logs',
    ])
      mkdirSync(dir + '/' + path, { recursive: true })
    const { PATH, HOME, TMPDIR } = process.env
    const env = {
      PATH,
      HOME,
      TMPDIR,
      APP_ENV: 'production',
      APP_DEBUG: 'false',
      FJ_TARGET: 'sandbox',
    }
    run(
      'composer',
      ['install', '--no-dev', '--no-interaction', '--quiet', '--no-scripts'],
      dir,
      env,
    )
    const routes = JSON.parse(
      execFileSync('php', ['artisan', 'route:list', '--json'], {
        cwd: dir,
        env,
      }),
    )
    assert.deepEqual(
      routes.map((r) => r.uri).sort(),
      [
        'auth/apple',
        'auth/challenge',
        'auth/session',
        'auth/sessions',
        'group',
        'group/catalogue',
        'group/join',
        'group/{period}',
        'group/{period}',
        'group/{period}/blocks',
        'group/{period}/invitations',
        'group/{period}/invitations/{invitation}',
        'group/{period}/members',
        'group/{period}/reports',
        'health',
        'journal/{period}/activities',
        'journal/{period}/activities',
        'journal/{period}/activities/{activity}',
        'journal/{period}/activities/{activity}',
        'journal/{period}/activities/{activity}',
        'journal/{period}/collection',
        'journal/{period}/contributions',
        'journal/{period}/journey',
        'journal/{period}/seen',
        'journal/{period}/statistics',
        'me',
        'me',
        'me',
        'me/blocks',
        'me/blocks/{block}',
        'me/consent',
        'me/consent',
        'me/export',
      ].map((path) => 'api/v1/' + path),
    )
    // Exercise the no-dev package with no credentials and no live services.
    run(
      'php',
      [
        '-r',
        String.raw`
      require 'vendor/autoload.php';
      $app = require 'bootstrap/app.php';
      $kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
      $request = Illuminate\Http\Request::create('/api/v1/me','GET');
      $request->headers->set('Accept','application/json');
      exit($kernel->handle($request)->getStatusCode() === 401 ? 0 : 1);
    `,
      ],
      dir,
      {
        ...env,
        APP_KEY: environment('test').APP_KEY,
        CACHE_STORE: 'array',
        SESSION_DRIVER: 'array',
      },
    )
    for (const item of ['tests', 'tools', '.env', 'vendor/phpunit'])
      assert.ok(!existsSync(dir + '/' + item))
    for (const file of readdirSync('frontend/dist', { recursive: true })) {
      if (/\.(js|html)$/.test(file))
        assert.doesNotMatch(
          readFileSync('frontend/dist/' + file, 'utf8'),
          /local-browser|fixture:alex|FJ_TARGET|fixture\.php/,
        )
    }
    console.log('Isolated production route and package checks passed')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export async function verify() {
  assert.equal(running('test').length, 0, 'Test environment in use')
  isolation()
  release()
  await start('test')
  try {
    const response = await fetch(environment('test').APP_URL + '/api/v1/me')
    assert.equal(response.status, 401)
    await browse('test', ['alex', 'emma', 'signed-out'], true)
  } finally {
    await stop('test')
  }
  fixture('test', 'reset', 'populated')
  await start('test')
  try {
    await browse('test', ['alex', 'emma'], 'activities')
  } finally {
    await stop('test')
  }
  console.log('Verification passed. Signed device checks are separate.')
}
