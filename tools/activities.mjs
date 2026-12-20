import assert from 'node:assert/strict'
import { local } from './local.mjs'
import { existsSync, readFileSync } from 'node:fs'

export async function activities(a, b, trace) {
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(a, name).click()
  const field = (name) => a.getByLabel(name, { exact: true })
  const choice = (name) => a.getByRole('combobox', { name, exact: true })
  const fill = (name, value) => field(name).fill(value)
  const checkWidth = async () => {
    await a.setViewportSize({ width: 320, height: 640 })
    const overflow = await a.evaluate(() => {
      const bad = Array.from(
        document.querySelectorAll('button,input,select,textarea,nav,.panel'),
      ).filter((el) => {
        const box = el.getBoundingClientRect()
        return (
          box.width > 1 && (box.left < -0.5 || box.right > innerWidth + 0.5)
        )
      })
      return [
        document.documentElement.scrollWidth - innerWidth,
        ...bad.map((el) => el.tagName + '.' + el.className),
      ]
    })
    assert.deepEqual(overflow, [0])
    if (await a.locator('.ranking thead').count()) {
      assert.ok(
        await a
          .locator('.ranking thead th')
          .first()
          .evaluate(
            (el) =>
              el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight),
          ),
      )
    }
    await a.setViewportSize({ width: 390, height: 844 })
  }
  const save = async (name) => {
    await click('Save activity')
    await a.getByText('Effort score', { exact: true }).waitFor()
    await click('Dismiss progress')
    await a.getByRole('heading', { name, exact: true }).waitFor()
  }
  const history = async () => {
    await click('All activities')
    await a.locator('.entry').first().waitFor()
  }
  const alex = b.getByRole('row').filter({ hasText: 'Alex' })
  for (const page of [a, b]) await button(page, 'Dismiss progress').click()
  await button(b, 'Ranking').click()
  await button(b, 'Since joining').click()
  const effort = async () =>
    Number(await alex.locator('td').last().getAttribute('aria-label'))
  await b.waitForFunction(
    () =>
      Number(
        document.querySelector('.ranking tbody td:last-child')?.textContent,
      ) > 0,
  )
  const baseline = await effort()
  const lifetime = async (page) =>
    Number(await page.locator('.lifetime').getAttribute('data-xp'))
  const initial = await lifetime(a)
  assert.ok(initial >= 600 + 150 + 400)
  await checkWidth()
  await a.setViewportSize({ width: 428, height: 926 })
  assert.equal(
    await a.evaluate(() => document.documentElement.scrollHeight - innerHeight),
    0,
  )
  // Approximate the iPhone 13 Pro Max top inset and floating UIKit bar.
  const overflow = await a.locator('.overview').evaluate((page) => {
    const main = page.closest('main')
    page.classList.add('native-tabs')
    main.style.setProperty('--tab-overlap', '100px')
    main.style.paddingTop = '59px'
    const extra = document.documentElement.scrollHeight - innerHeight
    main.style.removeProperty('padding-top')
    main.style.removeProperty('--tab-overlap')
    page.classList.remove('native-tabs')
    return extra
  })
  assert.equal(overflow, 0)
  await a.setViewportSize({ width: 390, height: 640 })
  await a.evaluate(() => window.scrollTo(0, 100))
  await a.waitForFunction(() => window.scrollY > 0)
  assert.equal(
    await a.evaluate(
      () => getComputedStyle(document.documentElement).scrollbarWidth,
    ),
    'none',
  )
  await a.evaluate(() => window.scrollTo(0, 0))
  await a.setViewportSize({ width: 390, height: 844 })
  await a.screenshot({ path: local + '/Overview.png', animations: 'disabled' })
  await a.getByText('Completed weeks').click()
  await a.screenshot({ animations: 'disabled', path: local + '/Weekly.png' })
  await click('Timeline')
  const timeline = a.getByRole('region', { name: 'Group timeline' })
  await timeline.locator('.entry').first().waitFor()
  await a.evaluate(() => window.scrollTo(0, 160))
  await a.screenshot({ path: local + '/Timeline.png', animations: 'disabled' })
  await timeline.locator('.entry').first().click()
  await click('Back to Timeline')
  assert.ok(await a.evaluate(() => window.scrollY > 0))
  await timeline.locator('.milestone,.entry').nth(14).scrollIntoViewIfNeeded()
  await timeline.locator('.milestone,.entry').nth(15).waitFor()
  await click('Statistics')
  const sport = field('Sport')
  const dates = field('Date range')
  await dates.selectOption('all')
  await a.getByRole('heading', { name: '12 activities' }).waitFor()
  await a.getByText('6h', { exact: true }).waitFor()
  await a.locator('.recharts-surface').first().waitFor()
  await checkWidth()
  await a.screenshot({
    path: local + '/Statistics.png',
    animations: 'disabled',
  })
  await sport.selectOption('gym')
  await a.getByText('2.83K kg', { exact: true }).waitFor()
  await click('Personal')
  await a.getByText('Record 55 kg').waitFor()
  await a.screenshot({
    path: local + '/PersonalGym.png',
    animations: 'disabled',
    fullPage: true,
  })
  await sport.selectOption('running')
  await a.getByText('5:59 min/km').waitFor()
  assert.equal(await a.getByText('View data').count(), 0)
  await a
    .locator('.sr-only')
    .getByText('5:59', { exact: true })
    .waitFor({ state: 'attached' })
  await sport.selectOption('walking')
  await a.getByText('Longest walk', { exact: true }).waitFor()
  await sport.selectOption('dancing')
  await a.getByText('Salsa', { exact: true }).waitFor()
  await dates.selectOption('custom')
  await fill('From', '2001-01-01')
  await fill('Through', '2001-01-02')
  await a.getByText('No matching activities').waitFor()
  await checkWidth()
  await click('Collection')
  await a.getByText('Better Together', { exact: true }).waitFor()
  await a.screenshot({ animations: 'disabled', path: local + '/Awards.png' })
  assert.equal(await a.locator('.award').count(), 13)
  await a.getByRole('button', { name: /^Repeatable/ }).click()
  assert.equal(await a.locator('.award').count(), 7)
  assert.equal(await a.locator('.collection-intro').count(), 0)
  await a
    .locator('.earned')
    .filter({ hasText: 'Running distance' })
    .locator('summary')
    .click()
  await checkWidth()
  await a.screenshot({
    animations: 'disabled',
    path: local + '/Collection.png',
    fullPage: true,
  })
  assert.deepEqual(
    await b.locator('.ranking tbody td:first-child').allTextContents(),
    ['1', '1', '1'],
  )
  await click('Activity')
  await a.locator('.entry').nth(11).waitFor()
  assert.equal(await a.locator('.entry').count(), 12)
  await checkWidth()
  await a.screenshot({ animations: 'disabled', path: local + '/Activity.png' })
  await click('My history')
  await a.getByText('Running', { exact: true }).waitFor()
  assert.equal(await a.locator('.entry').count(), 4)
  await click('Log activity')
  await a.getByRole('dialog', { name: 'Choose an activity' }).waitFor()
  assert.ok(await button(a, 'Close').evaluate((el) => el.offsetWidth >= 44))
  await a.screenshot({ path: local + '/Sports.png', animations: 'disabled' })
  await checkWidth()
  await click('Close')
  await click('Log activity')
  await click('Running')
  assert.equal(await a.locator('nav').count(), 0)
  await a.screenshot({ path: local + '/RunForm.png', animations: 'disabled' })
  await click('Running')
  await a.getByRole('dialog').getByRole('button', { name: 'Walking' }).click()
  assert.equal(await field('City').count(), 0)
  await click('Walking')
  await a.getByRole('dialog').getByRole('button', { name: 'Running' }).click()
  assert.equal(await field('City').count(), 0)
  await click('Change time')
  await checkWidth()
  await click('Save activity')
  await fill('Finished at (optional)', '2025-03-19T21:40')
  await fill('Minutes', '25')
  await fill('Distance (km)', '5.005')
  assert.equal(await a.locator('textarea').count(), 0)
  await click('Save activity')
  await click('Retry save')
  await a.getByText('5.005 km', { exact: true }).waitFor()
  await a.getByText('53', { exact: true }).waitFor()
  await click('Dismiss progress')
  await click('Edit activity')
  assert.equal(
    await field('Finished at (optional)').inputValue(),
    '2025-03-19T21:40',
  )
  await fill('Distance (km)', '4.109')
  await click('Save changes')
  await a.getByText('49', { exact: true }).waitFor()
  await a.getByText('Changes saved', { exact: true }).waitFor()
  await button(b, 'Dismiss progress').click()
  await alex.getByText(String(baseline + 49), { exact: true }).waitFor()
  assert.deepEqual(
    await b.locator('.ranking tbody td:first-child').allTextContents(),
    ['1', '2', '2'],
  )
  await b.screenshot({ path: local + '/Ranking.png' })
  await button(b, 'Back to overview').click()
  const afterRun = await lifetime(b)
  assert.ok(afterRun >= initial + 50)

  await history()
  assert.equal(await a.locator('.entry').count(), 5)
  await click('Log activity')
  await click('Walking')
  assert.equal(await field('Minutes').inputValue(), '')
  await click('Change time')
  await click('Use now')
  assert.equal(await a.locator('input[name=finish]').count(), 0)
  await fill('Minutes', '30')
  await fill('Distance (km)', '2.7')
  assert.equal(await a.locator('input[type=file]').count(), 0)
  await button(b, 'Activity').click()
  await b.locator('.entry').first().waitFor()
  await save('Walking')
  await b.locator('.reward-note').waitFor()
  await b.locator('.reward-note').waitFor({ state: 'detached', timeout: 10000 })
  await b.locator('.entry').filter({ hasText: '2.7 km' }).first().click()
  await b.getByText('Average speed', { exact: true }).waitFor()
  assert.equal(await b.getByText('Effort score').count(), 0)
  assert.equal(await button(b, 'Edit activity').count(), 0)
  await click('Delete activity')
  await click('Confirm deletion')
  await button(b, 'Log activity').waitFor()
  await button(b, 'Journey').click()
  await button(b, 'Ranking').click()
  await button(b, 'Since joining').click()
  await alex.getByText(String(baseline + 49), { exact: true }).waitFor()
  await click('Log activity')
  await click('Dancing')
  assert.equal(await a.locator('datalist').count(), 0)
  await fill('Hours', '1')
  await choice('Dance genre').selectOption('Forró')
  await fill('Minutes', '12')
  await save('Dancing')
  await a.getByText('1h 12:00 min', { exact: true }).waitFor()
  await history()
  await click('Log activity')
  await click('Gym')
  await fill('Minutes', '45')
  await click('Add exercise')
  assert.equal(await choice('Exercise name').inputValue(), '')
  await choice('Exercise name').fill('press dumb')
  await a.getByRole('option', { name: 'Dumbbell Bench Press', exact: true }).tap()
  await fill('Reps', '10')
  await fill('Load (kg)', '42.25')
  await click('Add set')
  await field('Reps').last().fill('8')
  await field('Load (kg)').last().fill('50')
  await button(a, 'Move set up').last().click()
  assert.equal(await field('Reps').first().inputValue(), '8')
  await click('Add exercise')
  await choice('Exercise name').last().fill('unlisted movement')
  await a.getByRole('option', { name: 'Other', exact: true }).tap()
  await a
    .getByRole('combobox', { name: 'Tracking mode' })
    .last()
    .selectOption('timed')
  await a.locator('.gym').getByLabel('Set seconds').fill('40')
  await button(a, 'Move exercise up').last().click()
  assert.equal(
    await choice('Exercise name').first().inputValue(),
    'Other',
  )
  await checkWidth()
  await a.screenshot({
    animations: 'disabled',
    path: local + '/Gym.png',
    fullPage: true,
  })
  await save('Gym')
  await a.getByText('822.5 kg', { exact: true }).waitFor()
  await a.getByText('3', { exact: true }).waitFor()
  await a.screenshot({
    animations: 'disabled',
    path: local + '/Workout.png',
    fullPage: true,
  })
  await click('Edit activity')
  assert.equal(
    await choice('Exercise name').last().inputValue(),
    'Dumbbell Bench Press',
  )
  await choice('Exercise name').last().fill('press leg')
  await choice('Exercise name').last().press('ArrowDown')
  await choice('Exercise name').last().press('Enter')
  await click('Save changes')
  await a.getByRole('heading', { name: 'Leg Press', exact: true }).waitFor()
  await a.getByText('822.5 kg', { exact: true }).waitFor()
  await history()
  await click('Log activity')
  await click('Gym')
  assert.equal(await field('Reps').count(), 0)
  await click('Add exercise')
  assert.equal(await choice('Exercise name').inputValue(), '')
  await click('Cancel')
  await b.waitForFunction(
    (n) =>
      Number(
        document.querySelector('.ranking tbody td:last-child')?.textContent,
      ) > n,
    // Wait for the gym entry beyond the run (49) and the 72-minute dance (120).
    baseline + 49 + 120,
  )
  if (await b.locator('.reward-note').count())
    await button(b, 'Dismiss progress').click()
  await button(b, 'Back to overview').click()
  assert.ok((await lifetime(b)) >= afterRun + 100)
  await click('Log activity')
  await click('Hiking')
  await fill('Hours', '2')
  await fill('Distance (km)', '8.25')
  await fill('Elevation gain (m)', '550')
  await checkWidth()
  await a.screenshot({ path: local + '/Hiking.png', animations: 'disabled' })
  await save('Hiking')
  await a.getByText('550 m', { exact: true }).waitFor()
  await click('Edit activity')
  assert.equal(await field('Elevation gain (m)').inputValue(), '550')
  await click('Cancel')
  await click('Statistics')
  await sport.selectOption('hiking')
  await dates.selectOption('all')
  await a.getByText('Longest hike', { exact: true }).waitFor()
  assert.equal(await a.getByText('8.25 km', { exact: true }).count(), 2)
  assert.equal(await a.getByText('550 m', { exact: true }).count(), 2)
  await checkWidth()
  await a.screenshot({
    path: local + '/HikingStats.png',
    animations: 'disabled',
  })
  await click('Personal')
  await a.getByText('Longest hike', { exact: true }).waitFor()
  await click('Collection')
  await a.locator('.earned').filter({ hasText: 'High Ground' }).waitFor()
  await a.getByRole('button', { name: /^Repeatable/ }).click()
  await a.locator('.earned').filter({ hasText: 'Hiking distance' }).waitFor()
  await a.locator('.earned').filter({ hasText: 'Total ascent' }).waitFor()
  await click('Journey')
  await click('Settings')
  await click('Members')
  await click('Safety options for Emma')
  await click('Block member')
  await checkWidth()
  await a.screenshot({ path: local + '/Block.png', fullPage: true })
  await click('Block and leave group')
  await a.getByRole('heading', { name: 'Welcome, Alex.' }).waitFor()
  await b.reload()
  // The catch-up dialog can cover Invite for 8.5 seconds after reload.
  await button(b, 'Invite').click({ timeout: 12000 })
  await button(b, 'Create invitation').click()
  const invitation = await b.getByTestId('invite').textContent()
  await click('Join with an invite')
  await a.getByLabel('Invitation code').fill(invitation)
  await click('Join group')
  await a
    .getByText('You blocked someone in this group.', { exact: false })
    .waitFor()
  await click('Back')
  await click('Privacy')
  await click('Blocked members')
  await click('Unblock')
  await a.getByText('No blocked members.').waitFor()
  console.log('Block, leave and unblock passed')
  const events = [trace.file + '.1', trace.file]
    .filter((file) => existsSync(file))
    .flatMap((file) => readFileSync(file, 'utf8').split('\n'))
    .filter((line) => line.includes(trace.run))
    .map((line) => JSON.parse(line))
  assert.ok(
    !events.some((e) =>
      ['unknown', 'browser.error', 'browser.crash'].includes(e.action),
    ),
  )
  assert.ok(
    events.some((e) => e.action === 'group.contributions' && e.status === 200),
  )
  assert.ok(
    events.some((e) => e.action === 'group.collection' && e.status === 200),
  )
  for (const action of ['journal.statistics', 'group.journey']) {
    assert.ok(events.some((e) => e.action === action && e.status === 200))
  }
  assert.ok(events.some((e) => e.action === 'activity.confirmation'))
  assert.ok(events.some((e) => e.action === 'activity.picker'))
  assert.ok(events.some((e) => e.action === 'activity.retry-test'))
  assert.ok(events.some((e) => e.action === 'activity.invalid-field'))
  assert.ok(!events.some((e) => e.action === 'activity.invalid-time'))
  assert.doesNotMatch(
    JSON.stringify(events),
    /Dumbbell Bench Press|press dumb|unlisted movement|Forró/,
  )
  console.log(
    'Five sports, retry, edit, deletion, gym ordering, member privacy and trace passed',
  )
}

