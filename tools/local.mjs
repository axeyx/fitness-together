import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
import assert from 'node:assert/strict'

export const root = process.cwd()
export const local = resolve('.local')
export function run(command, args = [], cwd = root, env = process.env, input) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    input,
    stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit',
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0, command + ' ' + args.join(' ') + ' failed')
}

export function prepare() {
  mkdirSync(local, { recursive: true, mode: 0o700 })
  assert.equal(realpathSync(local), local)
  for (const target of ['sandbox', 'test']) {
    const dir = resolve(local, target)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    assert.equal(realpathSync(dir), dir)
    mkdirSync(dir + '/media', { recursive: true })
    const file = dir + '/config.json'
    if (!existsSync(file)) {
      const name = 'fj' + randomBytes(6).toString('hex') + target
      const password = randomBytes(24).toString('hex')
      run(
        'mariadb',
        ['--no-defaults', '--protocol=socket'],
        root,
        process.env,
        `CREATE DATABASE ${name} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
 CREATE USER '${name}'@'127.0.0.1' IDENTIFIED BY '${password}';
 GRANT ALL ON ${name}.* TO '${name}'@'127.0.0.1';`,
      )
      writeFileSync(
        file,
        JSON.stringify({
          name,
          password,
          key: 'base64:' + randomBytes(32).toString('base64'),
        }),
        { mode: 0o600, flag: 'wx' },
      )
    }
  }
}
export function clientEnv(target) {
  const { PATH, HOME, TMPDIR } = process.env
  return { PATH, HOME, TMPDIR, FJ_TARGET: target, VITE_API_BASE_URL: '' }
}
export function environment(target) {
  assert.ok(['sandbox', 'test'].includes(target))
  const dir = resolve(local, target)
  assert.equal(realpathSync(dir + '/media'), dir + '/media')
  const config = JSON.parse(readFileSync(dir + '/config.json'))
  let { name, password, key } = config
  let media = dir + '/media'
  if (config.sharedDevice === true) {
    assert.equal(target, 'sandbox')
    const device = resolve(
      homedir(),
      'Library/Application Support/FitnessJournal/Device',
    )
    const settings = JSON.parse(readFileSync(device + '/laravel.json'))
    assert.ok(
      settings.APP_ENV === 'device' &&
        settings.DB_CONNECTION === 'mariadb' &&
        settings.DB_HOST === '127.0.0.1' &&
        settings.DB_PORT === '3306' &&
        !settings.DB_URL &&
        !settings.DB_SOCKET &&
        settings.DB_DATABASE === settings.DB_USERNAME &&
        /^fj[a-f0-9]{14}device$/.test(settings.DB_DATABASE),
      'Unexpected device database',
    )
    media = device + '/media'
    assert.ok(settings.PRIVATE_ROOT === media && realpathSync(media) === media)
    name = settings.DB_DATABASE
    password = settings.DB_PASSWORD
    key = settings.APP_KEY
  } else {
    assert.ok(new RegExp('^fj[a-f0-9]{12}' + target + '$').test(name))
  }
  assert.ok(
    !existsSync('backend/bootstrap/cache/config.php'),
    'Clear cached config before running locally',
  )
  const { PATH, HOME, TMPDIR } = process.env
  return {
    PATH,
    HOME,
    TMPDIR,
    APP_ENV: target === 'test' ? 'testing' : 'local',
    APP_DEBUG: 'false',
    APP_KEY: key,
    DB_CONNECTION: 'mariadb',
    DB_HOST: '127.0.0.1',
    DB_PORT: '3306',
    DB_DATABASE: name,
    DB_USERNAME: name,
    DB_PASSWORD: password,
    DB_URL: '',
    DB_SOCKET: '',
    APP_URL: 'http://127.0.0.1:' + ports(target).api,
    PRIVATE_ROOT: media,
    CACHE_STORE: 'database',
    SESSION_DRIVER: 'array',
    QUEUE_CONNECTION: 'sync',
    LOG_CHANNEL: 'single',
    FJ_TARGET: target,
    APPLE_CLIENT_ID: '',
    APPLE_TEAM_ID: '',
    APPLE_KEY_ID: '',
    APPLE_PRIVATE_KEY_PATH: '',
    DB_CACHE_CONNECTION: 'mariadb',
    FILESYSTEM_DISK: 'local',
    APP_CONFIG_CACHE: dir + '/config.php',
    APP_ROUTES_CACHE: dir + '/routes.php',
    APP_SERVICES_CACHE: dir + '/services.php',
    APP_PACKAGES_CACHE: dir + '/packages.php',
  }
}
export const ports = (target) =>
  target === 'test' ? { api: 18761, web: 18762 } : { api: 18751, web: 18752 }
export function fixture(target, ...args) {
  const r = spawnSync('php', ['tools/fixture.php', ...args], {
    env: environment(target),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  assert.equal(r.status, 0, 'Fixture command refused or failed')
  return r.stdout.trim()
}
