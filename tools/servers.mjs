import { spawn, execFileSync } from 'node:child_process'
import {
  existsSync,
  readFileSync,
  openSync,
  closeSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'node:net'
import {
  clientEnv,
  environment,
  ports,
  local,
  root,
  fixture,
} from './local.mjs'
import assert from 'node:assert/strict'

const info = (target) => local + '/' + target + '/servers.json'
export function identity(pid) {
  assert.ok(Number.isInteger(pid) && pid > 1)
  try {
    return execFileSync('ps', ['-p', String(pid), '-o', 'lstart=,command='], {
      encoding: 'utf8',
    }).trim()
  } catch {
    return ''
  }
}
export function running(target) {
  if (!existsSync(info(target))) return []
  return JSON.parse(readFileSync(info(target))).filter(
    ({ pid, match }) => match && identity(pid) === match,
  )
}
export async function stop(target, revoke = true) {
  const children = running(target)
  for (const { pid } of children) process.kill(pid, 'SIGTERM')
  for (let i = 0; i < 50 && running(target).length; i++) await delay(100)
  assert.equal(running(target).length, 0, 'Servers still running')
  if (existsSync(info(target))) unlinkSync(info(target))
  if (revoke) fixture(target, 'revoke')
}
export async function start(target) {
  const env = environment(target)
  fixture(target, 'guard')
  const { api, web } = ports(target)
  assert.equal(running(target).length, 0, 'Already started')
  for (const port of [api, web])
    await new Promise((ok, fail) => {
      const probe = createServer()
      probe.once('error', fail).listen(port, '127.0.0.1', () => probe.close(ok))
    })
  const jobs = []
  try {
    for (const [command, args, dir] of [
      [
        'php',
        ['-S', '127.0.0.1:' + api, '-t', 'public', 'public/index.php'],
        'backend',
      ],
      [
        process.execPath,
        [
          'node_modules/vite/bin/vite.js',
          ...(target === 'test' ? ['preview'] : []),
          '--host',
          '127.0.0.1',
          '--port',
          String(web),
          '--strictPort',
        ],
        'frontend',
      ],
    ]) {
      const log = openSync(
        local + '/' + target + '/' + dir + '.log',
        'a',
        0o600,
      )
      const child = spawn(command, args, {
        cwd: root + '/' + dir,
        env: dir === 'frontend' ? clientEnv(target) : env,
        detached: true,
        stdio: ['ignore', log, log],
      })
      closeSync(log)
      child.unref()
      jobs.push({ pid: child.pid, match: identity(child.pid) })
      writeFileSync(info(target), JSON.stringify(jobs))
    }
    for (let i = 0; i < 80; i++) {
      await delay(150)
      try {
        const res = await fetch('http://127.0.0.1:' + web + '/api/v1/health', {
          signal: AbortSignal.timeout(700),
        })
        if (
          (await res.json()).status === 'ok' &&
          running(target).length === 2
        ) {
          console.log(
            'Ready: http://127.0.0.1:' +
              web +
              ' API ' +
              env.APP_URL +
              '/api/v1',
          )
          return
        }
      } catch {}
    }
    throw Error('Readiness failed. See .local/' + target + '/*.log')
  } catch (e) {
    await stop(target)
    throw e
  }
}
