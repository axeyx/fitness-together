import { useState } from 'react'
import {
  type Account,
  checkAge,
  native,
  grantConsent,
  logout,
  exportJournal,
} from './api'
import { DeleteAccount } from './Privacy'
import { PublicLinks } from './PublicLinks'

export function Consent({
  account,
  busy,
  run,
  error,
}: {
  account: Account
  busy: boolean
  run: (action: () => Promise<Account | null>) => void
  error: string
}) {
  const [age, setAge] = useState<
    Awaited<ReturnType<typeof checkAge>> | 'ready' | 'checking'
  >(
    !native &&
      ['127.0.0.1', 'localhost'].includes(location.hostname) &&
      !import.meta.env.VITE_API_BASE_URL
      ? 'eligible'
      : 'ready',
  )
  const [terms, confirmTerms] = useState(false)
  const [fitness, confirmFitness] = useState(false)
  const [resume, setResume] = useState(false)
  const [confirm, ask] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  const first = account.consent?.terms !== true
  const disabled = busy || exporting || age === 'checking'
  return (
    <main className="account" aria-busy={disabled}>
      <header className="flex items-center gap-2 font-semibold">
        <img src="/move.svg" className="mark" alt="" />
        Move Together
      </header>
      <section className="account-page">
        {!account.consent ? (
          <p role="alert">
            Unable to verify your choices. Please update Move Together.
          </p>
        ) : (account.consent.withdrawn || !first) && !resume ? (
          <>
            <h1>Journal locked</h1>
            <p>
              You withdrew fitness consent. Erased activities cannot be
              restored.
            </p>
            <button
              className="primary"
              disabled={disabled}
              onClick={() => setResume(true)}
            >
              Resume journal
            </button>
          </>
        ) : first && age !== 'eligible' ? (
          <>
            <h1>Check your age</h1>
            <p>
              You must be 13 or older to use Move Together. Apple can share your
              age range without sharing your birthday.
            </p>
            <p role="status">
              {age === 'underage' && 'Your shared age range is below 13.'}
              {age === 'declined' && 'Share your age range to continue.'}
              {age === 'unsupported' &&
                'Update to iOS 26 or later to continue.'}
              {age === 'unavailable' &&
                'Unable to check your age. Please try again.'}
              {age === 'checking' && 'Checking your age…'}
            </p>
            {age !== 'unsupported' && (
              <button
                className="primary"
                disabled={disabled}
                onClick={async () => {
                  setAge('checking')
                  setAge(await checkAge())
                }}
              >
                {age === 'ready' ? 'Check with Apple' : 'Try again'}
              </button>
            )}
          </>
        ) : (
          <>
            <h1>{first ? 'Before you start' : 'Resume your journal'}</h1>
            <p>
              Move Together uses your entries to calculate effort, statistics
              and group progress. Current and future group members can see your
              entries and total effort.
            </p>
            {first && (
              <label className="terms-check">
                <input
                  type="checkbox"
                  checked={terms}
                  disabled={disabled}
                  onChange={(e) => confirmTerms(e.target.checked)}
                />
                I’m 13 or older and agree to the Terms.
              </label>
            )}
            <label className="terms-check">
              <input
                type="checkbox"
                checked={fitness}
                disabled={disabled}
                onChange={(e) => confirmFitness(e.target.checked)}
              />
              I explicitly consent to Move Together processing my fitness
              records and sharing them with my group.
            </label>
            <p className="consent-note">
              Withdraw anytime in Privacy. This erases your fitness records and
              leaves your group. Your account stays open.
            </p>
            <button
              className="primary"
              disabled={disabled || !fitness || (first && !terms)}
              onClick={() =>
                run(() =>
                  grantConsent(
                    account,
                    terms,
                    fitness,
                    age === 'eligible' ? age : undefined,
                  ),
                )
              }
            >
              {first ? 'Continue' : 'Enable fitness logging'}
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <PublicLinks />
      </section>
      <details
        className="locked-options"
        onToggle={(e) => {
          if (!e.currentTarget.open) ask(false)
        }}
      >
        <summary>Account options</summary>
        <button
          className="w-full"
          disabled={disabled}
          onClick={async () => {
            setExporting(true)
            setExportError(false)
            try {
              await exportJournal()
            } catch {
              setExportError(true)
            } finally {
              setExporting(false)
            }
          }}
        >
          Export my activities
        </button>
        {exportError && <p role="alert">Unable to export. Please try again.</p>}
        <button
          className="w-full"
          disabled={disabled}
          onClick={() =>
            run(async () => {
              await logout().catch(() => {})
              return null
            })
          }
        >
          Sign out
        </button>
        <DeleteAccount
          disabled={disabled}
          remove={run}
          confirm={confirm}
          ask={ask}
        />
      </details>
    </main>
  )
}
