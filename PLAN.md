# Move Together — V1 delivery plan

[AGENTS.md](AGENTS.md) governs scope. Follow §17 in order. Each numbered milestone delivers a usable slice through the API and client. Check a box only after verifying it. **M1 acceptance checks passed, including returning Apple sign-in on a physical iPhone.** See [Apple setup](docs/apple.md).

The first product checkpoint is two people recording the same gym visit with independent sets and loads (M4). Demonstrate it before polishing Collection. M7 covers app release essentials. M8 covers the approved Raspberry Pi deployment and on-server backups. M9–M14 cover V1 validation through public release.

## Local readiness · 13 December 2026

The initial inspection is updated here with M1 local verification. No remote host or production services were changed.

| Area | Observed | Action and timing |
| --- | --- | --- |
| Repository | Git 2.56.0, main with origin configured | Verify upstream state before first push. |
| Host | Apple silicon, macOS 27.2.1, Homebrew, about 22 GiB free | Monitor space for Xcode components, builds, databases and test fixtures. |
| Web | Node 26.13.0 and npm 11.20.0 via Herd | Locked web and browser tooling installed and tested. |
| API | PHP CLI 8.6.0, Composer 2.11.3 using the same PHP. PDO MySQL, mbstring, XML, OpenSSL, fileinfo and intl present | Verify Composer platform requirements after resolution. |
| Database | Homebrew MariaDB 12.3.4 running on 127.0.0.1:3306. Local query verified InnoDB and utf8mb4 defaults | Separate sandbox and test accounts, databases and private storage paths verified. |
| Native | Xcode 27.2, iOS SDK and simulator runtimes 27.2, Swift 6.4.2. First-launch check passed (exit 0) | Simulator compilation and physical iPhone launch passed. |
| Signing and devices | Selected development team locally. App ID com.axeyx.fitnessjournal and Sign in with Apple entitlement configured in Xcode | Automatic provisioning passed. Server credentials, a device-accessible HTTPS API and physical iPhone verification remain open. |
| Other tools | No local CocoaPods or Caddy on PATH | Choose native dependency tooling after verifying Capacitor and plugin requirements. Install CocoaPods only if required. Caddy belongs on the existing Pi. Pi services, SSD, hostname and backup target remain unverified. |

## Delivery rules

- Optimize for a short edit and test cycle. Use focused tests and local browser sessions while iterating. Run the milestone checks below before marking the work complete. Continue browser and API work while device checks are pending.
- Keep credentials, authorization, privacy, data integrity and test isolation protected at every milestone. Keep M7 and M8 as the original records for release and hosting risks. Link evidence from M9–M14 back to those checks.
- Keep one repository with a concise README, `frontend/` for React, strict TypeScript, Vite, Tailwind and Capacitor iOS, `backend/` for Laravel REST and MariaDB, and `docs/` for decisions, API, privacy and operations. Use Lucide and Recharts where needed. Commit lockfiles.
- Use Laravel Form Requests, policies, scoped queries, API Resources and focused services. Keep business rules server-side. Use a typed client for `/api/v1` with an environment-configured base URL. Add endpoints with their screens. Avoid generic repositories, infrastructure services and speculative frameworks.
- At each slice, ship related migrations, constraints, indexes, explicit deletion behavior, documentation and tests together. Never commit environment files, private keys or credentials. Use deterministic fixtures only in isolated local development and tests.
- At milestone completion, run relevant Laravel unit/feature tests, MariaDB integration tests, focused client tests, lint, strict type checks and builds. Exercise changed native paths. Record commands, results, skipped checks and reasons. Use separate database connections for races. Keep test resets isolated from development and production.
- Check every private endpoint including nested resources for unauthenticated, wrong-owner, former-member and cross-group access. Validate unknown fields, pagination, limits and stale writes. Never trust client ownership, group assignment, roles, rank, scores or rewards.
- Stay within V1. Only group progression, five sports and four tabs. No runtime AI, tracking SDKs, public rankings, public discovery, chat, reactions, notifications, unlock engine, rich recaps, payments, GPS, health integrations, Android or offline sync. Stable group emblem keys and ordinary activity registries suffice for future changes. Use Move Together and the Footprints icon.

## Local workflow to deliver in M1

