import { clientEnv, run, prepare, fixture, environment } from './local.mjs'
const [cmd, ...args] = process.argv.slice(2)
if (cmd === 'setup') {
  if (running('sandbox').length || running('test').length)
    throw Error('Stop local servers before setup')
  for (const tool of ['php', 'composer', 'node', 'npm', 'mariadb'])
    run(tool, ['--version'])
  run('composer', ['install', '--no-interaction'], 'backend')
  for (const dir of ['frontend', 'tools']) run('npm', ['ci'], dir)
  run('tools/node_modules/.bin/playwright', ['install', 'chromium'])
  prepare()
  for (const target of ['sandbox', 'test']) {
    fixture(target, 'guard')
    run(
      'php',
      ['artisan', 'migrate', '--no-interaction'],
      'backend',
      environment(target),
    )
    fixture(target, 'seed')
  }
  console.log('Ready. Run ./dev start')
} else if (cmd === 'start') await start('sandbox')
else if (cmd === 'stop') await stop('sandbox')
else if (cmd === 'open') {
  const { browse } = await import('./browser.mjs')
  const chrome = args[0] === '--chrome'
  if (chrome) args.shift()
  await browse('sandbox', args.length ? args : ['signed-out'], false, chrome)
} else if (cmd === 'reports') {
  if (args.length) throw Error('Use ./dev reports')
  fixture('sandbox', 'guard')
  run('php', ['artisan', 'reports:list'], 'backend', environment('sandbox'))
} else if (cmd === 'xp') {
  if (args.length !== 1 || !['check', 'rebuild'].includes(args[0]))
    throw Error('Use ./dev xp check or ./dev xp rebuild')
  fixture('sandbox', 'guard')
  run(
    'php',
    [
      'artisan',
      'progression:rebuild',
      ...(args[0] === 'check' ? ['--check'] : []),
    ],
    'backend',
    environment('sandbox'),
  )
} else if (cmd === 'reset') {
  if (
    !['sandbox empty', 'sandbox members', 'sandbox populated'].includes(
      args.join(' '),
    )
  )
    throw Error('Use ./dev reset sandbox empty, members or populated')
  if (running('sandbox').length) throw Error('Stop sandbox first')
  fixture('sandbox', 'reset', args[1])
} else if (cmd === 'check' || cmd === 'verify') {
  if (cmd === 'verify' && args.length)
    throw Error('Use ./dev check for filters')
  fixture('test', 'guard')
  run(
    'php',
    ['artisan', 'migrate', '--no-interaction'],
    'backend',
    environment('test'),
  )
  run(
    'vendor/bin/pint',
    [
      '--test',
      'app',
      'bootstrap/app.php',
      'routes',
      'tests',
      'database/migrations',
      '../tools/fixture.php',
      '../tools/populated.php',
    ],
    'backend',
  )
  run(
    'vendor/bin/phpunit',
    args.length ? ['--filter', args[0]] : [],
    'backend',
    environment('test'),
  )
  run('npm', ['run', 'lint'], 'frontend')
  run('node_modules/.bin/tsc', ['--noEmit'], 'frontend')
  run('npm', ['test'], 'frontend')
  if (cmd === 'verify') {
    run('npm', ['run', 'build'], 'frontend', clientEnv('test'))
    const { verify } = await import('./verify.mjs')
    await verify()
  }
} else
  throw Error(
    'Expected setup, start, stop, open, reset, reports, xp, check or verify',
  )

import { start, stop, running } from './servers.mjs'
