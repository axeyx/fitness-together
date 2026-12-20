import { fixture } from './local.mjs'
import { start, stop, running } from './servers.mjs'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

assert.equal(running('test').length, 0)
const test = (...args) => fixture('test', ...args)
test('reset', 'members')
const samples = new Map()
try {
  console.log(test('measure', 'seed'))
  await start('test')
  const clients = ['alex', 'emma', 'lucas'].map((name) => {
    const token = test('issue', name)
    return async (label, path, body) => {
      const t = performance.now()
      const res = await fetch('http://127.0.0.1:18761/api/v1/' + path, {
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        method: body ? 'POST' : 'GET',
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      })
      assert.ok(res.ok, label + ' status ' + res.status)
      const data = await res.json()
      if (!samples.has(label)) samples.set(label, [])
      samples.get(label).push(performance.now() - t)
      return data
    }
  })
  const poll = () => Promise.all(clients.map((c) => c('poll', 'me')))
  const accounts = await poll()
  const tasks = clients.map(async (c, i) => {
    const path = 'journal/' + accounts[i].data.group.membership_id + '/'
    const data = {
      retry_key: crypto.randomUUID(),
      sport: 'running',
      seconds: 1800,
      meters: 5000,
      timezone: 'UTC',
      completed_at: new Date().toISOString().slice(0, 19) + 'Z',
    }
    const first = await c('save', path + 'activities', data)
    const retry = await c('retry', path + 'activities', data)
    assert.equal(first.data.id, retry.data.id)
    for (let j = 0; j < 3; j++) {
      await c('ranking', path + 'contributions?window=lifetime')
      const timeline = await c('timeline', path + 'journey')
      assert.ok(timeline.next)
      await c('timeline', path + 'journey?before=' + timeline.next)
      await c('statistics', path + 'statistics?range=all')
    }
  })
  await Promise.all([
    ...tasks,
    (async () => {
      await wait(4000)
      await poll()
      await wait(4000)
      await poll()
    })(),
  ])
  console.log(test('measure', 'check'))
  for (const [label, times] of samples) {
    console.log(
      label,
      times.length,
      'requests, max',
      Math.ceil(Math.max(...times)),
      'ms',
    )
  }
} finally {
  await stop('test')
  test('reset', 'empty')
}