// Start and finish in Settings so the same group can exercise ownership transfer.
export async function progression(a, b) {
  const click = (page, name) =>
    page.getByRole('button', { name, exact: true }).click()
  const check = async (page, level, xp, current, cost) => {
    const card = page.getByRole('region', { name: 'Group progress' })
    await card
      .getByText(xp + ' lifetime XP', { exact: true })
      .waitFor({ timeout: 10000 })
    await card
      .getByRole('heading', { name: 'Level ' + level, exact: true })
      .waitFor()
    await card
      .getByText(cost - current + ' XP to level ' + (level + 1), {
        exact: true,
      })
      .waitFor()
    const bar = card.getByRole('progressbar')
    assert.equal(await bar.getAttribute('aria-valuenow'), String(current))
    assert.equal(await bar.getAttribute('aria-valuemax'), String(cost))
  }
  async function closeStyle(dialog) {
    return dialog.locator('button.glass').evaluate((button) => {
      const style = getComputedStyle(button)
      return [
        style.width,
        style.height,
        style.backgroundColor,
        style.border,
        style.borderRadius,
        style.boxShadow,
        style.outlineStyle,
        style.color,
        button.querySelector('svg').outerHTML,
      ]
    })
  }
  async function gym(page, load) {
    await click(page, 'Activity')
    await click(page, 'Log activity')
    const pickerClose = await closeStyle(page.locator('.sports-sheet'))
    await click(page, 'Gym')
    await page.getByLabel('Minutes', { exact: true }).fill('30')
    await click(page, 'Add exercise')
    await page.getByRole('combobox', { name: 'Exercise name' }).fill('leg pre')
    await page.getByRole('option', { name: 'Leg Press', exact: true }).click()
    await page.getByLabel('Reps', { exact: true }).fill('10')
    await page.getByLabel('Load (kg)', { exact: true }).fill(load)
    await click(page, 'Save activity')
    await page.getByText('Effort score', { exact: true }).waitFor()
    await page.locator('.saved').waitFor()
    await page.locator('.reward-note').waitFor()
    assert.deepEqual(
      await closeStyle(page.locator('.reward-note')),
      pickerClose,
    )
  }
  for (const page of [a, b]) {
    await click(page, 'Back')
    await check(page, 1, 0, 0, 100)
    assert.equal(await page.locator('.level-up').count(), 0)
  }
  await b.emulateMedia({ reducedMotion: 'reduce' })
  await gym(a, '45')
  await a.locator('.reward-note .level-ring').waitFor()
  await a.locator('.level-up').waitFor()
  const burst = a.locator('.confetti')
  await burst.waitFor()
  assert.equal(
    await burst.evaluate((el) => getComputedStyle(el).pointerEvents),
    'none',
  )
  assert.ok(
    await burst.evaluate(
      (el) => el.getAnimations({ subtree: true }).length > 0,
    ),
  )
  const note = a.locator('.reward-note')
  await a.waitForTimeout(340)
  const box = await note.boundingBox()
  const close = await note
    .getByRole('button', { name: 'Dismiss progress' })
    .boundingBox()
  assert.ok(
    close.y - box.y < 12 && box.x + box.width - close.x - close.width < 12,
  )
  assert.ok(close.width >= 44 && close.height >= 44)
  assert.ok(box.y > a.viewportSize().height / 2)
  assert.equal(
    await a.locator('.tab-page').evaluate((el) => getComputedStyle(el).filter),
    'blur(4px)',
  )
  await note.locator('#reward-title').click()
  await a.mouse.click(10, 100)
  assert.ok(await note.isVisible())
  const bar = await note.locator('.reward-timer').boundingBox()
  assert.ok(bar.width > 0 && bar.width < box.width - 4)
  assert.equal(
    await a.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some((r) => r.name.endsWith('/reward.wav')),
    ),
    true,
  )
  await a.screenshot({ path: local + '/Celebration.png' })
  await b.locator('.level-up').waitFor({ timeout: 10000 })
  assert.equal(await b.locator('.confetti').isVisible(), false)
  await a.screenshot({ path: local + '/LevelProgress.png' })

  await b.locator('.level-up').waitFor()
  assert.equal(
    await b
      .locator('.level-up')
      .evaluate((el) => getComputedStyle(el).animationName),
    'none',
  )
  await b.screenshot({ path: local + '/LevelUp.png' })
  await click(a, 'Dismiss progress')
  await click(b, 'Dismiss progress')
  await click(a, 'Journey')
  await check(a, 3, 400, 100, 310)
  await check(b, 3, 400, 100, 310)
  await a.getByText(/Bonus earned/).waitFor()
  await click(a, 'Collection')
  await a.locator('.fresh').first().waitFor()
  assert.equal(
    await a
      .locator('.just-earned')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    'reveal-award',
  )
  await click(a, 'Journey')
  await a.reload()
  await check(a, 3, 400, 100, 310)
  assert.equal(await a.locator('.reward-note').count(), 0)
  await gym(b, '30')

  await a
    .locator('.reward-note')
    .getByText('Better Together', { exact: true })
    .waitFor()
  await click(a, 'Dismiss progress')
  await click(b, 'Dismiss progress')
  await click(b, 'Journey')
  await check(b, 3, 550, 250, 310)
  await check(a, 3, 550, 250, 310)
  await click(a, 'Ranking')
  await a.getByRole('table').waitFor()
  assert.deepEqual(
    await a.locator('.ranking tbody td:last-child').allTextContents(),
    ['27', '26'],
  )
  await click(a, 'Activity')
  await a.locator('.entry').nth(1).waitFor()
  assert.equal(await a.locator('.entry').count(), 2)
  await click(a, 'Journey')
  await check(a, 3, 550, 250, 310)
  assert.equal(await a.locator('.level-up').count(), 0)
  for (const page of [a, b]) await click(page, 'Settings')
  console.log(
    'Two independent gym records, group XP, level up and reduced motion passed',
  )
}
