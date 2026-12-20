// Serve the built browser client in memory. No API, device credentials or network.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const origin = 'http://127.0.0.1:19849'
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 640 },
      isMobile: true,
    })
    page.setDefaultTimeout(4000)
    let state
    let profile
    const unexpected = []
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname
      if (url.origin === origin) {
        if (path === '/activity')
          return route.fulfill({ path: 'frontend/dist/index.html' })
        if (/^\/(assets\/[\w.-]+\.(js|css)|move.svg|reward.wav)$/.test(path))
          return route.fulfill({ path: 'frontend/dist' + path })
        if (path === '/api/v1/health')
          return route.fulfill({ json: { status: 'ok' } })
        if (path === '/api/v1/me') {
          if (profile) {
            if (route.request().method() === 'PATCH') {
              const body = route.request().postDataJSON()
              assert.deepEqual(body, { display_name: 'Night Owl' })
              profile.display_name = body.display_name
            }
            return route.fulfill({ json: { data: profile } })
          }
          if (state === 'offline') return route.abort()
          if (state === 'slow') {
            await page
              .getByRole('status', { name: 'Opening Move Together' })
              .waitFor()
            await page.locator('.step-loader svg').evaluate((svg) => {
              const frame = svg.getBoundingClientRect()
              for (const path of svg.querySelectorAll('path')) {
                const [stride] = path.getAnimations()
                stride.pause()
                const duration = stride.effect.getTiming().duration
                for (const phase of [0, 0.45]) {
                  stride.currentTime =
                    stride.effect.getTiming().delay + duration * phase
                  const box = path.getBoundingClientRect()
                  const stroke =
                    (parseFloat(getComputedStyle(path).strokeWidth) *
                      path.getScreenCTM().a) /
                    2
                  if (
                    box.top - stroke < frame.top ||
                    box.bottom + stroke > frame.bottom
                  )
                    throw new Error('Footprint clipped during stride')
                }
              }
            })
            assert.equal(
              await page.locator('.welcome,.apple,.journal,.account').count(),
              0,
            )
            state = { terms: false, fitness: false, revision: 0 }
          }
          return route.fulfill({
            json: {
              data: {
                id: 99,
                display_name: 'Hidden name',
                group: { name: 'Hidden group', membership_id: 42 },
                consent: state,
              },
            },
          })
        }
        if (path === '/api/v1/me/consent')
          return route.fulfill({ status: 503, json: {} })
      }
      unexpected.push('unexpected request')
      return route.abort()
    })
    const locked = async () => {
      assert.equal(
        await page
          .locator('.journal,.welcome,.account-back,.privacy-actions')
          .count(),
        0,
      )
      assert.equal(
        await page
          .getByText(/Hidden name|Hidden group|Not now|Sign in with Apple/)
          .count(),
        0,
      )
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
    }
    for (const value of [
      'slow',
      undefined,
      { terms: false, fitness: true, revision: 0 },
      { terms: true, fitness: false, revision: 2 },
      'offline',
    ]) {
      state = value
      await page.goto(origin + '/activity')
      if (value === 'offline') {
        await page.getByRole('button', { name: 'Try again' }).waitFor()
      } else if (value === undefined) await page.getByRole('alert').waitFor()
      else if (value.terms)
        await page.getByRole('button', { name: 'Resume journal' }).waitFor()
      else {
        await page.getByRole('heading', { name: 'Before you start' }).waitFor()
        if (value === 'slow') {
          for (const input of await page.getByRole('checkbox').all())
            await input.check()
          await page.getByRole('button', { name: 'Continue' }).click()
          await page.getByRole('alert').waitFor()
        }
      }
      await locked()
      if (value === 'slow' || value?.terms === true) {
        await page.getByText('Account options', { exact: true }).click()
        for (const name of [
          'Export my activities',
          'Sign out',
          'Delete account',
        ]) {
          await page.getByRole('button', { name, exact: true }).waitFor()
        }
        assert.equal(
          await page
            .getByRole('link', { name: 'Privacy policy' })
            .getAttribute('href'),
          'https://movetogether.axeyx.com/privacy',
        )
        await locked()
      }
    }
    profile = {
      id: 99,
      display_name: null,
      group: null,
      consent: { terms: true, fitness: true, revision: 1 },
    }
    await page.goto(origin + '/activity')
    const name = page.getByLabel('Display Name', { exact: true })
    assert.equal(await name.inputValue(), '')
    await name.fill(' Night Owl ')
    await page.getByRole('button', { name: 'Save Display Name' }).click()
    await page.getByRole('heading', { name: 'Welcome, Night Owl.' }).waitFor()
    await page.reload()
    await page.getByRole('heading', { name: 'Welcome, Night Owl.' }).waitFor()
    assert.deepEqual(unexpected, [])
    console.log(
      engine.name(),
      'slow, missing, inconsistent, withdrawn, offline and failed save stayed locked. Nickname onboarding passed',
    )
  } finally {
    await browser.close()
  }
}
