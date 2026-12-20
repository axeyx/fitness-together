# Move Together

The app supports private groups, independent activities, weekly challenges and group progression on Laravel and React/Capacitor. From Journey, open Ranking to compare total effort this week or since joining. Every activity still earns 50 group XP. Timeline shows events in server creation order. Collection separates milestones and repeatable tiers, with dots for unread unlocks. Statistics uses the dates of the workouts. See [the scoring and reporting rules](docs/activities.md).

Owners can open Invite directly on Journey. The app uses the Lucide Footprints icon under the [Lucide license](frontend/public/lucide-license.txt).

Use Activity → Log activity → Hiking to enter duration, distance and optional elevation gain. Statistics → Hiking includes distance, longest hike, average speed and elevation gain for the group or yourself. Collection includes High Ground, Trail Mates, Hiking distance and Total ascent.

## Privacy and safety

After Apple sign-in on iOS 26 or later, share a 13+ age range with Apple’s system prompt, confirm age and terms and separately consent to fitness sharing. Returning users skip completed choices for the current notice. Older iOS versions cannot complete the check. Loopback browser tests use the checkbox without Apple. Until confirmed, only the consent screen, public links and collapsed Account options for export, account deletion and sign-out are available. Run `node tools/check-consent.mjs` after the browser build to test startup and failure cases with synthetic responses. In Privacy, Withdraw fitness consent erases all activities, leaves the group and keeps your account. Resume journal requests fresh fitness consent. Export first if you need a copy. Account deletion remains separate.

