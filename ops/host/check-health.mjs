import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('health.html', import.meta.url), 'utf8')
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  page.setDefaultTimeout(4000)
  const now = Math.floor(Date.now() / 1000)
  const data = {
    checked: now,
    services: { crowdsec: 'active', cron: 'active' },
    warning: null,
    reboot: true,
    updates: 9,
    backup: now,
  }
  let status = 200
  await page.route('https://dashboard.test/**', (route) =>
    route.request().url().endsWith('.json')
      ? route.fulfill({
          status,
          json: data,
          headers: { Date: new Date().toUTCString() },
        })
      : route.fulfill({
          contentType: 'text/html',
          body: '<button id="refreshButton">Refresh</button>' + html,
        }),
  )
  await page.goto('https://dashboard.test/')
  await page.getByText('Sync current').waitFor()
  const refresh = () => page.getByRole('button').click()
  data.warning =
    'CrowdSec firewall bouncer is not running. Blocking may be disabled.'
  data.services.cron = 'not active'
  data.backup = now - 27 * 3600
  await refresh()
  await page.getByText('Check blocking').waitFor()
  const alert = await page.getByRole('alert').innerText()
  assert.match(alert, /Blocking may be disabled/)
  assert.match(alert, /cron/)
  assert.match(alert, /overdue/)
  data.checked -= 240
  await refresh()
  await page.getByText('Live status unavailable.', { exact: false }).waitFor()
  status = 403
  await refresh()
  await page.locator('#hostHealth').waitFor({ state: 'hidden' })
  console.log(
    'Healthy, disabled firewall, missed backup, cron failure, stale and guest views passed.',
  )
} finally {
  await browser.close()
}
