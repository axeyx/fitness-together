import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'

const origin = 'http://127.0.0.1:19843'
const pages = ['/', '/privacy', '/terms', '/support']
for (const path of ['/missing', '/.env', '/privacy.html', '/index.php']) {
  assert.equal((await fetch(origin + path)).status, 404)
}
assert.equal((await fetch(origin + '/api/v1/health')).status, 503)
assert.equal((await fetch(origin + '/privacy', { method: 'POST' })).status, 404)
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    page.on('response', (r) => {
      if (!r.ok()) errors.push(r.status())
    })
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === origin)
        return route.continue()
      errors.push('external request')
      return route.abort()
    })
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 })
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme })
        for (const path of pages) {
          const response = await page.goto(origin + path)
          assert.equal(response.status(), 200)
          assert.match(
            response.headers()['content-security-policy'],
            /default-src 'none'/,
          )
          assert.equal(await page.locator('h1').count(), 1)
          assert.ok(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth <= innerWidth &&
                [...document.images].every(
                  (img) => img.naturalWidth && img.hasAttribute('alt'),
                ),
            ),
          )
          assert.equal(
            await page
              .locator('header [aria-current="page"]')
              .getAttribute('href'),
            path,
          )
          assert.equal(
            await page.locator('script, img:not([src$=".svg"])').count(),
            0,
          )
          for (const link of await page
            .locator('a')
            .evaluateAll((a) => a.map((el) => el.getAttribute('href')))) {
            if (
              [
                'mailto:hello@axeyx.com',
                'https://cnpd.public.lu/en/particuliers/faire-valoir.html',
              ].includes(link)
            )
              continue
            const target = new URL(link, page.url())
            assert.equal(target.origin, origin)
            assert.ok(pages.includes(target.pathname))
            if (target.hash) {
              if (target.pathname === path)
                assert.equal(await page.locator(target.hash).count(), 1)
              else {
                const html = await (await fetch(target)).text()
                assert.ok(
                  html.includes('id="' + target.hash.slice(1) + '"'),
                  link,
                )
              }
            }
          }
          if (path === '/support') {
            for (const item of await page.locator('details').all()) {
              await item.locator('summary').click()
              assert.ok(await item.locator('p').first().isVisible())
              await item.locator('summary').click()
            }
          }
          if (path === '/' && engine === webkit)
            await page.screenshot({
              path: '.local/site-' + width + '-' + colorScheme + '.png',
              fullPage: true,
            })
        }
      }
    }
    assert.deepEqual(await page.context().cookies(), [])
    assert.deepEqual(errors, [])
    console.log(engine.name(), '24 public page checks passed')
  } finally {
    await browser.close()
  }
}
