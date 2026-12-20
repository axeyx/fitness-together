import { appendFileSync, renameSync, statSync } from 'node:fs'
import { local } from './local.mjs'

// Only record known operations. Never serialize a request, response or exception.
const operations = new Map([
  ['GET journal/:id/collection', 'group.collection'],
  ['GET journal/:id/journey', 'group.journey'],
  ['POST journal/:id/seen', 'group.seen'],
  ['GET journal/:id/statistics', 'journal.statistics'],
  ['GET journal/:id/contributions', 'group.contributions'],
  ['GET journal/:id/activities', 'activity.list'],
  ['GET journal/:id/activities/:id', 'activity.detail'],
  ['POST journal/:id/activities', 'activity.create'],
  ['PATCH journal/:id/activities/:id', 'activity.edit'],
  ['DELETE journal/:id/activities/:id', 'activity.delete'],
  ['GET health', 'health'],
  ['GET me/export', 'privacy.export'],
  ['POST me/consent', 'privacy.consent'],
  ['DELETE me/consent', 'privacy.withdraw'],
  ['DELETE me', 'privacy.delete'],
  ['GET me/blocks', 'privacy.blocks'],
  ['DELETE me/blocks/:id', 'privacy.unblock'],
  ['POST group/:id/blocks', 'safety.block'],
  ['POST group/:id/reports', 'safety.report'],
  ['GET me', 'account.read'],
  ['PATCH me', 'account.rename'],
  ['DELETE auth/session', 'logout'],
  ['GET group/catalogue', 'group.catalogue'],
  ['POST group', 'group.create'],
  ['POST group/join', 'group.join'],
  ['GET group/:id/members', 'group.members'],
  ['PATCH group/:id', 'group.edit'],
  ['DELETE group/:id', 'group.leave'],
  ['POST group/:id/invitations', 'invite.create'],
  ['DELETE group/:id/invitations/:id', 'invite.revoke'],
])

export function traceRun(target) {
  const file = local + '/' + target + '/actions.jsonl'
  const run = crypto.randomUUID()
  let warned = false
  function record(actor, action, status, ms) {
    const event = {
      time: new Date().toISOString(),
      run,
      actor,
      action,
      status,
      ms,
    }
    try {
      if (statSync(file, { throwIfNoEntry: false })?.size >= 1024 * 1024)
        renameSync(file, file + '.1')
      appendFileSync(file, JSON.stringify(event) + '\n', { mode: 0o600 })
    } catch {
      if (!warned) console.warn('Local action trace unavailable')
      warned = true
    }
  }
  return {
    file,
    run,
    lostResponse(actor) {
      record(actor, 'activity.retry-test', 'response-dropped')
    },
    async attach(page, actor) {
      // Capture browser-side failures that never reach Laravel, without field values.
      await page.exposeFunction('recordInvalidActivity', (field) => {
        const action =
          field === 'finish'
            ? 'activity.invalid-time'
            : 'activity.invalid-field'
        record(actor, action, 'blocked')
      })
      await page.exposeFunction('recordSaveFeedback', () =>
        record(actor, 'activity.confirmation', 'displayed'),
      )
      await page.exposeFunction('recordLevelUp', () =>
        record(actor, 'group.level-up', 'displayed'),
      )
      await page.exposeFunction('recordPicker', () =>
        record(actor, 'activity.picker', 'displayed'),
      )
      await page.addInitScript(() => {
        let picker = false
        let visible = false,
          saved = false
        new MutationObserver(() => {
          const picking = !!document.querySelector(
            '.sports-sheet:not(.safety-sheet)',
          )
          if (picking && !picker) window.recordPicker()
          picker = picking
          const shown = !!document.querySelector('.level-up')
          if (shown && !visible) window.recordLevelUp()
          visible = shown
          const confirmation = !!document.querySelector('.saved')
          if (confirmation && !saved) window.recordSaveFeedback()
          saved = confirmation
        }).observe(document, { childList: true, subtree: true })

        document.addEventListener(
          'invalid',
          (event) => {
            if (event.target.closest('.activity-form'))
              window.recordInvalidActivity(
                event.target.name === 'finish' ? 'finish' : 'other',
              )
          },
          true,
        )
      })
      record(actor, 'browser.open')
      page.on('pageerror', () => record(actor, 'browser.error'))
      page.on('crash', () => record(actor, 'browser.crash'))
      page.on('close', () => record(actor, 'browser.close'))
    },
    request(actor, method, pathname, status, started) {
      const path = pathname
        .slice('/api/v1/'.length)
        .replace(/\/\d+(?=\/|$)/g, '/:id')
      const action = operations.get(method + ' ' + path) ?? 'unknown'
      record(actor, action, status, Math.round(performance.now() - started))
    },
  }
}
