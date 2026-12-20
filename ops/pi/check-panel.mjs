import { chromium } from '../../tools/node_modules/playwright/index.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const html = readFileSync(new URL('monitor.html', import.meta.url), 'utf8')
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } })
  let reports = [
    {
      id: 15,
      time: '2026-01-01 10:00:00 UTC',
      type: 'group',
      reason: 'group_name',
    },
  ]
  let status = 200
  await page.route('https://dashboard.test/**', (route) => {
    const date = new Date().toUTCString()
    return route.request().url().endsWith('.json')
      ? route.fulfill({
          status,
          json: reports,
          headers: { Date: date, 'Last-Modified': date },
        })
      : route.fulfill({
          contentType: 'text/html',
          body: '<button id="refreshButton">Refresh</button>' + html,
        })
  })
  await page.goto('https://dashboard.test/')
  await page.getByText('#15', { exact: false }).waitFor()
  reports = []
  await page.getByRole('button').click()
  await page.getByText('No pending reports', { exact: false }).waitFor()
  assert.equal(await page.locator('li').count(), 0)
  status = 403
  await page.getByRole('button').click()
  await page.locator('#moveQueue').waitFor({ state: 'hidden' })
  console.log('Report display, resolution and guest privacy passed')
} finally {
  await browser.close()
}
