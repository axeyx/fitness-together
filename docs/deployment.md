# Move Together on the Raspberry Pi

The [production API](https://movetogether.axeyx.com/api/v1/health) and [public website](https://movetogether.axeyx.com/) share one HTTPS hostname. The GoDaddy CNAME follows the existing dynamic DNS target. Preserve the existing HTTPS, router, UFW and CrowdSec configuration. Caddy imports /etc/caddy/sites/movetogether.caddy.

## Shared server health

The [host operations guide](../ops/host/README.md) covers the live dashboard, daily reporting, dedicated HDIA service and system maintenance. The originals in /root/move-initial predate the dashboard extension. Do not copy them over the current monitoring files without merging subsequent changes.

## Daily operations

Connect over the LAN with `ssh axeyx@axeyx.local`. Run these checks on the Pi.

```sh
sudo move-check
sudo server-maintenance --check
sudo server-monitor --check-firewall
sudo cscli metrics show acquisition
sudo journalctl -t movetogether --since yesterday
sudo -u movetogether php8.4 /srv/movetogether/current/artisan reports:list
```

The check tests the local HTTPS certificate, health response, service, MariaDB query, cron and freshness of both backup and moderation snapshot. The existing maintenance worker also makes a new encrypted database backup before upgrades. Application failures after upgrades become review notes after the firewall recovery timer has been cancelled. Never use the full upgrade as a health check. The initial deployment used graceful Caddy reloads and did not restart shared PHP, MariaDB, SSH or CrowdSec.

Log in to [monitoring](https://monitoring.axeyx.com/) as the administrator. The live Move Together panel is independent of the historical date selector. The server refreshes it once per minute and the visible page polls every minute. Allow up to two minutes for an update. Guests cannot read the queue. A failed or stale fetch shows an unavailable state. Snapshot files are replaced atomically outside the website root, excluded from historical reports and served with no-store. Only ID, UTC time, type and reason leave the private CLI. See [moderation](privacy.md#private-moderation) for review and resolution. No email delivery.

## Layout and isolation

- The systemd unit `movetogether.service` runs a dedicated PHP 8.4 FPM pool via `/run/movetogether/php.sock`. Root owns releases in `/srv/movetogether/releases`. The app writes to shared `/srv/movetogether/storage`. Its working directory is `/srv/movetogether/current`.
- The private directory `/etc/movetogether` holds app.env, a copy of the Apple signing key, the public recovery certificate and the FPM configuration. Keep secrets readable only by root and the service account. Never print these files. APP_KEY is unique to production. Debug is off. Daily Laravel logs retain 14 rotations. Cron runs the scheduler each minute for the hourly Apple revocation retry. The scheduler also prunes expired Sanctum hashes daily.
- MariaDB uses the local socket and Unix identity movetogether, with only SELECT, INSERT, UPDATE and DELETE on its own database. The connection sets UTC independently of the server time zone. The service has no schema grants during normal operation. No development data, fixture CLI, test users or browser authentication helpers are deployed.
- Development shortcuts including `npm run phone` continue to target the Mac. Use `bash tools/verify-ios.sh production` for a disposable signed release build check. This does not install or upload the app. Before a production archive, build the client with `VITE_API_BASE_URL=https://movetogether.axeyx.com/api/v1 npm run build` in frontend, then run `npx cap sync ios` and archive Release. Inspect the archive for the expected endpoint and absence of local settings. Keychain access is scoped to the API origin. Verify sign-in on an approved device separately.

## Release and rollback

1. Run `./dev verify`, `node ops/pi/check-panel.mjs` and `bash ops/pi/package.sh` on the Mac. Inspect the file list and compare the SHA-256 digest of `.local/move-release.tgz` after SSH transfer. The allowlist packages the locked production dependencies, application code, migrations and front controller only.
2. On the Pi check disk space, run `sudo move-check`, then `sudo move-backup`. Record the current symlink and preserve the site configuration. Extract to a new root-owned directory under releases, group movetogether, with directories 0750 and files 0640. Link .env to /etc/movetogether/app.env and storage to ../../storage. Temporarily grant the app user write access to the new bootstrap/cache for `php8.4 artisan package:discover` as movetogether, then restore root ownership. Verify PHP compatibility, environment and migration status there.
3. Review migration SQL before applying. For the initial empty schema the account temporarily received CREATE, ALTER, DROP, INDEX and REFERENCES on its database. Revoke temporary grants even on failure. Never reset or seed production. Require approval before destructive or incompatible changes.
4. For compatible releases create a temporary symlink in the same parent and atomically rename with `mv -T` over current. Restart only movetogether.service to clear OPcache. Re-run move-check, verify unauthorized /api/v1/me returns 401 and compare existing site responses. Validate any Caddy changes as caddy before a graceful reload.
5. On failure point current back at the previous compatible release and restart only movetogether. For the first release there is no predecessor. Withdraw its site file from the Caddy import directory, restore the monitoring site file, HTML and maintenance script from the private originals under /root/move-initial after comparing intervening edits. Remove the app cron file from cron.d and stop only movetogether. Validate Caddy and reload. Preserve all databases and backup files. No automatic schema reversal. Recheck all sites, active CrowdSec decisions and firewall coverage. The files in ops/pi are the first deployment templates, not an unattended installer.

## V1 on-server backups

Root runs move-backup at 03:17 Pi local time and before server maintenance. A consistent MariaDB dump is compressed and encrypted with OpenSSL CMS AES-256-GCM using the Mac-generated RSA public certificate. Successful runs retain seven days of encrypted files in /var/backups/movetogether on the Pi SSD. Cron logs failures locally. This does not cover loss of the Pi. The owner accepted this on-server policy for V1.

The owner Mac holds the private recovery key, certificate, encrypted initial app configuration and empty first backup under `~/Library/Application Support/FitnessJournal/Recovery/`. Keep a second private copy of the key under separate custody before relying on recovery. Preserve the Apple key separately. Back up the encrypted configuration again after changes. Never put the recovery key on the server or in Git.

Run `bash ops/pi/test-restore.sh` on the Mac to rehearse the initial empty snapshot in a temporary MariaDB process with networking disabled. For future recovery, verify the source and integrity of the selected file. Decrypt into a private workspace, verify the authentication tag and compressed stream before importing into a new isolated database. Keep network access, schedules and Apple requests disabled. Reconcile accounts and records erased since the snapshot, invalidate old tokens, invitations and challenges, then verify migration state, row counts and `progression:rebuild --check`. Block cutover if deletions cannot be established. Only the initial empty snapshot has been tested. Additional drills are outside the V1 launch checklist. Require explicit approval for production replacement.

## Initial evidence · 19 December 2026

All 13 migrations applied to a new database. Initial users, activities, groups and tokens were zero. The first encrypted snapshot restored on the Mac. Caddy served HTTPS health and denied unauthenticated account access. The live monitoring endpoint returned 401 anonymously. A separate loopback Caddy instance with temporary credentials returned 403 for guest and 200 for administrator. Synthetic browser and database tests verified report removal. No real reports or credentials were used for those tests. The eight pre-existing sites retained their baseline response codes. CrowdSec journal acquisition advanced, the firewall bouncer was polling and its local coverage check passed. A live firewall block and a disruptive production failover were not attempted.

Verification included `./dev verify` (46 backend tests, 16 client tests, lint, type checks, production package isolation and both Chromium journeys), the dashboard fixture, backup decryption and isolated import, a Debug compile and `bash tools/verify-ios.sh production`. The latter verifies code signing, the Apple entitlement and the production URL. The existing iPad orientation warning remains open in M7. No physical device installation or App Store submission was performed during deployment.

## Public site and consent release

Approved and activated on 19 December 2026. The initial consent rollout used `releases/20261219-consent` with static pages at `/var/www/movetogether.axeyx.com`. Transfer digests matched locally and remotely.

- API SHA-256 `72fd0196a10faccb8920fdf5a4830aa2b277d2667ef9bc9a33eb62f3a7416e15`
- Site archive SHA-256 `8b93a8b9aa7d71bb8b633a6987b91e6753ba75223a4928d2bf5e73dc403d4398`
- Preflight, encrypted backup, loopback route rehearsal and full Caddy validation passed. Fixed the rehearsal hostname substitution to preserve the web root. Reviewed additive migration 14. Granted table-specific ALTER only for the migration and verified revocation. No account was pre-approved. Switched the API symlink, restarted only movetogether and gracefully reloaded Caddy.
- Verified all eight public files byte for byte, health 200, anonymous account and queue 401, unknown route 404 and unchanged responses from eight other sites. Firewall snapshot checked 15,154 active ban values with zero missing or short-lived entries. Service, database, report refresh and backup checks passed after release.
- Previous API is `releases/initial` and original vhost is `/root/move-20261219-consent/original.conf`. Keep the additive migration. The old backend lacks consent enforcement. If rollback becomes necessary, block journal writes until the consent guard is available, and preserve access to the current notice. Reconcile withdrawals as well as deletions before restoring data.
- The signed production-connected iPhone build 1.0 (1) was installed and launched. It preserves the bundle ID. Older clients cannot complete first-time confirmation. No live grant or withdrawal was automated.

### Mandatory consent update · 19 December 2026

The current release is `releases/20261219-consent-gate`. The previous release is `releases/20261219-consent`. Package SHA-256 `ee65bddde204023279dde7bb2dc8ba3cfd189fde1de62653f99948fbee0a5652` matched before activation. Backup and preflight passed. Verified the added route middleware, identical migrations and dependency lock, then restarted only Move Together. Caddy and the website stayed unchanged. HTTPS health returned 200. Anonymous account and moderation calls returned 401. The guarded iPhone build was installed and launched on the paired phone. No live choices were submitted by automation.

## Future site changes

Local preview requires Caddy 2.11 and Playwright. Run `python3 tools/preview-site.py`, then `node tools/check-site.mjs` in a second terminal. The loopback preview replaces FastCGI with a 503 and disables request logging. It does not use server credentials or change the live Caddy configuration.

**Before a new publication** Review [privacy decisions](privacy.md), approve the specific changes and effective dates, rerun tests and confirm the app and notice agree. Keep the clean paths on the API hostname.

1. Treat API updates and site publication as separate changes. Follow the existing release procedure above. Inspect any migrations before applying them. Verify both scheduled commands after updates.
2. Stage the eight files in `website/` in a new root-owned directory readable by Caddy. Check the file list and Lucide license. Keep originals and the previous site config outside the web root and Caddy imports. Use an atomic switch to `/var/www/movetogether.axeyx.com`. Do not publish the checkout.
3. Compare the live vhost with `ops/pi/movetogether.caddy`. Preserve API routing, logging filters, shared headers, rate limits and CrowdSec. Rehearse with `ops/pi/check-routes.py` from a private staging directory containing the site config and monitor route. Validate the entire Caddy configuration as caddy before a graceful reload. Never rerun the initial provisioning script on a live site.
4. Check all four pages over HTTPS without authentication, their assets and the policy and support links from a signed iPhone. Check an unknown URL returns 404, health returns 200, anonymous account and report queue requests return 401 and existing sites and maintenance checks remain healthy. On failure restore the previous vhost and web directory, validate, reload and repeat checks.

## Apple session checks and notice correction · 20 December 2026

The owner approved the corrected privacy notice and production API deployment. Only the notice changed on the website. Both local HTTPS and public HTTPS matched SHA-256 `42e6d321f96a708bbfd0c4bb2b20f5595277f63d47cefc3ecca6803b0d6bbb94`. The previous file is in /root/move-privacy-20261220/previous.html. The correction clarifies locked account options without changing consent purposes or the notice version.

API archive SHA-256 `49d112cf18f5e957aa7b774899bedf3aa27b65415264f19db5981bf9725b9717` matched on the Pi. After an encrypted backup, migration comparison, consent route and scheduler checks, switched from releases/20261219-consent-gate to releases/20261220-apple. Restarted only movetogether. No migrations or shared service changes. Roll back using the previous release as described above.

After activation, move-check passed, public health returned ok and anonymous DELETE /api/v1/auth/sessions returned 401. Caddy, CrowdSec and its firewall bouncer remained active. The existing scheduler lists apple:check-sessions at 02:15 UTC daily. Check the aggregate apple.sessions event after its first run. Avoid an additional manual Apple check on the same day. See [TestFlight checks](apple.md#testflight-credential-checks) for native verification.

## Activity location removal · 20 December 2026

Activated `releases/20261220-no-location` after an encrypted backup. API SHA-256 `4b5378a09eed0502e1cd6bd716bea2f9dd982fa91346ea4fbe7f6c818afb4b8f` matched on the Pi. Paused only movetogether for migration 15 and the switch. Verified zero stored activity location fields, retired unlocks or cached cards and zero progression differences. Public health returned 200 and anonymous account access returned 401. Shared site responses and firewall checks passed.

The previous release `releases/20261220-apple` expects deleted city data. Use a forward fix and keep the cleanup when restoring older snapshots. Pre-migration encrypted backups expire under the seven-day policy.

The API now requires the December 20 consent version. The website and installed clients were outside this deployment. Complete the coordinated 13+ rollout under M10 before distribution.

## Journal and website release

On 20 December 2026, deployed `releases/20261220-journal` and exchanged the static website directories after encrypted backups. Verified SHA-256 on the Pi for the API (`75302413c2d153788a2b94f5126d9da2191be411bd8b3b215031c48bb689c417`) and site (`281d2efc3a69d7d548bb3b04605ef7c7d77523e1173f1b3bfb5c16a7c2687dab`).

Restarted MariaDB during the app pause. Migrations 16 and 17 removed activity notes and time zones and normalized genres and exercises, using Other for unmatched labels. Confirmed unchanged account, membership, activity, exercise and set counts, valid catalogue values, no remaining temporary ALTER grant and zero progression differences. Use a forward fix because the previous API expects the removed columns. Older encrypted snapshots expire under the seven-day policy.

All eight public files matched local bytes over HTTPS. Health returned 200, anonymous account access 401 and an unknown page 404. Shared sites and firewall snapshot checks passed. Install and test the matching iPhone build separately before distribution.
