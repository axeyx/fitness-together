import { chromium } from '../tools/node_modules/playwright/index.mjs'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = new URL('./', import.meta.url)
const scenes = [
  ['01-journey', 'Your own pace.', 'One shared goal.'],
  ['02-log', 'Five ways', 'to move.'],
  ['03-collection', 'Earn milestones', 'together.'],
  ['04-stats', 'See your week', 'in numbers.'],
  ['05-activity', 'One journal', 'for your crew.'],
]
const sizes = ['1206x2622', '1320x2868']
const browser = await chromium.launch()
const page = await browser.newPage()
const asset = async (path, mime = 'png') =>
  'data:image/' +
  mime +
  ';base64,' +
  (await readFile(new URL(path, root))).toString('base64')
const logo = await asset('../frontend/public/move.svg', 'svg+xml')
try {
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number)
    const folder = new URL('screenshots/' + size + '/', root)
    await mkdir(folder, { recursive: true })
    await page.setViewportSize({ width, height })
    for (const [file, first, second] of scenes) {
      const shot = await asset('originals/' + size + '/' + file + '.png')
      const dark = file.includes('collection') || file.includes('activity')
      await page.setContent(`<!doctype html><meta charset="utf-8">
<style>
*{box-sizing:border-box}
body{margin:0;overflow:hidden;text-align:center;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;
  color:#0d1916;background:linear-gradient(165deg,#fbfcfa 4%,#e5f5ee 48%,#b1e6d3);height:100vh}
body.dark{color:#fbfffd;background:linear-gradient(165deg,#091413 2%,#102722 50%,#146451)}
header{display:flex;align-items:center;justify-content:center;gap:1.55vw;padding-top:5.7vw;font-size:4.16vw;font-weight:650;letter-spacing:-.03em;word-spacing:.03em}
header img{width:7.7vw;border-radius:23%}
.dark header img{filter:invert(1)}
h1{ font-size:9.85vw;line-height:1.01;font-weight:730;letter-spacing:-.038em;word-spacing:.04em;margin:4vw auto 0}
span{display:block;width:max-content;margin:auto}
span+span{color:#00765c}
.dark span+span{color:#76e3bd}
aside{position:absolute;top:33vh;left:-32vw;width:164vw;aspect-ratio:1;border:8vw solid #ffffff44;
  border-radius:50%;box-shadow:0 0 0 9vw #ffffff22}
.dark aside{opacity:.18}
main{width:76vw;position:absolute;bottom:3.35vh;left:12vw;border-radius:10.6vw;
  box-shadow:0 0 0 1.14vw #111413,0 0 0 1.32vw #656b69,0 0 0 1.53vw #282b2a,0 4vw 8vw #05261c36,0 1.25vw 3vw #05261c33}
main img{display:block;width:100%;border-radius:inherit}
</style><body class="${dark ? 'dark' : ''}"><aside></aside>
<header><img src="${logo}">Move Together</header>
<h1><span>${first}</span><span>${second}</span></h1>
<main><img src="${shot}"></main></body>`)
      await page.evaluate(() =>
        Promise.all([...document.images].map((img) => img.decode())),
      )
      assert(
        await page.evaluate(() => {
          const img = document.querySelector('main img')
          return (
            img.naturalWidth === innerWidth &&
            img.naturalHeight === innerHeight &&
            document.querySelector('h1').getBoundingClientRect().bottom +
              innerWidth * 0.04 <
              img.getBoundingClientRect().top &&
            [...document.querySelectorAll('span')].every(
              (line) => line.offsetWidth < innerWidth * 0.94,
            )
          )
        }),
        file,
      )
      const png = await page.screenshot({
        path: fileURLToPath(new URL(file + '.png', folder)),
      })
      assert.equal(png.readUInt32BE(16), width)
      assert.equal(png.readUInt32BE(20), height)
      assert.equal(png[25], 2)
    }
  }
  await page.setViewportSize({ width: 1720, height: 800 })
  await page.goto(new URL('preview.html', root).href)
  for (const size of sizes.reverse()) {
    await page.selectOption('select', size)
    await page
      .locator('main img')
      .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())))
    assert.equal(await page.locator('main img').count(), scenes.length)
  }
  await page
    .locator('main')
    .screenshot({ path: fileURLToPath(new URL('overview.png', root)) })
} finally {
  await browser.close()
}