Use Settings → Report group, the member menu or activity details for reports. Blocking leaves the group. Run `./dev reports` for pending local reports or `php artisan reports:list` in a configured backend. Reports stay on the server. See [privacy](https://movetogether.axeyx.com/privacy), [support](https://movetogether.axeyx.com/support) and [operator notes](docs/privacy.md). Migrate existing development databases before using this version. The test commands migrate only their verified test target.

## Website preview

With Caddy 2 on the PATH, run `python3 tools/preview-site.py` and open [the local website](http://127.0.0.1:19843/). Run `node tools/check-site.mjs` in another terminal after setting up Playwright. The preview uses the website route rules with the API disabled. Stop with Control-C. See [audit and release limits](docs/audit.md) before publishing.

## Production

See [Raspberry Pi operations and recovery](docs/deployment.md) for the production API, administrator report queue, maintenance checks and rollback. Local development commands continue to use separate data.

## Chrome only

Run `npm run chrome` to open Alex and Emma with the local browser servers. Existing data stays in place. Use `FJ_CHROME=1 ./dev verify` for the isolated Google Chrome test suite. No phone or Apple login is needed.

The Chrome walkthrough checks timeline pagination, personal and group statistics, the sport picker, full-screen form, save confirmation and level-up confetti, including the reduced-motion fallback. The local action log records `group.journey`, `journal.statistics`, `activity.picker`, `activity.confirmation` and `group.level-up` without workout details. Inspect the fixture previews in `.local/Timeline.png`, `.local/Statistics.png`, `.local/PersonalGym.png`, `.local/Overview.png`, `.local/Sports.png`, `.local/RunForm.png`, `.local/Celebration.png`, `.local/LevelUp.png` (dark mode with reduced motion), `.local/Activity.png` and `.local/Awards.png`.

## Quick start on the configured Mac

Run from the repository root with the iPhone connected, unlocked and on the same trusted Wi-Fi. These shortcuts reuse the [original Mac’s private helpers](docs/apple.md). They require the existing shared device setup.

**`npm run fresh` erases both local databases and their private storage**, including development accounts, sessions, groups and workouts. It restores five ungrouped fictional users in each database, restarts the services, installs and launches the signed Debug app and opens Alex and Emma in separate Chrome sessions. Sign in with Apple again on the phone. Signing keys, configuration and diagnostic logs are preserved.

| Shortcut | What it does |
| --- | --- |
| `npm run reset` | Stop the managed sessions and services and perform the same destructive reset. Leave services stopped. |
| `npm run backend` | Restart the browser API, Vite and the two-hour private HTTPS API without erasing data. |
| `npm run phone` | Rebuild, sign, install and launch on the configured iPhone. Use this to retry after unlocking. |
| `npm run chrome` | Replace the managed Alex and Emma windows with fresh 30-minute sessions. Starts the browser servers if stopped. |
| `npm run stop` | Close the managed pair and stop both development services and Vite. |

For a normal restart that keeps data, run `npm run backend && npm run phone && npm run chrome`. Finish automated verification before a reset. After a Wi-Fi address change, restart the backend before rebuilding the phone app.

## Start locally on macOS

Use Node 26 with npm 11, PHP 8.6 CLI with PDO MySQL and OpenSSL, Composer 2 and a running MariaDB server. These are the versions used for development. The local MariaDB socket account must be able to create databases and users. The server must also accept loopback connections at port 3306. Xcode is only needed for native work.

```sh
./dev setup
./dev start
./dev open alex emma
```

On a fresh checkout, setup installs locked dependencies, Chromium, and two randomly named local MariaDB databases with separate accounts. It saves local credentials and private storage under ignored `.local/sandbox` and `.local/test` directories. Keep these files private and retain them across setup runs. Stop servers before rerunning setup. Migrations run on each setup. No production or Apple credentials are needed.

On the original Mac, the iPhone and browser accounts now share persistent development data. The ignored `.local/sandbox/config.json` contains only `{"sharedDevice":true}`. The launcher reads the local device database settings from the owner’s Library directory. Only the HTTPS service receives Apple signing configuration. Automated tests retain a separate database and private storage directory. Sandbox reset commands refuse this shared configuration.

Run `./dev open --chrome alex emma` after `./dev start` for two independent Google Chrome sessions. For the phone, start the [local HTTPS service](docs/apple.md). Sign in with Apple, create a group, and issue one single-use code for Alex. After he joins, issue a new code for Emma.

The interactive sandbox uses [the browser client](http://127.0.0.1:18752) and [the health endpoint](http://127.0.0.1:18751/api/v1/health). A regular browser opens signed out. The launcher accepts alex, emma, lucas, sophia, noah and signed-out. New accounts start without a group. Open Privacy to edit your display name. Closing the launcher revokes its sessions. Tokens expire after 30 minutes. Use the launcher again for a new session.

| Command | Purpose |
| --- | --- |
| `./dev stop` | Stop the sandbox servers and revoke sandbox browser tokens. |
| `./dev reset sandbox empty` | After stopping, erase **only the disposable sandbox database and private storage** and recreate the five fictional users. |
| `./dev reset sandbox members` | Same destructive sandbox reset after stopping. Alex owns Sunday crew with Emma and Lucas. Sophia owns Hill walkers. Noah has no group. |
| `./dev reset sandbox populated` | Same destructive sandbox reset after stopping, with existing memberships and 12 activities across four sports and all gym modes. |
| `./dev check` | Run Pint, Laravel tests, ESLint, TypeScript and Vitest. Add a PHPUnit filter such as `./dev check test_verified_identity`. |
| `./dev verify` | Run checks, rebuild the web client, reset the isolated test database and private storage, inspect a production API package, then run Chromium on 18761/18762 and stop its servers. |

For a two-person walkthrough, have Alex create a group, then open Settings → Invitations and create an invitation. Copy the code into Emma’s Join form. Watch Emma appear in Alex’s member list, then leave as Alex and watch Emma become owner in Settings. Visible screens refresh about every four seconds and on return to the app. **Create new invitation** immediately replaces an unused code. Codes are single-use and expire after 48 hours. Only one can be active per group.

For a second mobile check with a 24-hour locale, install WebKit once with `tools/node_modules/.bin/playwright install webkit` and run `FJ_WEBKIT=1 ./dev verify`. Run one verification at a time. Reproduce browser failures with `./dev verify`. Inspect ignored `.local/test/*.log` and local fixture screenshots. The interactive sandbox can remain open during verification. The local helper uses short-lived Sanctum tokens inside the launcher process. There is no test sign-in endpoint.

## Testing activities

Setup migrates the configured local databases. To preserve your existing sandbox, run setup with the servers stopped. Populated resets are available only in standalone disposable sandboxes. Open Alex and Emma, choose Activity, log a workout as Alex and open it as Emma. Only Alex can see the effort score or edit the entry. Finished at defaults to Now when you save. Tap **Change time** to pick a local date and time. You can log an earlier workout immediately after joining.

For separately configured environments run `php artisan migrate` from backend. For gym workouts, tap **Add exercise**, type part of a name such as `press dumb` and select a match. Choose a tracking mode and enter your sets. Choose Other if the exercise or dance genre is missing. See [activity limits and contributions](docs/activities.md).

## Checking group XP

Run `./dev xp check` to check activity XP, quests, achievements and the cached group summary without changing data. A nonzero exit indicates drift or a command error. After checking the target, use `./dev xp rebuild` to rebuild group progression. It preserves workouts, members and saved quest targets. Repeat the check to confirm zero differences. See the [progression rules and recovery procedure](docs/activities.md#group-xp-and-levels).

For a Chrome walkthrough, start a new group with Alex and Emma. Log one gym workout each on the same local day this week. Journey should move from level 1 at 0 XP to level 3 at 400 XP, then 550 XP with Better Together. Both members contribute 50 XP. Change a load and verify that XP stays constant. Removing one should reverse its 50 XP and the 100 XP Better Together bonus.

## Reviewing browser tests

Each new `./dev open` run logs fixture actions in `.local/sandbox/actions.jsonl`. Use `tail -f .local/sandbox/actions.jsonl` to follow an active session. Filter by run ID to separate concurrent launchers. Each authenticated API call records UTC time, fixture, operation, HTTP status or network failure and elapsed milliseconds. Browser errors and crashes are recorded without their messages. Local-only clicks and form edits are not recorded. No request or response content is captured.

`./dev verify` uses `.local/test/actions.jsonl` separately. Each file rotates at 1 MiB with one previous file retained as `.1`. Traces survive database resets. Browser validation that blocks a submission before the API receives it is recorded as `activity.invalid-time` or `activity.invalid-field` without field values.

## Native iOS

On iOS, UIKit provides a system `UITabBarController` and a Journey settings button. The system supplies Liquid Glass on iOS 26 and later. The four tabs share one Capacitor view and React session. Browsers use translucent web controls. On a device, check that only one tab bar appears, it hides for the sport picker and form, and it returns after cancel or save. Check the keyboard, safe areas and haptics when switching tabs and saving.

Read the [Apple setup and test guide](docs/apple.md). To compile the shell without an account or running a simulator, use the following after setup.

```sh
cd frontend
npm run build
npx cap sync ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -destination 'generic/platform=iOS Simulator' -derivedDataPath ../.local/xcode build
```

For native sign-in, set `VITE_API_BASE_URL` to an HTTPS address ending in `/api/v1` before rebuilding. Vite settings ship in the client. Never put secrets there. A build without an API address displays a setup notice.

See [API and isolation notes](docs/api.md) and [the delivery plan](PLAN.md). M7 covers app release essentials. Raspberry Pi deployment, production database setup and recovery belong to M8 and require explicit owner approval before work starts. This checkout is for development.
