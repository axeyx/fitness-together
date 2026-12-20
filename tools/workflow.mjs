// Original Mac only. The device credentials, TLS helper and signing settings stay local.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { environment, fixture, local, run } from './local.mjs'
import { identity, running, start, stop } from './servers.mjs'

process.umask(0o077)
const [task, ...extra] = process.argv.slice(2)
assert.ok(
  !extra.length &&
    ['reset', 'backend', 'phone', 'chrome', 'fresh', 'stop'].includes(task),
  'Use one npm shortcut without arguments',
)
const phone = local + '/phone'
const browserFile = local + '/sandbox/chrome.json'
const text = (path) => readFileSync(path, 'utf8').trim()

async function waitFor(check, message) {
  for (let n = 0; n < 100; n++) {
    if (check()) return
    await sleep(200)
  }
  throw Error(message)
}

async function closePair() {
  if (!existsSync(browserFile)) return
  const { pid, match } = JSON.parse(text(browserFile))
  if (
    match &&
    identity(pid) === match &&
    match.endsWith('node tools/dev.mjs open --chrome alex emma')
  ) {
    process.kill(pid, 'SIGTERM')
    await waitFor(
      () => identity(pid) !== match,
      'Close the previous Alex and Emma launcher.',
    )
  }
  rmSync(browserFile)
}

async function openPair() {
  await closePair()
  if (!running('sandbox').length) await start('sandbox')
  assert.equal(running('sandbox').length, 2, 'Run npm run backend first')
  const log = local + '/sandbox/chrome.log'
  const fd = openSync(log, 'w')
  const child = spawn(
    'node',
    ['tools/dev.mjs', 'open', '--chrome', 'alex', 'emma'],
    {
      detached: true,
      stdio: ['ignore', fd, fd],
    },
  )
  closeSync(fd)
  child.unref()
  const pid = child.pid
  const match = identity(pid)
  assert.ok(match, 'Chrome launcher failed to start')
  writeFileSync(browserFile, JSON.stringify({ pid, match }))
  const error = 'Chrome launch failed. See .local/sandbox/chrome.log'
  await waitFor(() => {
    assert.ok(child.exitCode === null && !child.signalCode, error)
    return text(log).includes('Sessions open.')
  }, error)
  console.log('Chrome ready for Alex and Emma. Sessions expire in 30 minutes.')
}

function phoneServer() {
  if (!existsSync(phone + '/server.pid')) return false
  return identity(Number(text(phone + '/server.pid'))).endsWith(
    'node .local/phone/serve.mjs',
  )
}

async function stopServers(revoke) {
  if (phoneServer()) {
    run('sh', ['.local/phone/stop'])
    await waitFor(() => !phoneServer(), 'Device API did not stop')
  }
  await stop('sandbox', revoke)
}

function resetData() {
  console.log('Clearing shared development and isolated test data and media…')
  fixture('test', 'reset', 'empty')
  fixture('sandbox', 'reset-shared-device')
  console.log(
    'Both databases ready with fictional accounts and no groups.',
  )
}

function install() {
  const id = text(local + '/device-id')
  const device = ['--device', id, '--timeout', '90']
  const control = (...args) =>
    execFileSync('xcrun', ['devicectl', 'device', ...args], {
      encoding: 'utf8',
      stdio: 'pipe',
    })
  const app = local + '/xcode-device/Build/Products/Debug-iphoneos/App.app'
  const bundle = 'com.axeyx.fitnessjournal'
  assert.equal(
    execFileSync(
      'plutil',
      ['-extract', 'CFBundleIdentifier', 'raw', app + '/Info.plist'],
      { encoding: 'utf8' },
    ).trim(),
    bundle,
  )
  control('install', 'app', ...device, app)
  console.log('Installed the signed iPhone Debug build.')
  control('process', 'launch', ...device, bundle)
  console.log('Launched the iPhone app.')
}

async function main() {
  if (task === 'chrome') return openPair()
  if (task === 'stop') {
    await closePair()
    await stopServers(true)
    return
  }
  const fresh = task === 'fresh'
  const reset = fresh || task === 'reset'
  const build = fresh || task === 'phone'
  const env = environment('sandbox')
  assert.ok(
    env.DB_DATABASE.endsWith('device'),
    'Requires this Mac’s shared development configuration',
  )
  fixture('sandbox', 'guard')
  if (reset) {
    assert.equal(running('test').length, 0, 'Finish automated testing first')
    fixture('test', 'guard')
    const test = environment('test')
    assert.notEqual(test.DB_DATABASE, env.DB_DATABASE)
    assert.notEqual(test.PRIVATE_ROOT, env.PRIVATE_ROOT)
    await closePair()
  }
  if (task !== 'phone') await stopServers(task === 'reset')
  if (reset) resetData()
  if (task === 'reset') return
  if (build) {
    console.log('Building and signing for the local iPhone…')
    run('bash', ['.local/phone/build'])
  } else run('python3', ['.local/phone/prepare.py'])
  if (task !== 'phone') await start('sandbox')
  if (!phoneServer()) run(process.execPath, ['.local/phone/start.mjs'])
  if (build) {
    try {
      install()
    } catch {
      console.error(
        'Device installation or launch incomplete. Connect and unlock the iPhone, then run npm run phone. No further reset needed.',
      )
      process.exitCode = 1
    }
  }
  if (fresh) await openPair()
}
await main()
