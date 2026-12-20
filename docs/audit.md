# Move Together · engineering audit · 19 December 2026

The original audit used an uncommitted local snapshot. See the subsequent [approved production release](deployment.md#public-site-and-consent-release) for the current artifact digests and deployment checks.

Local snapshot SHA-256 `cdf6e234d147d52b22edd7c350015dbc8837fd9418cc654adbc0c078971323ae`. For each regular file sorted by relative path, hash the UTF-8 path, a zero byte and the binary SHA-256 digest of its contents. Include frontend/src, frontend/public, the App project.pbxproj, frontend/package-lock.json, backend/app, backend/routes, backend/composer.lock, website and ops/pi/movetogether.caddy. Skip filenames beginning with a dot. This identifies the reviewed subset only.

## Technical findings and fixes

- Composer reported 28 advisories across Guzzle and six Symfony components in the local production lock. A minimal update moved Guzzle to 8.8.1, PSR-7 to 3.7.0 and the affected Symfony components to 8.2.2. Composer audit of the new locked production packages and the frontend production npm audit reported zero known advisories. This does not establish which issues were reachable. The approved patched package was deployed. PHP 8.4.29 on the host meets the 8.4.1 minimum.
- Expired session hashes were denied but accumulated. The production scheduler removes expired hashes daily. A regression test preserves valid sessions. Apple verification checks nonce, issuer, audience, signature and exchange identity. At audit time the bridge requested a name and scoped Keychain tokens to the API origin. The nickname update removes the name request.
- Inspect Apple-initiated credential withdrawal separately. No Apple server notification route or native credential-state watcher was found. A Sanctum session could remain valid until revoked or expired. Test revocation outside the app with a disposable account and resolve the behavior before launch. See [Apple account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
- iPhone-only targeting replaces the previous universal portrait configuration. Signed build verification now rejects an unexpected device family or missing Capacitor privacy manifest. Debug and Release compiled. The remaining compiler warning concerns an unmodified variable in Capacitor. Preserve the bundle ID, Apple entitlement and origin-specific Keychain service.
- The 19 December build asked for separate 18+ and fitness confirmations on first connection after Apple authentication. Eligibility was self-attested. The subsequent 13+ change requires fresh device checks. The server holds timestamps and revision, with no birth date.

## Verification record

| Check | Outcome |
| --- | --- |
| Baseline `./dev verify` | Passed 46 backend and 16 frontend tests before changes. |
| `FJ_CHROME=1 ./dev verify` and `FJ_WEBKIT=1 ./dev verify` | Final builds each passed 49 backend tests with 1,999 assertions, 17 frontend tests, lint, types, build, route isolation and both browser journeys. Covered first use, repeat sessions, withdrawal, ownership transfer, permanent erasure across groups, stale attempts and fresh consent. |
| `node tools/check-consent.mjs` | Both browser engines stayed locked during delayed restoration, incomplete decisions, missing consent metadata, network errors, failed grant and withdrawal. Deep-link reloads and the absence of a sign-in flash were checked in the full browser runs. |
| §16 scenarios 1–5 | Fictional sessions, membership transitions, invites, simultaneous gym entries, corrections, ranking, progression, retries and race workers exercised on disposable MariaDB. Apple claims use simulated responses. |
| §16 scenarios 6–10 | Five sports, time boundaries, quests, collection, statistics, history, authorization, former members and account erasure covered by the suites. |
| §16 scenarios 11–12 | Report, block, export, deletion, expired tokens, logout and retry covered. Browser checks verify the three URLs after sign-out and departure. No live Apple transaction, fresh checkout or store archive validation. |
| Earlier iPhone 17e simulator | The sign-in layout predates the new first-connection flow. The final version was installed and launched on the paired iPhone 13 Pro Max. Real user choices were left untouched. |
| `bash tools/verify-ios.sh production` | Signed Release, iPhone family, Capacitor manifest, entitlement, production endpoint and excluded development markers passed. This is a local build inspection. |
| `bash ops/pi/package.sh` | Passed. Local API package SHA-256 `89551e97973b6a169e866caed302fc9a4047c6bf612413bbd9c07ae60264ed5f`. |
| `node ops/pi/check-panel.mjs` | Synthetic report display, resolution and guest privacy passed. |
| Caddy 2.11.9 and `node tools/check-site.mjs` | 48 local checks across four pages, Chromium and WebKit, 320/390/1280 px and light/dark modes. Checked navigation, overflow, cookies, assets, CSP and route isolation. Live HTTPS and full Caddy validation subsequently passed. Signed-app link taps remain open. |

Before launch verify Apple sign-in, Keychain persistence, a second person, revoked access, cellular reconnection, VoiceOver, large type, reduced motion and deletion on approved devices. Recheck privacy manifests and all declarations in the distribution archive. The owner’s earlier acceptance of the installed iPhone build remains historical evidence.

## Small-group performance sample

Run `node tools/measure.mjs` after the local verification suite stops. It resets only the disposable test target, seeds 1,095 runs over three years, starts three independent bearer sessions, submits three overlapping saves and retries, and confirms exactly 1,098 records and a clean progression check. Tokens stay in memory. It tears down the servers and resets the synthetic data.

The measured run completed 51 HTTP requests without errors. Maximum observed local times were 102 ms for nine account polls at four-second intervals, 258 ms for three saves, 162 ms for three retries, 105 ms for nine lifetime rankings, 81 ms for 18 timeline pages and 110 ms for nine all-time statistics requests. Seed rebuild took 123 ms across 197 queries including 61.5 ms of SQL. Verification took 62.3 ms with nine queries. Peak PHP allocation during rebuild was 28 MiB. Estimated MariaDB allocation rose by 640 KiB after refreshing table statistics.

These are Mac loopback measurements. The built-in PHP server queues concurrent requests. Parallel database transactions are tested separately by the race suite. Results do not predict production capacity or long-term storage for gym-heavy histories. Owner-approved beta targets for three simultaneous members are reads below 500 ms and saves below one second with no duplicate awards or failed requests. Observe normal beta use in M13.4. No live load test.

## Production observations

HTTPS health returned 200, anonymous account and moderation queue requests returned 401. Caddy, Move Together, MariaDB, cron, CrowdSec, the firewall bouncer and the health timer were active. The health service last returned success. The Pi had 214 GiB available. The scheduled report refresh, Laravel scheduler and 03:17 backup were present. Service status alone does not prove backup freshness, firewall coverage or successful Apple revocation.

The owner ran the privileged `sudo move-check` on 19 December and confirmed HTTPS, service, database, report refresh and backup freshness passed. The existing seven-day on-server policy remains unchanged.

## Local release follow-up · 20 December 2026

### Apple session behavior

**Original failure before the fix.** A temporary iPhone 16 Pro Max simulator build on iOS 27.2 used a separate bundle identifier, the real JournalSession Keychain bridge and the normal application startup path. An isolated harness supplied a synthetic session and fictional API responses. The probe observed whether the journal was mounted and whether a Keychain entry remained. It never used an Apple ID or a production API.

| Step | Journal visible | Session in Keychain |
| --- | --- | --- |
| First launch with a saved session | Yes | Yes |
| Terminate and relaunch | Yes | Yes |
| Post the native Apple credential revocation notification and wait through a successful account poll | Yes | Yes |
| Reject the following account poll with HTTP 401 | No | No |

The third row is the failure. The harness posted the notification locally through NotificationCenter. It cannot prove delivery from Apple or a real change in Apple credential state. The API was explicitly modeled as accepting the old token until the last step. The native bridge lacks a credential watcher, and the server has no Apple event handler. Server sessions have a 30-day lifetime from issue. Signing out on one phone alone would leave other sessions unaddressed.

Before release, follow [Apple TN3194](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple). Handle credential changes while active and across relaunch, and invalidate affected server sessions. Verify with a disposable Apple account on two devices. Confirm revocation while offline, reconnect, rejection of the old session and a fresh sign-in. Test account deletion separately with owner approval. Do not equate revoking Apple access with a request to erase fitness records.

### Consent wording

The local [privacy notice](../website/privacy.html) says people can decline and still use Privacy. The locked screen offers a Privacy policy link and Account options for export, sign-out and deletion. The full Privacy settings page stays locked. The first-connection screen has no decline button. Align the public copy with these controls before submission, subject to owner approval.

Suggested replacement for the affected sentence pair

> You can leave the boxes unchecked. While your journal is locked, you can still read this notice and open Account options to export your activities, sign out or delete your account.

The owner approved this wording and the corrected notice was published and verified on 20 December 2026. The technical tests do not establish legal compliance in each launch market. Keep the [privacy checklist](privacy.md) open.

### Verification evidence

- The final PHP suite passed 49 tests and 2,005 assertions. The extended deletion test signs in twice with mocked Apple responses, deletes the account, simulates a failed Apple revoke call, checks both sessions receive 401 and verifies the encrypted retry succeeds. No real Apple account was affected.
- All 17 frontend tests passed. `node tools/check-consent.mjs` checked Chromium and WebKit at 320 × 640, including the footprint stroke bounds at rest and at the top of the stride, failed saves, missing or inconsistent consent, withdrawal and connectivity failure. The extended checks opened Account options and confirmed the three controls and privacy link while the journal remained hidden.
- `node tools/check-site.mjs` passed 24 local page checks per engine in Chromium and WebKit. It covers the four local pages at three widths and two appearances. It does not evaluate the accuracy of the copy.
- `bash tools/verify-ios.sh production` verified a local signed Release build with the production URL, iPhone-only targeting, Apple sign-in entitlement, Capacitor privacy manifest and package checks. No physical installation, live account action, distribution archive or production change.
- Both `FJ_CHROME=1 ./dev verify` and `FJ_WEBKIT=1 ./dev verify` passed, including lint, type checks, builds, isolated environments, group transitions, privacy actions, progression and all five sports. The WebKit run included the extra two-session deletion assertions.

### Revocation follow-up · 20 December 2026

Implemented the native credential observer, startup and foreground credential checks, authenticated device-wide sign-out for the caller, and daily server grant validation. [Production deployment](deployment.md#apple-session-checks-and-notice-correction--20-december-2026) covers the API and privacy notice only. Device coverage is deferred to TestFlight per owner decision.

- `FJ_CHROME=1 ./dev verify` passed 51 backend tests with 2,031 assertions and 22 frontend tests, lint, type checks, package and isolation checks and both Chrome walkthroughs. New tests include two-device invalidation, unrelated-account isolation, fresh sign-in, a simulated service outage, explicit invalid grant, legacy credentials, foreground checks and a notification during restore.
- Chromium and WebKit consent checks and 48 local website checks passed. The moderation panel checks and local signed iPhone Release verification passed.
- Apple responses and native events were mocked in the regression suite. The previous simulator probe above documents the original issue. No live Apple grant was deliberately revoked, no real account was deleted and no iPhone build was installed. The daily check provides delayed coverage when the app cannot reach the server. Temporary Apple failures can delay server invalidation.