On 14 December the original Mac switched to one persistent development database for the iPhone and interactive browsers. Use `./dev open --chrome alex emma` for installed Chrome. Ordinary sandbox scenario resets are disabled in this mode. The owner-requested `npm run fresh` reset clears the shared development and separate automated test databases and private storage, restores the fixtures, restarts services, installs on iPhone and opens Chrome. See [individual shortcuts](README.md#quick-start-on-the-configured-mac) for non-destructive restarts. The automated test database and private storage remain disposable and isolated.

These commands run from the repository root. See [README](README.md) for prerequisites and usage. M1 provides the empty scenario with five accounts. Additional scenarios arrive with their milestones.

| Command | Expected result |
| --- | --- |
| `./dev setup` | Check prerequisites, install locked dependencies and browser binaries, prepare ignored local configuration, verify isolated database and private storage targets, migrate and seed disposable data. Safe to repeat without clearing work. |
| `./dev start` | Start loopback API and Vite, wait for readiness and print local URLs. Report occupied ports without stopping unrelated services. |
| `./dev open alex emma` | Open separate interactive browser contexts, each authenticated as the named fixture. Support one or more names and a signed-out view. Keep the launcher alive for session cleanup. |
| `./dev reset sandbox empty` | Check the selected disposable target, clear only its data and test files, and recreate the named scenario. Never reset ordinary development or production. |
| `./dev check` | Run fast backend and frontend tests, lint and strict type checks. Support a focused test filter. |
| `./dev verify` | Run fast checks, MariaDB integration and race tests, mobile browser flows, production web build and release isolation checks on disposable resources. Start and stop test servers automatically. Report native checks separately. |
| `./dev stop` | Revoke launcher sessions and stop only processes started by the local workflow. |

### Fixture coverage

Start with fictional accounts in M1. Add each scenario with its milestone. Use the same factories for manual exploration and automated tests, with separate storage. Resetting the same scenario should reproduce the same starting state.

| Scenario | First available | What to exercise |
| --- | --- | --- |
| `empty` | M1 | Signed-out state, new accounts, expired sessions and the restricted no-group screen. |
| `members` | M2 | Alex owns a group with Emma and Lucas. Sophia belongs to another group. Noah has no group. Check invitation, departure and access boundaries. |
| `populated` | M3–M6.5 | Three members with four independent entries each. Assert tied effort since joining, then log, edit, retry and delete while another member watches. |
| `boundaries` | M5–M6 | Fixed local dates around DST and week rollover, missing weeks, tier crossings, differing measurements and known expected totals before and after corrections. |
| `lifecycle` | M7 | Former membership, blocked interaction, export, deletion and rebuild. Verify aliases disappear on deletion and unrelated records survive. |

## M1 — Foundation and native sessions

**Depends on** the checkout and local tools. Deliver the browser workflow after basic API authentication and before waiting on signing. Track live Apple setup separately. M2–M6 can proceed once local sessions and authorization work.

### Implementation

- [x] **1.1** Create the repository layout, ignored local configuration, README setup steps and separate development/test databases. Pin compatible dependencies. Verify a fresh Laravel migration and minimal non-sensitive health response from the client.
- [x] **1.2** Build the iOS shell with Journey as default, Activity, Statistics and Collection. Put settings in the Journey header. Support safe areas, accessible labels and touch targets, system appearance, reduced motion and keyboard-safe forms. Define loading, empty, retry, offline and expired-session states.
- [x] **1.3** Establish consistent REST errors, validation, authorization, restricted CORS, rate limits and log redaction. Verify native Apple and Keychain integrations against the installed Capacitor version before selecting plugins. Document the compatibility evidence.
- [x] **1.4** Issue Sanctum bearer tokens, store only in native Keychain-backed storage, restore sessions and revoke on logout. Clear private client state. Keep tokens out of URLs, logs and WebView storage.
- [x] **1.5** Implement the local commands above with separate sandbox and test database users, private storage paths and process ownership checks. Add factories for the five fictional identities. Never require production secrets or an Apple account for local checks.
- [x] **1.6** Add the development-only CLI and interactive Playwright launcher per AGENTS.md §16. Bind short-lived tokens to isolated in-memory sessions, restrict delivery to the local API and preserve normal logout and expiry. Reject arbitrary user IDs and external destinations.
- [x] **1.7** Implement native Apple-only sign-in. Bind a single-use nonce, verify signature, issuer, audience, expiry and nonce server-side, handle authorization code and protect revocation material. Identify by verified Apple subject. Request no Apple name or email. Let users choose and edit their display name after consent.
- [x] **1.8** Add focused Laravel policy tests, real bearer-token integration tests, Apple verification fixtures, frontend tests and a mobile browser smoke test. Use isolated test keys and fake only the external Apple responses. Document how to reproduce a failure without logging secrets.
- [x] **1.9** Exclude fixture tools from release packaging and automate production-mode checks of API routes, deployment contents and built web assets. Extend these checks to the packaged iOS app in M7.
- [x] **1.10** Configure the team, explicit bundle ID and automatic development provisioning. Verify the signed Debug app and embedded profile both include Sign in with Apple. Physical device acceptance is tracked below. Verify release signing again in M7.

### Acceptance and tests

- [x] **Accept locally** From a clean checkout without Apple credentials, run setup, start, open two users, check, verify and stop. Confirm independent API identities. Logging one out leaves the other signed in. Without a group only create/join, Privacy and sign-out are reachable.
- [x] **Test isolation** Run setup twice. Verify reset and session issuance refuse unsafe targets using simulated configuration. Confirm resets cannot affect the other sandbox, ordinary data or private storage. Run the full suite twice with identical results. Check that release artifacts contain no fixture login path and protected endpoints still require authentication.
- [x] **Accept on device** First and returning Apple sign-ins resolve to one account. Logout invalidates the token. Record device results separately from fixture results.
- [x] **Test locally** Run clean setup, migrations and API checks. Exercise invalid claims, replay, forged subject, missing email/name, expired and revoked sessions, API failures and logout.
- [x] **Test native** Repeat launch with a configured API. Verify real-device Apple login and Keychain persistence across restarts when provisioned.

**Evidence, 13 December 2026.** Setup ran twice, interactive Alex and Emma sessions opened, and the sandbox reset completed. Two consecutive verification runs passed with six Laravel tests, five client tests, Chromium logout isolation and release package checks. The simulator target builds. The first unsigned simulator launch reached a session error. The subsequent simulator session stalled while a separate Calendar launch watchdog incident was reported. The simulator was shut down. The generic iOS Debug build passed strict code signature verification. The explicit profile covers one known iPhone and expires on 13 December 2027. The signed Debug build (1.0, build 1) launched on a physical iPhone 13 Pro Max running iOS 27.2. The device reached the separate local HTTPS API, completed the Apple challenge and code exchange, and created one named account and one Sanctum session. Two subsequent launches restored the original Keychain session and returned HTTP 200 on the authenticated account endpoint. Device logout returned HTTP 204 and removed the original token. Repeat Apple sign-in returned HTTP 200 and issued one fresh session for the original account. An unsigned Release build excluded the debug-only certificate anchor and device API address.

## M2 — Onboarding and private groups

**Depends on** M1 local authenticated identity, session handling and MariaDB.

### Implementation

- [x] **2.1** Add groups, membership intervals and hashed invitations. Keep a nullable current group on each user. Enforce one open interval per user in MariaDB, for example with a unique generated user ID that is NULL for closed intervals. Allow many users per group. Lock affected rows consistently and update both representations together.
- [x] **2.2** Offer create or join. Initialize the group IANA zone from the creator's device. Support a one-person group. Provide owner editing of name and bundled, accessible starter emblems using validated stable keys, all available from level 1. Reject arbitrary artwork, URLs and colors.
- [x] **2.3** Add owner-managed opaque expiring codes, copy/share, single-action replacement, redemption and revocation. Refresh membership and invitation state automatically while visible. Check validity, membership and archive status inside the transaction. Rate-limit attempts. Document code lifetime and use policy.
- [x] **2.4** On leave, close membership, transfer ownership to the longest-serving remaining member with stable ID tie-break, or archive an empty group. Clear cached data. Enforce the create/join, Privacy and logout allowlist on both sides. Place export and account deletion inside Privacy in M7.
- [x] **2.5** Preserve group contributions under one stable randomly selected local nickname per former membership, unique within the group, such as Tired Runner, and a bundled skull with a Former member label. Reuse this attribution everywhere in group history. Hide profile links. Defer attribution on return.

### Acceptance and tests

- [x] **Accept** A creates a group and chooses an emblem, B joins privately. Only authorized owners manage identity and invitations. Leave immediately blocks journal routes, including deep links. Rejoining never transfers history. Archived groups stay closed.
- [x] **Test** Race create/join, two invitations for one user, redemption/revocation and simultaneous departures. Check direct constraint violations, expired, used and stale codes, owner ties, last departure, forbidden edits, invalid catalogue keys and no-group navigation.

**Evidence, 13 December 2026.** `./dev verify` passed with 12 Laravel tests (196 assertions), seven client tests, concurrent MariaDB workers, release isolation checks and a two-user mobile Chromium journey. Alex created and edited a group, revoked a code and invited Emma. Emma joined, restored her session and inherited ownership when Alex left. A direct Activity URL after leaving returned Alex to onboarding. The last departure archived the group in database tests. The generic iOS Debug build and strict signature verification passed. Native sharing and the two-account device walkthrough remain on the [device checklist](docs/apple.md). Historical attribution is tested on membership periods. Activity and Journey screens must apply it when their data arrives in M3 and M6.

**M2 closeout, 14 December 2026.** The sandbox migration repaired the duplicate in Fire Club and left zero duplicate aliases. Tests cover simultaneous departures, seven departures by a returning member, stable past names and database uniqueness within each group. `./dev verify` passed with 13 Laravel tests (243 assertions), seven client tests, browser invitation copying with a simulated clipboard, two-user onboarding, sanitized traces and package checks. Both the simulator and signed generic iOS Debug builds compiled and the device build passed strict signature verification. Physical testing is deferred to the [M2 device checklist](docs/apple.md#m2-device-checklist).

## M3 — Manual activity entry, details and private contributions

**Depends on** M2 membership periods and policies.

### Implementation

- [x] **3.1** Build paired backend and client registries for gym, walking, running and dancing. Add personal create/read/edit/delete and paginated history. Derive immutable owner and historical group, index both by start time, store UTC timestamps, integer seconds and per-user unique retry keys. Document numeric limits and reject conflicting key reuse.
- [x] **3.2** Deliver walking and running with integer meters, derived speed and run pace. Offer fixed dance genres and Other. Default optional finish time to now on save. Accept backdated and future timestamps independently of membership dates. Validate active access, positive measurements, field allowlists and upper bounds. Preserve exact values when rounding for display.
- [x] **3.3** Search the 897 bundled Free Exercise DB names locally and require a catalogue name or Other. Save it with the workout and let the owner correct it in place.
- [x] **3.4** Bundle fixed choices without remote search or media. Map unlisted values to Other and preserve modes, ordering and sets.
- [x] **3.5** Store ordered gym exercises and sets relationally. Add, remove and reorder both. Validate weighted, bodyweight, assisted and timed modes with appropriate integer reps/seconds and decimal kg. Allow zero added bodyweight load. Begin with empty performance fields.
- [x] **3.6** Open a detail view from Activity and reuse it from Journey in M6. Show authorized measurements and owner actions. Submit online and reuse the retry key after a timeout while the form is open. Do not persist incomplete entries.
- [x] **3.7** Display a private paginated Journey ranking by base group XP contributed since each active member joined. Include zero totals, handle ties before pagination and refresh on changes. Use 50 XP per activity from the central backend configuration. Keep bonuses and owner-only effort separate.
- [x] **3.8** Review §5 formulas and calculate effort server-side for display only in the owner's activity detail. Test rounding, minimums, all gym modes, edited inputs and forged scores. Verify scoring changes have no effect on XP, levels, quests, achievements or statistics.

### Acceptance and tests

- [x] **Accept** A member can log, consult and correct all four sports. New forms never copy old workouts. Retrying a submission creates one record. Leaving closes journal access.
- [x] **Test** Cover automatic list and detail updates, narrow mobile layouts, unknown fields, optional and explicit times, pre-join and future dates, stale membership IDs, numeric bounds, precision, unit conversions, all set modes, ordering, detail permissions, score fixtures and edit recalculation. Test blank and oversized names, renaming, independent workouts and rejection of obsolete IDs. Simulate a timeout after commit and verify a reopened form is empty.
- [x] **Test** Verify former-member note privacy and owner-only edits. Cover zero totals, mixed sports, ties across pages, retries, corrections, deletion, rejoining, cross-group denial and automatic rank updates. Reject unsupported fields and routes.

**M3 development evidence, 14 December 2026.** The migration ran on the sandbox and test databases. The sandbox was preserved. `./dev verify` passed both isolated Chromium workflows, schema recreation, release packaging, trace redaction, lint, type checks, tests and web build. The populated workflow recorded all four sports, simulated a lost response after commit, verified a single saved entry, corrected a run, verified group read access, deleted the entry and reordered exercises and sets. After adding endpoint and scoring boundary coverage, `./dev check` passed 22 PHP tests with 425 assertions and 10 client tests. Independent MariaDB workers verified simultaneous retries.

The development builds used `npm run build`, `npx cap sync ios`, generic simulator and device Debug targets via `xcodebuild`, and `codesign --verify --deep --strict`. Both builds and signature verification passed. The updated signed Debug build was subsequently installed and launched on the connected iPhone 13 Pro Max. The phone restored its authenticated session against the development API. Native keyboard and device-session behavior remain on the [M3 device checklist](docs/apple.md#m3-device-checklist). See [API limits and ranking](docs/activities.md). Journey chronology follows in M6.

**M2–M3 follow-up, 14 December 2026.** The updated verification passed 22 PHP tests with 429 assertions and 10 client tests. Two-user workflows passed in mobile Chromium (en-US) and WebKit (en-GB). They covered replacement and rejection of an old invitation, automatic member and ownership changes, automatic activity appearance and removal, a backdated 21:40 edit round trip, default finish time, and 320 px layouts.

**15 December 2026 scope update.** Each member logs independent activities. M3 initially derived contributions from current membership activity counts. M4 now reads the ledger. Automated verification with `FJ_CHROME=1 ./dev verify` passed 24 PHP tests (435 assertions), 10 client tests, lint, type checking, production build and package checks, and both Chrome journeys. Device verification for this revision remains in M7.

## M4 — Group XP and infinite levels

**Depends on** M3 independent activity IDs, membership history and the private ranking. Implement the base awards before bonuses.

### Implementation

- [x] **4.1** Create the group XP ledger with unique group, source type and source ID. Use the existing activity XP configuration. Backfill existing activities including permitted former contributions once.
- [x] **4.2** Reconcile each creation, correction and deletion under a group lock. Preserve original attribution. Replaying a write cannot add XP. Make the ranking sum the same base awards by current membership. Keep the aggregate separate from rank.
- [x] **4.3** Implement integer-safe level thresholds of `50 × L × (L − 1)`. Show level, lifetime XP and remaining XP on Journey. Consolidate multi-level celebrations and respect reduced motion.
- [x] **4.4** Add a repeatable rebuild command and a read-only comparison with stored totals. Trace outcomes without recording personal details.

### Acceptance and tests

- [x] **Accept** Two members log gym workouts with independent sets and loads. Both appear in Activity. Each contributes 50 XP and a new group reaches level 2 with 100 XP. Leaving removes a ranking row while preserving historical XP. Rejoining starts at zero contributed XP.
- [x] **Test** Race duplicate saves and rebuilds on MariaDB. Verify independent workouts at identical times, retry after lost response, corrections, deletion and stale membership denial. Compare rebuilt and incremental results.
- [x] **Test** Check zero, values around 100, 300, 600 and 1,000 XP, large jumps and inactivity. Exercise two-user Chrome flows and narrow layouts.

**M4 evidence, 15 December 2026.** The migration backfilled existing development entries. `./dev xp check` reported zero differences. `FJ_CHROME=1 ./dev verify` passed 27 PHP tests (537 assertions), 11 client tests, lint, type checks, production build and isolation checks. Tests exercised an incorrect source with an equal total, repeated repairs, simultaneous duplicate saves during a repair, historical corrections, level boundaries and consolidated announcements. In Chrome, Alex and Emma recorded separate gym workouts. Both saw 100 lifetime XP and a single level 2 announcement. The populated scenario checked retry, editing, deletion and narrow layouts. No physical device testing in this revision. See [ledger and rebuild details](docs/activities.md#group-xp-and-levels).

## M5 — Weekly quests, consistency and Collection · Finalized

**Finalized by the owner on 18 December 2026.**

**Depends on** M4 ledger and levels, M3 entries and M2 historical membership. Implement versioned rules in AGENTS.md §§9–10.

### Implementation

- [x] **5.1** Use group-local weeks from Monday to Monday. Generate fixed weekly snapshots from up to four full prior weeks, including empty weeks. Round the average up and clamp it to 1–14. Apply the deterministic sport tie-break and M6.5 secondary goal rotation. Fill missing weeks before corrections. Never change saved targets.
- [x] **5.2** Recalculate progress from independent records. Award 150 XP once per complete set. Calculate active weeks, current and longest runs. Avoid breaking a run during an unfinished week.
- [x] **5.3** Deliver 13 milestones including High Ground and Trail Mates for Hiking. Count distinct members by local day for Better Together, Side by Side and Stronger Together. Evaluate Everyone Counts after week close using historical membership. No same-day assumption about who trained together.
- [x] **5.4** Implement infinite tiers for gym count, walking, running and hiking distance, hiking ascent, dancing duration and active weeks. Use integer base units, stable keys, tier 0 for unique awards and generate reached tiers plus the next tier only. Grant 100 XP per unique unlock and 50 per infinite tier.
- [x] **5.5** Show progress, next thresholds and unlock dates in Collection. Show quests and consistency on Journey. Reconcile changed dates, dependent weeks, tiers, XP and levels. Include bonuses in the rebuild and exclude them from member rankings.

### Acceptance and tests

- [x] **Accept** A new group gets an attainable target. One record can advance both quests. Two distinct members active on the same local day qualify for Better Together. Multiple activities from one person cannot qualify alone. Group bonuses never alter ranking.
- [x] **Test** Exercise every definition, one-person groups, same-member rejoining, DST, Monday boundaries, incomplete creation weeks, empty weeks, backdating, leap years, seasonal changes, ties, multiple tiers and concurrent evaluations. Verify deletion and rebuild parity.

**M5 evidence, 15 December 2026.** `FJ_CHROME=1 ./dev verify` passed 32 PHP tests with 639 assertions, 12 frontend tests, lint, type checks, production build, package isolation and both Chrome journeys. Alex and Emma reached 550 group XP while each contributed 50 activity XP. The populated walkthrough opened completed weeks and all 17 Collection cards, expanded running tiers and checked narrow layouts. Calendar fixtures in GoalRulesTest and GoalsTest cover DST, year boundaries, historical corrections, eligibility and multiple tiers. The local development ledger matched the rebuild with seven existing records. Signed device checks remain in M7.

## M6 — Journey, monthly chapters and statistics

**Depends on** M3 exact measurements, M4 XP and M5 historical awards.

### Implementation

- [x] **6.1** Build paginated Journey chronology and monthly summaries. Include every activity once alongside level changes, achievements and completed weeks. Use stable time and ID ordering. Reuse Activity details and apply departure aliases and note privacy. Keep group level, weekly progress and the private ranking easy to find.
- [x] **6.2** Require active membership for both scopes. Build authorized SQL aggregates with validated filters and paginated detail. Default to the current group, with Personal limited to the caller across memberships. Offer all sports or one of four, current week/month/year, all time and custom dates. Convert local boundaries to UTC using the group zone or personal chosen/current zone.
- [x] **6.3** Show activity counts, combined member time, distinct active days/weeks, consistency, distribution and series. Sum each record once. Use Recharts with accessible labels, metric units and empty states.
- [x] **6.4** Show gym sessions, sets, reps and comparable weighted volume. Label combined participant effort. Exclude assistance, timed and bodyweight work from weighted tonnage. Compare personal load history only for matching exercise names and compatible tracking modes.
- [x] **6.5** Show run and walk counts, distance, duration and longest activity and personal running pace trend. Calculate period pace as total time divided by total distance. Break dance sessions and duration down by genre.

### Acceptance and tests

- [x] **Accept** The M4 gym visit contributes two workouts, both durations and the combined compatible volumes. Personal views retain each owner’s exact data. Only Journey shows the private contribution ranking.
- [x] **Test** Use hand-calculated fixtures across the scope, sport and date matrix. Include unequal runs, different participant values, combined loads, empty ranges, timezone shifts, DST, former memberships, edits and deletion. Compare charts and API totals with Journey and achievement inputs. Check query plans and access to nested detail.

**M6 evidence, 16 December 2026.** `FJ_CHROME=1 ./dev verify` passed 36 Laravel tests with 776 assertions, 15 frontend tests, lint, type checks, the production build, package isolation and both Chrome walkthroughs. The two-workout fixture counted 3,000 combined seconds and 650 kg. The populated Chrome group showed 12 activities, six hours and 2,827.5 kg. The walkthrough covered timeline pagination, detail and return, personal records, pace, genres, empty dates and 320 px layouts. Tests cover local calendar boundaries, former memberships, corrections and isolated personal totals. MariaDB EXPLAIN showed indexed personal date ranges, workout joins and ledger lookups. A small fixture covering nearly all group rows used a scan. See [reporting rules](docs/activities.md#journey-and-statistics) and [device checks](docs/apple.md#m6-device-checks).

## M6.5 — Effort, feedback and navigation

**Depends on** M3–M6. Earlier milestone checklists document their original scope. This section governs the revised behavior.

- [x] Recalculate effort from stored measurements, including all gym sets. Rank current members by weekly or membership effort with shared ties. Keep the 50 XP base award.
- [x] Introduce increasing level costs and history-based secondary challenges. Preserve saved targets. Reconcile timeline events and read positions without resetting existing groups.
- [x] Simplify Journey, settings, forms and statistics. Use portrait iOS, compact totals and separate Ranking and Timeline screens. Load earlier events by cursor and display UTC instants locally.
- [x] Consolidate progress feedback, native tab dots, reduced motion and separate Collection segments. Refresh visible data on revision changes.
- [x] **Backend tests** Cover the effort curve, extreme inputs, ties, period isolation, level boundaries, weekly rotation, backdating, retries and per-member read state.
- [x] **Acceptance** Verify two Chrome accounts, dynamic refresh, replay protection, forms, narrow layouts, progression feedback and native builds.
- [x] **Device review decision** Owner accepted current behavior under M9. See M9 for limits of the device evidence.
- [ ] **Balance review** Compare real activity samples across all five sports before release. Check attainable weekly goals and level pacing.

**M6.5 evidence, 17 December 2026.** `FJ_CHROME=1 ./dev verify` passed 38 PHP tests with 1,540 assertions, 15 frontend tests, lint, type checking, production packaging and both Chrome scenarios. The scenarios cover a reload after dismissing an unlock, new milestone highlights, two accounts, infinite loading, hour input, free-text dance and reduced motion. The development migration and reconciliation preserved workout and set counts, ledger size and lifetime XP. `./dev xp check` reported zero differences. Simulator and signed device Debug builds passed. The signed app installed on iPhone. Physical interaction checks remain open.

**Reward UI follow-up, 17 December 2026.** Chrome and WebKit walkthroughs covered automatic expiry, the countdown, dismissal with ×, ignored backdrop and card taps, milestone animation, and Repeatable without a finite counter. WebKit additionally checked the blur and a 428 × 926 viewport with simulated safe-area and tab-bar space. The native audio and physical layout checks remain part of the device review.

Historical reward rows had a calendar day only. Their migrated times are estimates. New timeline events persist UTC creation timestamps with an ID tie-breaker. Current levels can change under the revised curve even when lifetime XP stays the same.

### Hiking extension

- [x] Add manual Hiking with duration, distance and optional ascent. Score time, speed and ascent with diminishing returns. Keep 50 base group XP.
- [x] Add High Ground and Trail Mates plus repeatable hiking distance and ascent. Preserve the original four-sport goals and refresh cached cards.
- [x] Cover validation, ranking, retries, corrections, deletion, tier thresholds, missing elevation and group versus personal statistics with automated tests.
- [x] Verify logging, edit prefill, Statistics filters, narrow screens and Collection through the browser.

**18 December 2026.** All 39 backend tests (1,822 assertions) and 15 frontend tests passed. Chrome and WebKit passed the two-member activity walkthrough. The iOS simulator build passed and the signed Debug build installed and launched on iPhone. Physical-device Hiking interactions and effort balance with real hikes remain to be checked.

## M7 — App release essentials

**Depends on** M1–M6.5. Limit work to V1 commitments and applicable submission requirements. Use isolated local builds and test data. M7 grants no production access or deployment approval.

- [x] **7.1 Personal export** Export v1 JSON with or without a group. Verify owner-only activities across memberships, timestamps, gym details, redaction and browser downloads.
- [x] **7.2 Account deletion** Remove personal records, aliases, receipts and sessions across groups. Verify transfer, archive, cleanup, progression rebuild and failed Apple revocation followed by retry using simulated Apple responses. Live Apple revocation remains unverified.
- [x] **7.3 Shared content** Filter shared text, accept group, member and activity reports, offer confirmed block and departure, enforce invite restrictions and allow unblocking. Review pending cases with the private server command. No email delivery.
- [x] **7.4 Local release safeguards** Check group permissions, nested IDs, session invalidation, CORS, request limits, log redaction, clean setup and package isolation. Inspect native Keychain access and verify the locally signed Release configuration, Apple entitlement and bundle contents.
- [x] **7.4 Native acceptance decision** Closed by owner sign-off under M9. Keep the [device walkthrough](docs/apple.md#m7-device-checks) for future regression testing. M9 verified the iPhone-only build. Recheck the archive in M12.
- [x] **7.5 Local preparation** Document the support process and [retention, moderation and disclosure checklist](docs/privacy.md).
- [ ] **7.5 Submission essentials** M10 published approved pages and installed the production-connected build. Verify signed-app link taps, transfer and market disclosures, Apple credential revocation, privacy manifests and actual store answers under M12.

**Local evidence · 18 December 2026.** A clean source copy passed `./dev setup` and `./dev check`. `FJ_CHROME=1 ./dev verify` passed 45 PHP tests with 1,929 assertions, 15 frontend tests, lint, type checking, production build and isolation checks. Two fixture accounts in Chrome and WebKit exercised the group, gym and five-sport journeys, private reporting, former-member export, deletion cancellation, erasure, blocking and unblocking. The original Mac's shared development database received only the additive privacy migration. The private HTTPS helper rejected anonymous export, block listing and reporting with 401. `tools/verify-ios.sh` signed and inspected a Release configuration with a local placeholder endpoint. This does not establish live Apple or distribution acceptance.

**Acceptance** Close M7 when these checks pass. Production availability, recovery and submission remain separate.

## M8 — Raspberry Pi deployment and on-server backups · complete

Owner approved deployment on 19 December 2026 and chose local recovery first. See the [deployment record and rollback instructions](docs/deployment.md).

- [x] **8.1 Prepare hosting** Dedicated PHP-FPM, Caddy HTTPS, local MariaDB and protected credentials on the Pi SSD. Verified existing sites and CrowdSec coverage. Updated maintenance checks and pre-upgrade backup.
- [x] **8.2 Isolate production** Fresh schema, Unix socket account with restricted grants, separate app key and production-only package. Verified zero imported users, activities and tokens.
- [x] **8.3a Local recovery** Nightly encrypted backups with seven-day retention and a separate key on the Mac. Restored the initial empty snapshot with networking disabled.
- [x] **8.3b Backup scope** Owner accepted the existing encrypted backups on the Pi for V1. No off-site setup or additional recovery drills are required for launch.
- [x] **8.4a Deploy** Verify HTTPS, private route denial, service and backup checks. Preserve first-deployment originals.
- [x] **8.4b Deployment acceptance** Owner accepted the deployed API and production-connected iPhone installation under M9. Keep rollback instructions available for operational use.
- [x] **8.5 Pending reports** Administrator-only panel on monitoring.axeyx.com. Verify anonymous denial, guest separation, four-field projection and resolution without report emails.

## M9 — Technical audit and device validation · local audit complete

- [x] **9.1 Existing validation** Owner accepted the [deployed API and prior iPhone 13 Pro Max installation](docs/deployment.md). That installation predates the new website links.
- [x] **9.2 Local audit** See [19 December evidence](docs/audit.md) for Chrome and WebKit, isolated MariaDB, safety and privacy tests, dependency updates, expired token cleanup, packaging and signed iPhone-only build inspection.
- [x] **9.3 Local revocation fix** Apple credential monitoring, daily grant validation and session invalidation implemented. Physical release verification moved to 12.7 by owner decision on 20 December 2026.

## M10 — Privacy, support and public website · update deployed

- [ ] **Age rating** Owner reported a 9+ questionnaire result. Verify the [13+ override for the current terms](docs/apple.md#app-store-age-rating) and regional ratings in App Store Connect before submission.

- [x] **10.1 Map data flows** Reviewed visibility, account deletion, Apple credentials, moderation, support, logs and backups. See [privacy and store decisions](docs/privacy.md). Owner confirmed Axeyx, Abdelaziz Khabthani, Luxembourg hosting, GoDaddy/Outlook, iPhone only and a minimum age of 13 (updated 20 December).
- [x] **10.2 Prepare pages** Published and verified [home](https://movetogether.axeyx.com/), [privacy](https://movetogether.axeyx.com/privacy), [support](https://movetogether.axeyx.com/support) and [terms](https://movetogether.axeyx.com/terms).
- [x] **10.3 Connect the app** One mandatory first-connection screen after Apple authentication. Until both confirmations, hide all app routes including Privacy and restrict Account options to export, deletion and sign-out. Check startup and failure states with `node tools/check-consent.mjs`. Privacy, support and terms links before login and in Privacy. Withdrawal erases fitness records, leaves the group and keeps the account. Re-enabling asks for fitness consent alone.
- [ ] **13+ release review** Before distribution, review parental authorization for fitness sharing by territory, age-appropriate notices and group safety. Implement any required consent flow or restrict availability. Review the client-reported eligibility limitation and test the [signed device scenarios](docs/apple.md#declared-age-range). The [20 December API and website update](docs/deployment.md#journal-and-website-release) is live. Install the matching client and verify on device that Apple requests no name or email, the export omits notes and per-entry zones, both catalogues match the app and the effective notice version matches the consent screen. Old clients cannot accept the new notice.
- [x] **10.4 Owner decisions** Personal brand Axeyx, controller Abdelaziz Khabthani, 13+ audience subject to regional review, support emails removed 90 days after closure except legal holds, daily report review with a 24-hour target. See [operating decisions](docs/privacy.md).
- [x] **10.5 Publish with approval** Approved 19 December 2026. [Deployment record](docs/deployment.md#public-site-and-consent-release) covers backup, migration, API and site verification, CrowdSec and iPhone installation. Store declarations and real-user device verification remain in M7.5 and M12.

## M11 — Reliability and monitoring · targets approved

- [x] **11.1 Local sample** [Performance evidence](docs/audit.md#small-group-performance-sample) covers three members, three years of synthetic entries, overlapping writes, retries, polling, timeline, rankings, statistics and rebuilds. Rerun with `node tools/measure.mjs` after verification stops. No production load testing.
- [x] **11.2 Service health** Checked HTTPS, anonymous denial, service states, disk, scheduler and health timer. Owner confirmed the privileged database, report refresh and backup checks passed. Keep the M8 on-server policy.
- [x] **11.3 Beta targets approved** On 20 December 2026 the owner approved reads under 500 ms, saves under one second and no duplicate awards or failed requests for three concurrent members. Verify in 13.4.

## M12 — App Store preparation and TestFlight

**Depends on** a stable M9 build, M10 disclosures and M11 beta readiness. Prepare assets and automation locally while access or approvals are pending. Keep V1 scope frozen through launch.

- [ ] **12.1 Confirm store setup** Keep the approved iPhone-only device family and 13+ terms. Verify the archive and store age settings. Check name availability, team, bundle ID, device targets, version and build numbering. Create or select the correct App Store Connect record with owner approval. Confirm roles, agreements and dedicated API access. Preserve the existing Sign in with Apple credentials.
- [ ] **12.2 Prepare the listing** Draft subtitle, description, keywords, category, support and policy links, copyright, beta instructions and review notes. Explain Apple login, creating a group and exercising shared features. Confirm reviewer access under current Apple rules without adding an authentication bypass.
- [x] **12.3 Produce screenshots** [English (US) gallery](marketing/preview.html) captured on iPhone 16 Pro and Pro Max simulators. Five views in each size cover Journey, logging, Collection, statistics and history. Verified image dimensions, RGB format and visual content with fictional members. Final owner approval and comparison to the distribution build remain open.
- [ ] **12.4 Review declarations** Check current [Apple submission requirements](https://developer.apple.com/support/upcoming-requirements/), privacy manifests, SDK behavior and the distribution archive. Prepare accurate privacy labels, age rating, export compliance, EU trader status where applicable, pricing and territories for owner sign-off. Complete M7.5 evidence.
- [ ] **12.5 Implement the first three commands below** Document setup and recovery in the README. Exercise missing credentials, wrong team, reused build numbers, interrupted uploads, processing failures and retries using mocks before any authorized upload.
- [ ] **12.6 Distribute the beta** Validate the production archive and upload the approved build. Confirm processing succeeds. Verify an internal TestFlight installation, then prepare the external group and beta review information. Obtain approval for the audience before adding testers, enabling distribution or sending invitations. Track Apple’s beta review and confirm an external installation.

- [ ] **12.7 TestFlight device verification (from 9.3)** Verify fresh Apple sign-in, upgrade from a legacy session, Keychain persistence, Apple revocation and reauthorization on two devices, personal consent and deletion with a disposable account, signed-app links, two-person invitations, cellular reconnect, footprint animation, VoiceOver, large text and reduced motion. Follow [device checks](docs/apple.md#testflight-credential-checks).

**Acceptance and tests** Verify the installed TestFlight build number, production endpoint, Apple login, invitation and activity flow. Record approved copy, screenshots, build ID and distribution status. A local signed install alone leaves TestFlight acceptance open.

**20 December 2026 follow-up.** [Listing draft](marketing/README.md) covers the English (US) subtitle, description, keywords, promotional text, category and URLs. Copyright, beta instructions, review access and owner approval remain open under 12.2. For 7.5, 9.3 and 12.4 see the [local release checks](docs/audit.md#local-release-follow-up--20-december-2026). Privacy wording corrected. Validate actual Apple revocation in TestFlight before submission. No App Store upload.

### Release automation contract

All five root npm scripts below are **planned**. M12 implements the first three and M14 the last two. Use existing scripts, Xcode and the [App Store Connect API](https://developer.apple.com/documentation/AppStoreConnectAPI) where supported. Use App Store Connect directly for unsupported steps. Skydive can assist with supervised simulator navigation, visual inspection and form entry. The workflow must remain usable without it.

| Proposed command | Expected behavior | Verification |
| --- | --- | --- |
| `npm run release:check` | Run isolated regression and production build checks. Inspect signing, entitlement, bundle, endpoint, version, manifests and package contents. | Fail on a mismatch or development artifacts. Report unverified device and owner tasks separately. |
| `npm run release:screenshots` | Capture synthetic simulator scenes and generate a local preview with sizes and locales. | Reject missing or incorrect dimensions. Require visual and privacy review before upload. |
| `npm run release:testflight` | Preview archive, validation, upload and beta group changes. Apply only the approved actions for the identified build. | Check processing and tester access separately. Reuse a matching processed build and avoid duplicate invitations. |
| `npm run release:submit` | Preview approved metadata, screenshots and the selected tested build. Submit to App Review with manual release selected after explicit approval. | Record the submission ID and observed review status. Stop if the build or listing changed. |
| `npm run release:publish` | Confirm Apple approval, pending developer release, expected version and territories. Request release only after separate owner approval. | Check actual storefront availability and service health. Distinguish propagation delays from release failures. |

- Default external actions to a read-only preview. Show the app, team, destination, build, recipients where applicable and changes. Bind approval to those inputs. Never chain upload, invitations, submission or publication automatically.
- Keep the App Store Connect key separate from the Apple login key and outside source control, app bundles and logs. Use the least access needed. The owner handles sign-in prompts, agreements and declarations. Keep AI tooling outside the runtime.
- Save a sanitized local record of source revision, archive checksum, build ID, asset versions, decisions and outcomes. On timeout, query remote state before retrying. Fail safely on ambiguous results. Test denial, stale approvals and repeated runs without real submissions or messages.

## M13 — Real-world beta

**Depends on** M12 external TestFlight availability and approved invitations. Suggested starting target is 5–10 consenting groups for 2–4 weeks. Adjust with the owner based on feedback and coverage.

- [ ] **13.1 Run the beta** Provide a short guide and private feedback channel. Exercise onboarding, shared progress, all five sports, editing, invitations and weekly rollover. Include different devices and group sizes. Avoid collecting unnecessary workout details.
- [ ] **13.2 Review findings** Triage crashes, support requests, moderation cases and usability issues by severity and build. Reproduce problems with fictional records. Check whether members understand rewards and return to log activities. Use voluntary feedback and existing diagnostics without adding analytics SDKs.
- [ ] **13.3 Review balance** Compare representative efforts across sports, weekly targets, level pacing and repeatable tiers. Record the M6.5 balance review. Obtain approval for rule changes, version any changed formulas and retest progression before a new beta build.

**Acceptance and tests** Keep a concise issue list with reproduction steps, severity, fixes and retest evidence. Verify fixes through TestFlight and record unresolved risks. Require an owner decision on readiness for M14. Defer V2 requests.

- [ ] **13.4 Production performance (from 11.3)** Compare ordinary beta use by three concurrent members with the approved targets. Investigate failures or duplicate awards before expanding distribution.

## M14 — Final corrections, App Review and public launch

**Depends on** M13 feedback, the M10 disclosures and M11 reliability checks. Resolve outstanding M7 and M8 release checks before public launch.

- [ ] **14.1 Freeze the candidate** Fix release blockers and add regression tests. Run the full [§16 regression record](#final-regression-record), validate the final distribution archive and repeat device checks. Match the tested TestFlight build to the intended submission. Return changed binaries to M12 for upload and retest.
- [ ] **14.2 Automate submission and publication** Implement the last two command contracts. Test dry runs, expired authorization, build drift, rejected submissions, duplicate requests, delayed processing and interrupted responses with simulated Apple responses. Prove submission cannot trigger publication.
- [ ] **14.3 Submit for review** Prepare release notes and the final listing diff. Confirm review access, production availability, owner declarations and manual release. Obtain approval for this build and submit once. Track review status. Draft responses for owner review and retest corrections before resubmission.
- [ ] **14.4 Publish and verify** After Apple approval, confirm support coverage, healthy backups, monitoring and a recovery plan. Obtain separate publication approval. Check the store page in the chosen regions, a fresh store install and an upgrade where applicable. Verify sign-in, group access, activity saving and progression.
- [ ] **14.5 Monitor launch** Review crashes, API errors, reports, backup freshness and capacity. Record who handles incidents. Use the documented rollback procedure if necessary and prepare a corrective iOS build if necessary. Obtain approval for availability changes.

**Acceptance and tests** Record version, build, approval and release times, verified storefronts, device results and follow-up issues. Close M14 only when public availability and a working store installation are confirmed.

## Decisions, tensions and technical risks

M6.5 supersedes the earlier XP ranking, linear level costs, date-ordered Journey and display-only effort requirements. Preserve earlier evidence as a record of what was tested at each milestone. Only individual activity effort remains owner-only.

| When | Issue | Proposed handling |
| --- | --- | --- |
| M1 | Apple setup may require owner interaction | Run the isolated browser and API workflow independently. Guide the owner through signing when the iOS target exists. Keep real-device checks open until verified. |
| M2–M7 | Departure attribution must disappear on deletion | Test that rebuilds preserve only safe totals and milestones without reconstructing deleted records. Returning-member attribution after departure remains TBD. |
| M3 | Effort formulas are provisional | Review §5 formulas. Keep the score exclusively in the owner's activity detail. |
| M3 | A network timeout can follow a successful write | Keep the retry key while the form stays open. After relaunch check activity history before re-entering data. |
| M6.5 | Splitting entries, very long logs and different sports can skew effort | Review sample weeks before launch. Keep equal base XP, weekly ranking and diminishing returns. |
| M5 | Distance and dance milestone units | Owner confirmed one kilometer and one hour on 15 December. See [calendar and tier rules](docs/activities.md#weekly-quests-and-collection). |
| M5 | Full-week eligibility cannot be proven midweek. A quiet group may have no write at week close | Finalize Everyone Counts after local week close. Check due weeks on next access or scheduled maintenance and reuse the same logic in rebuilds. |
| M4–M7 | Retroactive corrections can change multiple weeks, later unlock dates and membership-dependent facts | Define deterministic event ordering and effective dates. Serialize affected group writes, test concurrent corrections and compare rebuilds. Measure before optimizing. Account deletion takes precedence over retention. |
| M6.5–M8 | Progression rebuilds still scan a group’s history on writes | Measure write latency, revision reads and timeline query cost with multi-year fixtures on the Pi. |
| M7 | Shared invitation codes and same-group access complicate blocking | Confirmed blocking ends the caller’s membership. Redemption checks both directions against every active member. The three-member invitation test passed. |
| M8 | Loss of the Pi SSD can destroy the database and its local backups | Owner accepts this V1 risk. Keep the key separate, monitor backup freshness and reconcile deletions before any restored database goes live. |

Starter artwork selection, wording and later balancing can wait. Use the specified V1 defaults. Apple release credentials, support process and policy decisions must be settled for the steps that depend on them.

## Final regression record

Run the complete §16 scenarios together on the release candidate. Link results and remaining exceptions when checking each row.

- [ ] **01 · M1–M2** Apple onboarding, fixed emblem, invitation failures and one active group.
- [ ] **02 · M3, M5–M6** Independent run and dance, common Journey, separate personal metrics and group-only progression.
- [ ] **03 · M3–M6** Two independent gym entries, two contributions, correct combined totals and separate details.
- [ ] **04 · M3–M5** Private ranking, zero totals, ties, edits, retries, deletion, departure and bonus exclusion.
- [ ] **05 · M4–M5** Concurrent submissions, award evaluation and rebuild equivalence.
- [ ] **06 · M3, M6** Activity details, effort scores, measurements, tracking modes, exercise and dance genre selection including Other and online retries.
- [ ] **07 · M5** Generated weekly quests, calendar transitions, consistency, general and sport-specific one-time and infinite awards.
- [ ] **08 · M6** Every statistics filter, activity counts, personal values and combined effort labels.
- [ ] **09 · M2–M7** Mandatory membership, departure alias and skull, blocked former access, succession, archive and removal of attribution on deletion.
- [ ] **10 · M1–M7** Cross-group attacks, arbitrary avatars, reward and rank forgery, invalid input.
- [ ] **11 · M7** Logout, export, reporting, blocking, deletion, Apple revocation and release checklists.
- [ ] **12 · M1, M7** Clean README setup and test run, signed device build with the test HTTPS API.
- [ ] **M8–M11 · §16 scenarios 11–12** Confirm the latest encrypted on-server backup is current and the release candidate connects to production HTTPS.
