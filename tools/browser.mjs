import { activities, progression } from './activities.mjs'
import { traceRun } from './trace.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import { fixture, ports, local } from './local.mjs'
import { running } from './servers.mjs'
import assert from 'node:assert/strict'
import { once } from 'node:events'

export async function browse(target, names, smoke = false, chrome = false) {
  assert.equal(running(target).length, 2, 'Run ./dev start first')
  const { web, api } = ports(target)
  const origin = 'http://127.0.0.1:' + web
  const useWebKit = smoke && process.env.FJ_WEBKIT === '1'
  const browser = await (useWebKit ? webkit : chromium).launch({
    headless: Boolean(smoke),
    channel:
      chrome || (smoke && !useWebKit && process.env.FJ_CHROME === '1')
        ? 'chrome'
        : undefined,
  })
  const sessions = []
  const trace = traceRun(target)
  let dropSave = target === 'test' && smoke === 'activities'
  try {
    for (const name of names) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: useWebKit ? 'en-GB' : 'en-US',
        isMobile: true,
        hasTouch: true,
        serviceWorkers: 'block',
        colorScheme: name === 'emma' ? 'dark' : 'light',
      })
      const page = await context.newPage()
      page.setDefaultTimeout(6000)
      if (name !== 'signed-out') {
        const token = fixture(target, 'issue', name)
        const id = token.split('|')[0]
        sessions.push({ page, id })
        // Keep the secret in Node. Do not send it through Vite or into page JavaScript.
        await context.route(origin + '/api/v1/**', async (route) => {
          const req = route.request()
          if (
            req.isNavigationRequest() ||
            req.frame() !== page.mainFrame() ||
            new URL(page.url()).origin !== origin
          )
            return route.abort()
          const url = new URL(req.url())
          url.port = String(api)
          const started = performance.now()
          const response = await route
            .fetch({
              url: url.href,
              maxRedirects: 0,
              headers: { ...req.headers(), authorization: 'Bearer ' + token },
            })
            .catch(() => null)
          trace.request(
            name,
            req.method(),
            url.pathname,
            response?.status() ?? 'network-error',
            started,
          )
          if (!response) return route.abort()
          if (
            dropSave &&
            req.method() === 'POST' &&
            url.pathname.endsWith('/activities') &&
            response.status() === 201
          ) {
            dropSave = false
            trace.lostResponse(name)
            return route.abort('timedout')
          }
          await route.fulfill({ response })
        })
      }
      await trace.attach(page, name)
      if (smoke === true && name !== 'signed-out') {
        await page.addInitScript(() => {
          window.signInFlashed = false
          new MutationObserver(() => {
            if (document.querySelector('.welcome-symbols, .apple'))
              window.signInFlashed = true
          }).observe(document, { childList: true, subtree: true })
        })
      }
      await page.goto(origin)
      if (name === 'signed-out')
        await page.getByText('Open the iPhone app', { exact: false }).waitFor()
      else
        await page
          .getByRole('button', {
            name: /^(Continue|Resume journal|Privacy|Settings|Dismiss progress)$/,
          })
          .first()
          .waitFor()
    }
    if (smoke) assert.equal(target, 'test')
    if (smoke === 'activities') {
      await activities(sessions[0].page, sessions[1].page, trace)
    } else if (smoke) {
      const [a, b] = sessions.map((x) => x.page)
      for (const [page, name] of [
        [a, 'Alex'],
        [b, 'Emma'],
      ]) {
        const terms = page.getByRole('checkbox', { name: /13 or older/ })
        const fitness = page.getByRole('checkbox', {
          name: /explicitly consent/,
        })
        const next = page.getByRole('button', { name: 'Continue', exact: true })
        await terms.waitFor()
        assert.equal(await page.evaluate(() => window.signInFlashed), false)
        await page.goto(origin + '/activity')
        await terms.waitFor()
        assert.equal(await page.evaluate(() => window.signInFlashed), false)
        assert.equal(
          await page
            .getByRole('button', {
              name: /^(Not now|Privacy|Back|Settings|Create a group|Join with an invite)$/,
            })
            .count(),
          0,
        )
        assert.equal(
          await page.locator('.journal, .welcome, .privacy-actions').count(),
          0,
        )
        assert.ok(
          await page.getByRole('button', { name: 'Sign out' }).isHidden(),
        )
        await page.locator('summary').click()
        await page
          .getByRole('button', { name: 'Delete account', exact: true })
          .click()
        await page.getByRole('button', { name: 'Keep my account' }).click()
        await page.locator('summary').click()
        assert.ok(await next.isDisabled())
        assert.ok(!(await terms.isChecked()) && !(await fitness.isChecked()))
        await terms.check()
        assert.ok(await next.isDisabled())
        await fitness.check()
        await page.screenshot({
          path: local + '/Consent-' + name + '.png',
          fullPage: true,
        })
        await next.click()
        await page
          .getByRole('heading', { name: 'Welcome, ' + name + '.' })
          .waitFor()
        await page.reload()
        await page
          .getByRole('heading', { name: 'Welcome, ' + name + '.' })
          .waitFor()
        assert.equal(await page.locator('nav').count(), 0)
        assert.equal(
          await page.evaluate(
            () => localStorage.length + sessionStorage.length,
          ),
          0,
        )
        await page.screenshot({ path: local + '/' + name + '.png' })
        await page.getByRole('button', { name: 'Privacy' }).click()
        await page.getByText('Signed in as', { exact: false }).waitFor()
      }
      const button = (page, name) =>
        page.getByRole('button', { name, exact: true })
      const click = (page, name) => button(page, name).click()
      for (const page of [a, b]) await click(page, 'Back')
      await click(a, 'Create a group')
      await a.getByLabel('Group name').fill('Sunday crew')
      await click(a, 'Sunrise')
      await a.screenshot({ path: local + '/Create.png' })
      await click(a, 'Create group')
      await a.getByRole('heading', { name: 'Sunday crew' }).waitFor()
      assert.equal(await a.locator('nav button').count(), 4)
      await click(a, 'Invite')
      await button(a, 'Create invitation').waitFor()
      await click(a, 'Back')
      await click(a, 'Settings')
      await click(a, 'About')
      await a.getByText('Weekly challenges', { exact: true }).waitFor()
      await a.screenshot({
        animations: 'disabled',
        path: local + '/About.png',
        fullPage: true,
      })
      await click(a, 'Back')
      await click(a, 'Edit group')
      await a.getByLabel('Group name').fill('Trail club')
      await click(a, 'Forest')
      await click(a, 'Save changes')
      await a.getByRole('heading', { name: 'Trail club' }).waitFor()
      await a.screenshot({
        animations: 'disabled',
        path: local + '/Journey.png',
      })
      await click(a, 'Settings')
      await click(a, 'Invitations')
      const issue = async () => {
        await click(a, 'Create invitation')
        return a.getByTestId('invite').textContent()
      }
      const revoked = await issue()
      await click(a, 'Revoke invitation')
      await button(a, 'Create invitation').waitFor()
      await click(b, 'Join with an invite')
      const redeem = async (code) => {
        await b.getByLabel('Invitation code').fill(code)
        await click(b, 'Join group')
      }
      await redeem(revoked)
      await b.getByRole('alert').waitFor()
      // Verify the exact text sent to the clipboard without changing the Mac clipboard.
      const old = await issue()
      await click(a, 'Create new invitation')
      await a.getByText('Invitation replaced.', { exact: true }).waitFor()
      assert.ok(old !== (await a.getByTestId('invite').textContent()))
      const active = await a.getByTestId('invite').textContent()
      await click(a, 'Back')
      await click(a, 'Invitations')
      assert.ok(active === (await a.getByTestId('invite').textContent()))
      await click(a, 'Back')
      await click(a, 'Back')
      await click(a, 'Invite')
      assert.ok(active === (await a.getByTestId('invite').textContent()))
      await redeem(old)
      await b.getByRole('alert').waitFor()
      await a.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (value) => {
              if (
                value !==
                document.querySelector('[data-testid="invite"]').textContent
              )
                throw new Error('Unexpected clipboard value')
            },
          },
        })
      })
      await click(a, 'Copy code')
      await a.getByText('Code copied.', { exact: true }).waitFor()
      await redeem(await a.getByTestId('invite').textContent())
      await b.getByRole('heading', { name: 'Trail club' }).waitFor()
      await b.reload()
      await click(b, 'Settings')
      await click(b, 'Report group')
      await b.getByRole('dialog', { name: 'Report group' }).waitFor()
      await click(b, 'Send report')
      await click(b, 'Done')
      await click(b, 'Members')
      await b.getByText('Alex', { exact: true }).waitFor()
      await click(b, 'Safety options for Alex')
      await b.getByRole('dialog', { name: 'Alex' }).waitFor()
      await b.screenshot({
        animations: 'disabled',
        path: local + '/Safety.png',
      })
      await click(b, 'Report member')
      await click(b, 'Send report')
      await b.getByText('Report sent for private review.').waitFor()
      await click(b, 'Done')
      assert.equal(await button(b, 'Edit group').count(), 0)
      assert.equal(await button(b, 'Create invitation').count(), 0)
      await button(a, 'Create invitation').waitFor()
      await click(a, 'Back')
      await click(a, 'Settings')
      await click(a, 'Members')
      await a.getByText('Emma', { exact: true }).waitFor()
      await click(a, 'Back')
      await click(b, 'Back')
      await a.screenshot({
        animations: 'disabled',
        path: local + '/Settings.png',
        fullPage: true,
      })
      await progression(a, b)
      const leave = async (page, name) => {
        await click(page, 'Leave group')
        await click(page, 'Confirm departure')
        await page
          .getByRole('heading', { name: 'Welcome, ' + name + '.' })
          .waitFor()
        assert.equal(await page.locator('nav').count(), 0)
      }
      await leave(a, 'Alex')
      await a.goto(origin + '/activity')
      await button(a, 'Create a group').waitFor()
      assert.equal(await a.locator('nav').count(), 0)
      assert.equal(await a.getByText('Trail club').count(), 0)
      await button(b, 'Invitations').waitFor()
      await leave(b, 'Emma')
      console.log(
        'Creation, customization, revocation, joining, transfer and departure passed',
      )
      await a.getByRole('button', { name: 'Sign out' }).click()
      await a.getByText('Open the iPhone app', { exact: false }).waitFor()
      await a.reload()
      await a.getByText('Open the iPhone app', { exact: false }).waitFor()
      await b.reload()
      await b.getByRole('heading', { name: 'Welcome, Emma.' }).waitFor()
      await click(b, 'Privacy')
      for (const page of [a, b]) {
        for (const path of ['privacy', 'support', 'terms']) {
          const link = page.locator('.public-links a[href$="/' + path + '"]')
          assert.equal(
            await link.getAttribute('href'),
            'https://movetogether.axeyx.com/' + path,
          )
          assert.ok(await link.isVisible())
        }
      }
      await b.screenshot({
        animations: 'disabled',
        path: local + '/Privacy.png',
        fullPage: true,
      })
      const download = b.waitForEvent('download')
      await click(b, 'Export my activities')
      const data = JSON.parse(
        readFileSync(await (await download).path(), 'utf8'),
      )
      assert.equal(data.activities.length, 1)
      assert.equal(data.display_name, 'Emma')
      assert.equal(data.activities[0].sport, 'gym')
      assert.ok(data.activities[0].exercises[0].sets.length)
      await click(b, 'Withdraw fitness consent')
      await click(b, 'Cancel withdrawal')
      await click(b, 'Withdraw fitness consent')
      await click(b, 'Withdraw and erase activities')
      await button(b, 'Resume journal').waitFor()
      assert.equal(await button(b, 'Privacy').count(), 0)
      assert.equal(await button(b, 'Create a group').count(), 0)
      await b.reload()
      await click(b, 'Resume journal')
      assert.equal(await b.evaluate(() => window.signInFlashed), false)
      assert.equal(await button(b, 'Not now').count(), 0)
      assert.equal(await b.getByRole('checkbox').count(), 1)
      await b.getByRole('checkbox').check()
      await click(b, 'Enable fitness logging')
      await button(b, 'Create a group').waitFor()
      await click(b, 'Privacy')
      await click(b, 'Delete account')
      await click(b, 'Keep my account')
      await click(b, 'Delete account')
      await click(b, 'Permanently delete account')
      await b.getByText('Open the iPhone app', { exact: false }).waitFor()
      await b.reload()
      await b.getByText('Open the iPhone app', { exact: false }).waitFor()
      console.log(
        'Private report, former member export, cancellation and account erasure passed',
      )
      const lines = [trace.file + '.1', trace.file]
        .filter((file) => existsSync(file))
        .flatMap((file) => readFileSync(file, 'utf8').trim().split('\n'))
        .filter((line) => line.includes(trace.run))
      const events = lines
        .map((line) => JSON.parse(line))
        .filter((e) => e.run === trace.run)
      assert.deepEqual(
        events
          .filter((e) => e.actor === 'emma' && e.action === 'group.join')
          .map((e) => e.status),
        [422, 422, 200],
      )
      assert.ok(
        events.every(
          (e) =>
            !['unknown', 'browser.error', 'browser.crash'].includes(e.action),
        ),
      )
      assert.deepEqual(
        events
          .filter((e) => e.action === 'group.level-up')
          .map((e) => e.actor)
          .sort(),
        ['alex', 'emma'],
      )
      const logged = JSON.stringify(events)
      assert.ok(
        !logged.includes(old) &&
          !logged.includes(revoked) &&
          !logged.includes(revoked.replaceAll('-', '')) &&
          !logged.includes('Trail club'),
        'Unexpected private data in trace',
      )
      console.log('Sanitized action trace passed')
      console.log('Independent sessions, privacy and revocation passed')
    } else {
      console.log('Sessions open. Close Chromium or press Ctrl+C to finish.')
      await Promise.race([
        once(browser, 'disconnected'),
        once(process, 'SIGINT'),
        once(process, 'SIGTERM'),
      ])
    }
  } finally {
    for (const { id } of sessions) fixture(target, 'revoke', id)
    await browser.close()
  }
}
