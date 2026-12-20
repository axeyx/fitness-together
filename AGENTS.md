# AGENTS.md — Move Together

## 1. Project mandate

Build an iOS-first, private, cooperative fitness journal for couples, friends and small training groups. The app helps people maintain an active lifestyle by documenting their activities, celebrating shared accomplishments and growing a persistent group identity.

The original use case is a couple who train at the gym together, walk together, and separately practice running and dancing. The app must work equally well for other small groups and must not be restricted to a particular gym, sport or relationship.

The product is **a fitness journal with lightweight group progression, not a game, social network, coaching service or advanced workout planner**. The first release must remain feasible for a solo developer using AI-assisted coding. Prefer simple, conventional, testable implementations over sophisticated abstractions.

### Development priorities

Prefer native iOS controls and platform APIs whenever available. Keep the React/Capacitor client and provide browser fallbacks for local testing. Let the system handle appearance, gestures, accessibility and transitions where possible.

During local development, prioritize fast iteration and ease of testing. Choose the simplest maintainable solution that meets the current V1 acceptance criteria. Reuse existing tools and framework defaults. Add dependencies, configuration or infrastructure only when they solve a concrete problem in the current workflow.

Protect credentials and private records from the first implementation. Enforce server-side permissions, input validation, data integrity and test isolation throughout development. Keep diagnostics useful and free of sensitive content.

Track app safeguards in M7 and hosting and recovery in M8. M9–M14 take V1 through validation, TestFlight and public release. Link follow-up evidence to the original open checks. If a shortcut creates a release risk, add it to the relevant task in PLAN.md with a concrete verification step. Reuse an existing checklist item when it already covers the risk.

### Non-negotiable principles

- Progress belongs to the group. The private contribution ranking in §6 is the only member comparison.
- Reward participation and consistency, not athletic superiority.
- Every valid personal entry contributes once, including when several members exercise together.
- Individual performance remains individually recorded and measurable.
- No loss of progress as a punishment for inactivity. Corrections, deletion and duplicate reconciliation may legitimately change derived totals.
- Infinite progression must come from deterministic numerical rules, not generated worlds, assets, stories or manual content production.
- Keep activity logging fast enough that it does not become a reason to stop exercising.
- No runtime AI, LLM calls or external AI services.
- Privacy and data ownership are requirements from the beginning.

V1 is for people aged 13 and over on iPhone only, with worldwide distribution planned. After Apple identifies the account, require Apple Declared Age Range to confirm 13+ on iPhone before presenting separate unchecked age/terms and explicit fitness consent choices once. Persist confirmations on the server, never collect birth dates and never infer agreement for existing accounts. While checking a session show only a neutral loader or retry. Before both choices are confirmed, render one blocking consent screen with no skip, settings, profile, group or journal navigation. Keep public policy links visible and limit collapsed Account options to export, deletion and sign-out. Enforce consent on the API for profile edits, block management, reports, group actions and the journal. Link the [notice](https://movetogether.axeyx.com/privacy), support and terms before login and from Privacy. Withdrawal in Privacy erases all personal fitness entries across memberships and leaves the group with ordinary succession, while retaining the account. Only ask for fresh fitness consent on explicit resume. Never rejoin automatically.

The product is Move Together. Use the monochrome Lucide Footprints icon. Preserve the existing Apple bundle identifier and Keychain service. Monetization requires explicit approval.

## 2. Scope and release boundaries

### V1 — implement now

- Native Sign in with Apple, onboarding and account management.
- One active training group per user; private invitations, membership and ownership management.
- Fixed starter group customization options bundled with the app.
- Independent manual entries for gym, walking, running, hiking and dancing.
- Fixed gym exercises and dance genres, both with Other.
- Private Journey ranking of current members by total effort this week or since joining.
- Activity detail views and deterministic effort scores for each activity type.
- Group Journey as the homepage, chronological activity and milestone feed, monthly chapters.
- Shared XP, infinite group levels, automatically generated weekly quests and consistency statistics.
- Group-owned unique and infinite achievements, including collective and genuinely cooperative achievements.
- Group/personal statistics with activity and date filters.
- Personal activity history export, privacy controls and account deletion.
- Deployment and backup procedures for the Raspberry Pi.

### V2 — design for, but do not implement now

- Group level milestones that unlock additional fixed avatar/emblem, color, theme, banner and other cosmetic options.
- Optional nonessential level-based features, such as a featured-achievement showcase, enhanced recaps or a dedicated memories gallery. Core tracking, accessibility, privacy, history and export must never be gated by level.
- Simple activity emoji reactions (e.g. heart, flexed biceps, fire, applause, celebration); no comments or chat.
- Optional configurable notifications for group milestones and invitations.
- Rich monthly/yearly visual recaps and advanced group identity presentation.

Do not build a notification center, push infrastructure, reaction API or reward-unlock engine in V1.

### Explicitly excluded

Individual XP, individual levels, individual achievement collections, public rankings or member comparisons outside §6, activity photo uploads, shared sessions, activity linking, daily streak penalties, virtual currencies, procedural worlds, character systems, AI coaching, nutrition tracking, public groups/profiles, user discovery, chat, comments, GPS tracking, route maps, HealthKit/Apple Health, Apple Watch, Android, live workout synchronization, full offline synchronization, workout template builders, exercise media libraries, subscriptions and payments.

Do not expand scope without the project owner's approval.

## 3. Technology and repository

| Layer | Required choice |
| --- | --- |
| Client | React, TypeScript (strict), Vite |
| Styling | Tailwind CSS |
| Native iOS packaging | Capacitor |
| Backend | Laravel REST API, PHP |
| Database | MariaDB, InnoDB, utf8mb4 |
| Identity | Native Sign in with Apple only |
| API authentication | Laravel Sanctum mobile bearer tokens |
| Charts | Recharts |
| Icons | Lucide |
| Hosting | Raspberry Pi 5 (16 GB RAM, SSD), bare metal |
| Reverse proxy | Caddy, HTTPS |
| Backup | Automated encrypted MariaDB backups on the Pi, retained for seven days with a separate recovery key on the Mac |

Use a single repository with a clear separation:

```text
AGENTS.md
README.md
frontend/         # React / Capacitor client and iOS project
backend/          # Laravel API, migrations, tests and seeders
docs/             # API, deployment, data and privacy decisions
website/          # Static public pages, staged separately from the API
```

Use maintained, mutually compatible dependency versions and commit lockfiles. Verify native Apple sign-in and secure-storage integration against the actual installed Capacitor version before selecting plugins. Do not introduce Docker, Redis, microservices, WebSockets, a separate search engine, a CMS or a paid backend service for V1.

Use an environment-configured API base URL. Never embed production secrets in the client or commit signing credentials, Apple private keys, database passwords or environment files.

## 4. Accounts, groups and membership

### Authentication and onboarding

- Native Sign in with Apple is the only app login method. No passwords, email login or social alternatives. The local browser and test tools in §16 run outside the shipped app.
- Request no name or email from Apple. After consent, ask new users to choose a display name or nickname, then create a group or join an existing group using an invitation code.
- Active membership is mandatory for every journal feature. Without a group show only create/join onboarding, Privacy (including personal export and account deletion) and sign out. Enforce this on the API and client. Deny history, statistics, rankings, deep links and cached journal views. After joining, normal personal access resumes.
- Use Apple's stable verified subject as the identity key, not email or display name. Support private relay addresses; do not make real email mandatory.
- The backend verifies Apple identity tokens and relevant claims, including issuer, audience, expiry, signature and nonce; handles the authorization code and revocation material securely when needed; and issues its own Sanctum token. Never trust a client-supplied Apple subject or use the Apple identity token as an application session token.
- Store application tokens in native Keychain-backed secure storage, not localStorage. Provide logout and token revocation.

### Membership

- A user can have **at most one active group**. Enforce this in the database and in transactional server logic, not only in the UI.
- Users may leave their group and join another. No multi-group selector and no concurrent membership.
- A group may begin with one member.
- An invitation is an opaque, random, expiring, revocable code. Members may invite others according to group permissions. Owners can replace an active invitation in one action. Explain that this invalidates the previous code. Use a simple copy/share flow; no email delivery or contact integration.
- Roles: owner and member. Owner manages group identity and invitations; members manage their own activities. Owner cannot modify another member's personal performance records.
- When the owner leaves, transfer ownership transactionally to the longest-serving remaining active member (stable ID tie-breaker). Archive an empty group. Do not expose archived groups publicly or automatically reopen them.
- Store historical membership periods. Joining a group does not import historical activities or transfer XP and achievements. Leaving does not transfer or automatically erase the original group's progression.
- On departure, immediately revoke former-group access and clear cached views. Preserve the group's historical contribution, XP and achievements. Show one stable, randomly chosen playful alias such as Tired Runner and a fixed bundled skull avatar for that membership everywhere in group history. Choose aliases from a short local list. Label the icon “Former member” for accessibility. Do not expose old profile links through this attribution.
- Account deletion supersedes departure in every current and former group. Remove all personal attribution, including any nickname and skull. Only safe aggregate group totals and milestones may remain from the deleted account under §14. Whether returning members reclaim their old attribution after leaving is TBD. Keep membership periods separate until decided.
- Invitations, acceptance, departure and ownership transfer must be race-safe. Stale invitations cannot create a second membership.

### Group identity and fixed customization catalogue

**Group names are user-entered identifiers. All visual group customizations, including group avatars, must be chosen from a predefined catalogue. No custom group images, arbitrary colors, custom banners or user-generated group artwork.**

- V1: provide a small, bundled starter set of avatars/emblems and, where useful, fixed colors or themes. All V1 starter options are available at group level 1.
- Use original simple icon/shape-based assets or appropriately licensed assets; avoid dependence on ongoing art creation. Provide accessible labels for options.
- Persist stable catalogue keys rather than image URLs or arbitrary CSS values. Catalogue entries can include type, asset key, display name, sort order and a minimum level field defaulting to 1.
- V2: extend the same finite catalogue with additional predefined options unlocked at specified group levels. Validate eligibility server-side. Do not generate cosmetics dynamically.
- The group owner may change the selected fixed options. A group name is editable; do not implement free-text bios/taglines or custom decorative text as customization. A fixed tagline catalogue can be considered later.

## 5. Activity logging

Every personal activity has one owner and one immutable historical group. Bind new entries to the active membership at submission. Preserve that attribution when editing. Joining another group never moves records or progression.

### Common fields

- Stable ID, owner ID, group ID, activity type key.
- Start date and time, duration in seconds (or validated start/end). Persist timestamps in UTC.
- No activity notes or per-entry time zones.
- Created/updated timestamps and a client-generated idempotency key for safe retries.

Do not collect activity locations for any sport. Make Finished at optional. Default to the save time for new activities and preserve the original timestamp on unchanged edits. Accept earlier and later dates without comparing to membership dates or the clock. Validate timestamp format, positive duration and measurements. Apply explicit upper bounds and consistent units on both sides.

### Activity-specific forms

| Type | Required/supported fields | Derived metrics |
| --- | --- | --- |
| Walking | Distance, duration | Average speed, distance totals |
| Hiking | Distance, duration, optional elevation gain in whole meters | Average speed, distance and ascent totals |
| Running | Distance, duration | Pace in min/km, average speed, longest run |
| Dancing | Duration, predefined dance genre or Other | Time and session totals by genre |
| Gym | Duration, ordered exercises, ordered sets, repetitions, applicable load | Set counts, comparable volume, exercise history and personal records |

Use metric units in V1. Store distance in integer meters, duration in integer seconds, weight in a fixed-precision decimal kg column and repetitions as integers. Calculate pace from duration and distance, never ask users to enter a redundant required pace field. Display sensible rounding without changing stored measurements.

Gym sets may be weighted, bodyweight, assisted or timed, depending on exercise. Provide a simple tracking-mode field; require only the appropriate reps/weight/duration fields. Zero additional weight is valid for bodyweight movements. Assistance is not equivalent to resistance; do not mix it into comparable weighted volume or personal records. Do not invent one-rep-max or calorie estimates in V1.

### Manual entry and scoring

- Allow adding, reordering and removing exercises and sets. Start each form empty except for ordinary time and unit defaults. No workout copying, remembered performance values or saved drafts.
- Submit online. If a submission fails while the form remains open, allow retry with the same idempotency key. Do not persist unfinished entries.
- Calculate versioned effort on the server from duration, distance, recorded hiking ascent and every applicable gym set measurement. Use the bounded sport-specific rates in [the scoring rules](docs/activities.md#effort-formulas). Never infer intensity from names or genre. Recompute on edits.
- The owner sees individual scores. Only current members see aggregates in §6 and applicable challenge progress. Keep base XP independent of performance. No health claims, personal XP or extra scoring inputs.
- Offer hours, minutes and seconds for the activity duration. Keep timed gym sets in seconds with a full-width field. Allow unusual combinations of distance and duration. Enforce positive measurements and storage limits without pace or plausibility checks.

### Gym exercise names

Use local name autocomplete across all 897 bundled Free Exercise DB exercises. Match partial words in any order. Offer Other without a custom field. Preserve modes and sets. Exclude Other from personal load comparisons.

### Extensibility

Use a backend registry of supported activity type keys with validation, field handling, metric aggregation and achievement integration; use a corresponding frontend registry with labels, icons and form components. The five V1 types are the only enabled types. Adding a sport later should be localized to its module and any necessary metric definitions, not require rewriting group, journey or XP logic.

Do not build a dynamic form designer, admin-configurable schema engine or plugin marketplace. Store validated activity-specific data in JSON where appropriate; keep gym exercises/sets relational. Validate unknown type keys and unknown payload fields.

## 6. Private group contribution ranking

- Open Ranking from Journey. Authorize the current group and membership on the server. Default to This week, using activity starts in the group’s local Monday week. Since joining includes all entries logged under the current membership, even backdated ones.
- Sum effort once per activity, including edits and removing deletions. Exclude every XP reward and bonus. Show only rank, display name, a self indicator and aggregate effort. Include zero totals. Sort descending before pagination with equal ranks (1, 1, 3), then name and membership ID for display ties.
- Remove departed members immediately. Rejoining starts a new period. Never award prizes, personal levels or penalties for rank.

## 7. App navigation and experience

Four primary tabs only:

1. **Journey** — default/home tab.
2. **Activity** — log, browse, open and manage personal records.
3. **Statistics** — group/personal and activity/date filters.
4. **Collection** — the group's achievements.

Profile/settings are available from the Journey header and contain membership management, invitations, fixed group customization, account settings, privacy, export and account deletion. No separate Home tab or group switcher. Hide all four tabs without an active group and use the restricted screen in §4.

Open an activity from Journey or Activity without another tab. Show the date, sport, duration and relevant measurements. Restrict editing and deletion to the record owner.
Refresh visible group and activity data automatically every few seconds and on return to the foreground. Preserve open forms and scroll position. Avoid horizontal page scrolling on narrow phones. Use a mobile-first native-feeling layout, iOS safe areas, accessible labels, adequate touch targets, system light/dark mode and keyboard-safe forms. Keep icons, colors and terminology consistent across activity types. Do not use elaborate game art or animation. Celebrate unlocks with a lightweight visual treatment; respect reduced motion and do not interrupt logging.

### Journey

Journey is group-scoped. Show the group identity, animated level ring, lifetime and remaining XP, weekly quests and consistency. Open Ranking and Timeline in separate screens. Owners can also open Invitations directly from Journey. Keep other group management in Settings. Edit the display name under Privacy only. Separate Account, Group and General settings. Keep the native app portrait-only. Compact large display totals with K, M and B while retaining exact source values.

Use one lightweight account revision poll every four seconds while visible, back off on failure and refresh on changes, resume and reconnect. Show a consolidated XP and effort summary after saves, highlight new tiers and weekly bonuses, and reserve confetti for major unlocks. Respect reduced motion and defer feedback during forms. Persist Journey and Collection read positions per membership. Show tab dots, new unlocks first and a single catch-up summary. No notification center or push.

Timeline contains one entry per recorded activity, achievement unlocks, level milestones and completed weekly quests. Open the same detail view from the feed. Organize by month with a simple derived summary. Rich shareable recaps are V2.

Use server creation order, newest first. Record the activity before its resulting awards and break ties with increasing event IDs. Keep UTC instants and render them on the viewer’s device in local time. Load earlier pages on scroll using a cursor. Keep activity dates for statistics and eligibility. No public visibility, follower system or algorithmic feed.

## 8. Group progression and XP

All XP and levels belong to the group. Never implement personal XP, personal levels or an XP spending system in V1. All five activities have equal base rewards regardless of distance, load, calories or skill. Rest and inactivity never subtract XP.

### Initial configurable balancing defaults

| Event | Group XP |
| --- | ---: |
| Valid completed activity | 50 |
| Complete all automatically generated quests for the week | 150 once per week |
| Unlock a unique achievement | 100 once per achievement |
| Unlock an infinite achievement tier | 50 once per tier |

Centralize defaults and document balance changes. Two people recording the same gym visit create two separate entries and contribute 100 group XP in total. Their measurements remain independent.

### Infinite levels

Start at level 1 with 0 XP. Level L costs `100L + 5(L−1)(L−2)` XP. Thresholds for levels 2 through 5 are 100, 300, 610 and 1,040. Use integer-safe threshold arithmetic and binary search without a level cap.

Show lifetime XP, level and current-level progress. A valid large award may cross multiple levels; consolidate UI celebrations. No artificial maximum level.

### Correctness

- The backend is authoritative for XP, levels and unlocks. Never accept client-computed rewards.
- Maintain a group XP ledger with stable source type/key and an idempotency/uniqueness constraint; reconcile source rewards when their underlying facts change. A materialized total is a cache, not the only source of truth.
- On create/edit/delete, reconcile affected activities, statistics, weekly quests, achievements and XP in a consistent transaction or safely retryable operation. Rebuild derived progression from source data with an administrative command.
- Use the activity ID as the stable reward source. A retry never changes XP or effort totals.
- Unlocks and associated XP may be revoked if the qualifying facts were deleted, corrected or found to be duplicates. This is data correction, not an inactivity penalty. Group members must see a consistent current state.
- Achievement conditions must not depend on XP, levels or achievement-generated XP in V1; avoid recursive reward loops. Level events themselves do not award XP.
- For V2, use the existing group level as the eligibility source for fixed customization catalogue options and nonessential feature unlocks. Do not implement spending, reward inventory or V2 gating now.

## 9. Automatic weekly quests and consistency

Generate a small weekly set on the server from the group's own history. No manual target configuration, random draws, AI or scheduler dependency for generation.

- Use Monday 00:00 through the following Monday 00:00 (exclusive) in the group's IANA time zone. Use local calendar boundaries across daylight saving changes.
- By default, count activities in each of the last four completed local weeks since creation, including empty full weeks. Exclude a partial creation week. Set one all-activity quest to the integer ceiling of the average count, bounded to 1–14. With no history, ask for one activity.
- If two or more sports appear, add a quest for one activity of the most frequent sport, with ties by key. After four full weeks with at least eight entries, rotate the secondary goal by ISO week modulo five across active days, duration, distinct sports, participating members and total effort. Use historical targets and caps from [the rules](docs/activities.md#weekly-quests-and-collection). Fall back to the sport rule when unsuitable. One activity can advance both goals.
- Save the generated targets and rule version once per group and week on first access or before applying an activity mutation. Generate missing weeks in order before backdating edits. Never move a saved target after a correction. Recalculate progress from recorded activities. Award 150 XP once for a completed nonempty set. Show progress and preserve completed weeks in Journey.
- Define an active week as a week with at least one valid completed activity. Track lifetime active weeks, consecutive active weeks and longest consecutive run. An unfinished current week should not prematurely break the streak. No penalties, daily streaks or missed-week shame.

## 10. Collection and achievements

Collection belongs to the group only. No personal achievement toggle. Use reusable icons, titles, short descriptions and progress indicators. Show locked and unlocked achievements, unlock dates and next-tier progress. Where practical derive historical contributing member IDs, without rankings; respect privacy and deletion.

Keep one group Collection with separate Milestones and Repeatable views. Assign each definition a scope of general, gym, walking, running, hiking or dancing. Every sport can have its own set of specific (one-time) and infinite achievements. Reuse the same evaluator, unlock storage and XP rules. Show the applicable sport on cards. Scope is independent of frequency and cooperative requirements.

Distinguish two independent axes:

- **Unique vs infinite**: one-time unlocks vs repeatable cumulative tiers.
- **Collective vs cooperative** — sum group activities for collective goals. Cooperative goals require distinct contributors within a group-local calendar period. Same-day participation does not imply a joint workout.

### Specific (unique, one-time) achievements

Start with the following definitions. Stronger Together belongs to gym, and High Ground and Trail Mates to hiking. The other ten are general. Use the existing tier families below for each sport. Avoid inventing more badges just to fill categories.

| Achievement | Condition | Nature |
| --- | --- | --- |
| The Beginning | First valid activity | Collective |
| Better Together | First local day with activities by two or more distinct members | Cooperative |
| Side by Side | 10 local days with activities by two or more distinct members | Cooperative |
| Beyond the Barrier | Four consecutive active weeks | Collective |
| All-Rounders | Log walking, running, dancing and gym at least once each | Collective |
| Balanced Team | Walking, running, dancing and gym in one group week | Collective |
| Everyone Counts | All eligible members of a group of at least two log a valid activity in the same week | Cooperative |
| The Comeback | Record activity following at least 14 full inactive local calendar days after prior activity | Collective |
| High Ground | Gain at least 500 m on one hike | Collective |
| Trail Mates | At least two distinct members record hikes on the same group-local day | Cooperative |
| Through the Seasons | Recorded activity in all four calendar seasons (Northern Hemisphere convention in V1) | Collective |
| Stronger Together | 100 local days with gym entries by two or more distinct members | Cooperative |
| Our Story | At least one calendar year between the first and a later recorded group activity | Collective |

Everyone Counts uses historical membership periods: consider members who were active for the whole week, plus require at least two eligible members; membership changes must not rewrite earlier eligibility. Define this rule in tests. Group anniversaries use actual activity dates, not simply account age.

### Infinite achievement families

- Gym activity count.
- Total walking distance.
- Total running distance.
- Total hiking distance in 1 km units.
- Total recorded hiking elevation gain in 100 m units.
- Total dancing time.
- Lifetime active weeks.

Threshold sequence per applicable unit: `1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, ...` — after the initial values, repeat the 1/2.5/5 pattern at increasing powers of ten. Use integer arithmetic in base units (meters, seconds, event counts), and generate only reached/next tiers. A correction or large import can cross multiple thresholds; each reached tier is a distinct, idempotent unlock. Do not create thousands of static achievements or icons.

Keep definitions versioned in code or seed data with stable keys. Use database unlock records with a unique `(group_id, achievement_key, tier)` key; use tier 0 for unique achievements. The backend determines eligibility. Keep the original four sports fixed for All-Rounders and Balanced Team. Hiking counts toward general participation, weekly quests and variety goals.

## 11. Statistics and metric semantics

Statistics is the only primary section with a scope switcher:

- Group (default) or Personal (current user, not arbitrary comparison against members).
- All activities, Gym, Running, Walking, Hiking, Dancing.
- This week, this month, this year, all time, custom date range.

Active membership is required for either scope. Group statistics use the current group's historical activities, including permitted former contributions. Personal statistics may cover the caller's own records across memberships. Redact other groups' private data.

| Filter | Metrics |
| --- | --- |
| All | Distinct activities, active time, active days/weeks, consistency, activity distribution and time series |
| Gym | Sessions, sets, reps, valid weighted volume; personal exercise-by-exercise load history and comparable PRs |
| Running | Sessions, distance, duration, longest run, personal pace trend |
| Hiking | Sessions, duration, distance trend, longest hike, average speed, total and largest single-hike gain, elevation coverage |
| Walking | Sessions, distance, duration, longest walk |
| Dancing | Sessions, duration, genres, time/session distribution by genre |

### Aggregation

- Count every activity once. Sum recorded durations, distances and compatible measurements across members, including overlapping times. Label combined member time clearly. Count distinct active days and weeks separately.
- Group gym volume and set totals represent combined participant effort and must be labeled accordingly, rather than pretending they are a single person's workout. Only aggregate compatible weighted sets; exclude timed/bodyweight/assistance values from weighted tonnage where inappropriate.
- Calculate personal pace from total time divided by total distance for aggregate periods, not a simple average of per-run pace. Keep the effort ranking accessible from Journey. Never compare fastest members.
- Use each activity’s start timestamp, the group’s local time zone for group date filters and the user’s chosen/current time zone for personal filters. Store UTC timestamps and test boundary behavior.

Use efficient SQL aggregation and modest pagination. Avoid building a data warehouse or advanced analytics engine. Show honest empty states, units and clear graph labels. Never interpret effort points as calories, health or fitness assessments.

## 12. Data model guidance

Exact migrations may evolve, but preserve ownership, historical membership, data integrity and independent records.

| Table / concept | Responsibility |
| --- | --- |
| `users` | Apple identity, display name, account state, current group reference (nullable unique membership enforcement via user row and transactions) |
| `groups` | Name, owner, timezone, fixed customization keys, archived state, optional cached XP |
| `group_memberships` | Historical intervals, roles and stable departure alias per membership, subject to deletion policy |
| `group_invitations` | Hashed invitation codes, creator, expiry, revocation/use status |
| `activities` | Owner, immutable historical group, sport, time, duration, validated type data, retry key and scoring version |
| `workout_exercises` | Ordered performed exercises, selected names and tracking modes |
| `workout_sets` | Ordered sets, tracking mode, reps/load/duration |
| `journal_events` | Group-scoped event order and UTC creation instants. Store read positions per membership. |
| `group_xp_ledger` | Idempotent canonical source rewards and reconciliation |
| `group_achievement_unlocks` | Versioned achievement key, tier, unlock time and optional minimal evidence |
| `weekly_quest_snapshots` | Unique group and local week, generated targets, rule version and derived completion state |
| `personal_access_tokens` | Sanctum tokens |

A user row has a single nullable current group reference; do not place a UNIQUE constraint on the group ID column itself (multiple users belong to the same group). Keep it consistent with the open membership interval within locked transactions and enforce one open interval per user with an appropriate MariaDB constraint or equivalent transactional invariant. Preserve historical intervals.

Use foreign keys, useful composite indexes, bounded field lengths, precise numeric types and explicit deletion behavior. Index group/user activity dates, membership lookup, invitation lookup and achievement keys. Avoid cascading group deletion that unintentionally removes unrelated personal history.

## 13. API and implementation conventions

Use versioned endpoints under `/api/v1`. Resource families: auth/account, current group/membership/invitations, group customization catalogue, activities, private contributions, Journey, statistics, Collection and weekly quests. Add a personal data export endpoint. Use normal REST semantics and consistent error responses.

- Laravel Form Requests for validation; policies and explicit group-scoped queries for authorization; API Resources for response shapes; focused services for progression, statistics and membership transactions.
- Use database transactions where operations span multiple records. Avoid relying on model observers alone for critical cross-resource invariants.
- Never allow mass assignment of owner IDs, group IDs, reward totals, effort scores, membership IDs or roles from untrusted input. Resolve authority from the authenticated user and server state.
- API lists must paginate; validate filters, use parameterized queries, and limit request sizes. Return actionable validation errors, conflict responses for stale state, and appropriate unauthenticated/forbidden/not-found responses.
- Keep frontend API access typed and centralized. Treat the server as authoritative; handle loading, empty, retry, offline and expired-session states. Do not implement complex state management unless required.
- Use the existing Laravel/React ecosystem and small dependencies. No speculative framework or generic repository layers.

## 14. Privacy, security and public release

This application handles personal fitness records. Treat these as sensitive personal data regardless of how the user describes an activity. The app is for recording activity, not diagnosing, prescribing or evaluating health.

### Access

- Private by default. Authenticate and authorize every read/write, including stats, contributions, exports and nested resources. Prevent IDOR and cross-group access.
- Only active members can access journal features. Apply §4 to historical views and privacy exports. Clear cached group content on departure, logout and deletion. Redact other members' private data, including nested resources.
- Use TLS, restricted CORS, rate limits for authentication/invitation attempts, and redact sensitive fields from logs. Keep tokens out of URLs and logs. Review all native storage and WebView boundaries.
- Support direct group reports by members, member reports from the actions menu and reports on activities. Keep reports in a private server queue with no email delivery. Provide ability to report inappropriate shared content and block abusive accounts/interactions, with a documented moderation/support process and timely handling. Keep this minimal and private; no public moderation feed. Blocking must prevent unwanted invites and interactions without exposing another member's data. For unresolved same-group conflicts, offer a safe leave/report path.

### Data rights and account lifecycle

- Provide in-app account deletion and logout through §4. Revoke Apple credentials as applicable and invalidate application tokens. Transfer ownership or archive. Remove the user's personal records, membership attribution, aliases, skull markers and identifying references across all groups. Preserve other members' independent records.
- Retain only safe group totals and milestones from a deleted account where possible. Drop any that could identify the person. Do not retain individual event entries or per-user evidence to reconstruct XP. Document how rebuilds use retained aggregates without counting surviving activities twice. Apply the same rules on restore.
- Personal export includes the user's own activity records, gym details, timestamps and associated data in a portable documented format (JSON is sufficient for V1). Do not export other users' private records or raw authentication material.
- Establish a documented data retention/deletion policy, including backup retention and deletion handling on restores. Avoid collecting unnecessary health, location, contact or demographic information.
- Prepare privacy policy, support/contact URL, terms/content rules and App Store privacy disclosures. Verify current App Store review requirements, Sign in with Apple account deletion/revocation requirements and applicable EU/Luxembourg data-protection obligations before submission; this document is not a legal compliance determination.
- Do not use ad SDKs, tracking SDKs, public analytics or external AI services in V1. Minimize operational logs and define retention.

## 15. Hosting and operations

The owner approved the initial M8 deployment at `https://movetogether.axeyx.com/api/v1`. Follow [the operations guide](docs/deployment.md). Later production changes need approval within their own scope. The owner accepted on-server backups for V1. Keep the existing local backup and monitoring checks active.

Deploy the Laravel API and MariaDB on the existing Raspberry Pi 5 with SSD, using the existing Caddy reverse proxy and bare-metal services. Run PHP-FPM and MariaDB as supported system services with least-privilege accounts. Configure the Laravel scheduler and a database-backed worker only if needed (e.g. reconciliation or maintenance). Keep database access local; expose only necessary HTTPS service endpoints. Do not publicly expose SSH or MariaDB.

- Configure production environment, APP_KEY, disabled debug output, trusted proxy settings, safe filesystem permissions, request limits and database credentials.
- Use a dedicated API hostname chosen by the owner; do not assume or modify existing domains, Caddy sites or services without approval.
- Keep nightly and pre-maintenance backups, encryption, seven-day retention and backup freshness monitoring. The owner accepts the risk of losing both the database and backups with the Pi SSD. Off-site copies and additional recovery drills are outside V1. Before any actual restore, verify integrity and reconcile deletions offline under §14.
- Provide health checks without sensitive details, structured operational logs, disk-space monitoring, and a simple deploy/rollback runbook. Do not run destructive migrations against production without backup and approval.
- Residential hosting is acceptable for initial release, not a high-availability guarantee. Monitor uptime, disk growth, bandwidth and backup health. Move hosting only when evidence warrants it.

## 16. Tests and acceptance criteria

Write automated Laravel feature/unit tests and focused frontend tests for nontrivial logic and critical flows. Use MariaDB-backed integration tests for constraints/transactions rather than relying solely on SQLite behavior. Test native Apple login, Keychain persistence and the iOS build on a real device before release.

### Local development and automated testing

Make the normal edit, run and test cycle independent of Apple accounts, signing, production credentials and physical devices. Keep the React screens, typed API client, Laravel policies, business logic and MariaDB constraints identical to the app. Keep all test helpers outside release artifacts.

- Provide a local command to launch the API and Vite on loopback and open a browser as a chosen fictional user. Support several independent browser contexts at once. A terminal choice is enough. Never add an impersonation endpoint, login shortcut, special header or account switcher to the app.
- Use a development-only CLI helper to mint a short-lived Sanctum token for a fixed fixture identity in a dedicated local sandbox. Pass it privately to the browser automation process and keep it in memory only. Limit it to the local API origin. Clear sessions on logout or expiry and revoke on teardown. No secrets in command arguments, URLs, logs, traces, snapshots, browser storage or build assets.
- Require explicit local/test mode and verify actual database, private storage path and loopback targets before preparing fixtures, issuing tokens or resetting data. Refuse missing, remote or unexpected destinations. With explicit sharedDevice configuration, interactive browser fixtures and the local iPhone may share one persistent development database and private storage directory. Refuse ordinary sandbox scenario resets in that mode. Only explicit owner requests for a full local reset may use the dedicated shared-device reset via `npm run reset` or `npm run fresh`. Verify both local targets and stop the development services first. Keep automated tests on a separate disposable database and private storage directory. Keep production completely isolated. Automated verification may reset only the named disposable test resources. Use restricted database accounts. Never run fixture setup in normal migrations or deployment.
- Use deterministic factories and synthetic entries. Introduce roles and scenarios as their features land. Keep dates reproducible with a controlled test clock. Include empty, populated and boundary cases. Never copy real fitness records or Apple credentials into fixtures.
- Use Sanctum's `actingAs` for focused policy tests. Exercise real bearer tokens for browser journeys, expiry, logout and revocation tests. Test the Apple verification path separately with test keys, signed sample claims and simulated Apple responses. Keep the production verifier intact. Prevent external calls in automated tests.
- Include useful, privacy-safe diagnostics with every feature. Extend the local action trace for new workflows, including failure paths. Record the test run, fixture actor, UTC time, operation, outcome and duration where applicable. Test diagnostic coverage and redaction. Never log raw URLs, headers, payloads, personal content, invitation codes or credentials. Keep local traces bounded, Git-ignored and separate from release artifacts.
- Run critical browser journeys with Playwright against the local API. Use accessible selectors, mobile viewports and isolated contexts for concurrent members. Capture sanitized failure details with scenario and reproduction command. Keep diagnostics local and ignored by Git.
- Verify production-mode builds and deployment packages exclude test helpers, fixtures, alternate authentication paths and development UI. Check that unauthenticated requests stay unauthorized and local switching cannot be enabled by client input or a runtime flag. Test these safeguards against isolated release builds, never against live data.

Document repeatable commands for setup, interactive development, scenario reset, fast checks, full verification and shutdown. Each must run unattended with explicit inputs and report failures through its exit status. Missing Apple configuration blocks only live native checks. Track those checks separately and require real-device evidence before release.

### V1 acceptance scenarios

1. User A signs in with Apple, creates a group and selects a fixed starter avatar. User B joins via a valid invite. Invalid/expired/revoked invites and attempts at second active membership fail.
2. A logs a run; B logs a dance. Both appear in the same group Journey and each owner sees correct personal stats. No personal XP or personal achievements are created.
3. A and B log independent gym workouts for the same time. Both appear in Journey. The group receives two 50 XP contributions. Each person keeps their own measurements.
4. Only current members see the group ranking. Test ties, zero entries, pagination, mixed sports, group bonuses, departure, rejoining and correction. A retry preserves the total and deletion updates it.
5. Repeated submissions and concurrent award evaluation cannot duplicate activities or rewards. A rebuild produces the same progression state as incremental computation.
6. Open an activity from Journey and Activity. Check exact measurements, scoring, pace, tracking modes, exercise and genre choices and corrections and online retry. A fresh form never copies prior values.
7. Verify cold start, generated quest snapshots, history corrections, midnight, year changes and DST. Missed weeks never subtract XP. Test general and sport-specific one-time and infinite unlocks, including multiple tiers.
8. Statistics switch correctly by scope, sport and date. Count independent records and sum member time and distance. Each owner keeps exact values.
9. B leaves. The group retains B's contribution with a stable funny alias and skull. B can only create/join, use Privacy or sign out. Joining another group grants no former-group access or XP transfer. Test ownership succession and archive. Account deletion removes attribution and personal entries from all groups, leaving only safe totals and milestones from B where possible.
10. Reject cross-group reads and writes, arbitrary avatars, forged scores, reward amounts, rank overrides and unknown fields.
11. Exercise logout, export, reporting, blocking, deletion and Apple token handling. Confirm on-server backup freshness. Complete privacy and App Store submission checklists.
12. A clean checkout can be set up and tested from the README; an iOS release build can connect to the configured HTTPS API.

## 17. Implementation order

Deliver small vertical slices, not a giant speculative scaffold.

1. **Foundation:** repository, local MariaDB, Laravel API, React/Capacitor shell, isolated browser and test workflow, native Apple sign-in and secure sessions.
2. **Groups:** onboarding, invites, one-group invariant, historical membership, owner transfer and fixed starter customization.
3. **Activities** — personal logging and detail views, five forms, predefined exercises, gym sets, effort scoring and the private contribution ranking.
4. **Group progression** — base activity XP ledger, infinite levels, reconciliation, rebuild, and Journey level progress. Check that effort changes leave the base XP reward unchanged.
5. **Quests and Collection** — weekly targets, consistency, general and sport-specific achievements, group bonuses and correction handling.
6. **Journey and statistics** — timeline, monthly chapters, scope and date filters, metric aggregates, graphs and personal exercise history.
6.5. **Progress feedback** — effort ranking, progression tuning, creation-ordered history, revision polling, celebrations and highlights.
7. **App release essentials** — V1 export and deletion, privacy, minimal shared-content safeguards, release security checks, native testing and required submission information.
8. **Raspberry Pi deployment and backups** — maintain the approved production isolation, HTTPS, on-server backups and monitoring under §15.
9. **Technical audit and device validation** — see [local audit results](docs/audit.md) and prior owner acceptance. Keep unverified scenarios distinct from passed tests. Verify the eventual release candidate under M14.
10. **Privacy, support and website** — align the app, public pages, data practices and owner-approved disclosures.
11. **Reliability** — check performance and existing monitoring. Use the approved on-server backup policy in §15.
12. **App Store preparation and TestFlight** — prepare store assets, automate checks and uploads, and verify an approved beta build.
13. **Real-world beta** — evaluate stability, privacy, usability and progression with consenting groups. Triage findings and keep V2 separate.
14. **Release candidate and public launch** — resolve blockers, repeat acceptance tests, submit for review, release after approval and check live operation.

### Release automation for M12 and M14

- Freeze V1 feature scope during release work. Use Codex for code, tests, repeatable builds, synthetic screenshots and draft copy. Prefer Xcode tools and the App Store Connect API for supported operations. Skydive is optional for supervised simulator checks or remaining graphical steps. Keep a manual fallback and never rely on unattended GUI access. These tools stay outside the shipped product.
- Follow the five planned command contracts in [PLAN.md](PLAN.md#release-automation-contract). Keep checks and previews safe to rerun. Before external writes, verify the app, team, version, build, destination and intended changes. Check remote state after interruptions. Record sanitized outcomes and stop on ambiguity.
- Preserve `com.axeyx.fitnessjournal`, the Keychain service and separation of development and production sessions. Use a dedicated least-privilege App Store Connect API key for automation, separate from the Sign in with Apple key. Keep credentials outside the repository, client, screenshots, prompts and logs. Leave authentication challenges and agreements to the owner.
- The owner approves legal declarations, pricing, availability and public copy. Obtain scoped approval for uploads and tester distribution, including the recipient group. Require separate explicit decisions for App Review submission and public release of the identified version. Use manual release by default. Never infer publication approval from a successful build, a beta invitation or Apple approval.
- Track upload, processing, beta review, App Review and store availability separately. Record evidence for each completed stage. A rejected or changed binary returns to the relevant tests and approvals. Never ship test accounts, demo bypasses or fixture data.

Prioritize a two-user gym walkthrough through the real UI, API and database before polishing achievement cards. Run it locally with independent fixture sessions, then verify on signed devices before release. Never ship fixture records. A personal-use prototype is not automatically public-release ready.

## 18. Instructions for coding agents

- Read this file before implementation. Inspect the repository and existing code before modifying anything. Preserve user work and existing conventions.
- Treat V1 requirements as the implementation boundary. V2 is a roadmap, not a backlog to implement opportunistically.
- Prefer the smallest coherent solution. Reuse existing components, services and libraries; avoid speculative abstractions and duplicate logic.
- Keep business rules on the backend, frontend types aligned with API contracts, and secrets server-side. Write migrations, tests and documentation alongside behavior changes.
- Validate input, authorization, privacy, idempotency and transaction safety before calling a feature complete. Pay particular attention to contribution ranking, membership transitions, XP corrections and account deletion.
- Run relevant tests, lint, type checks and builds after changes. Report exactly what was run and what could not be verified. Do not claim device tests, deployment or Apple approval without evidence.
- Run local checks yourself. Reproduce failures with the smallest relevant scenario, fix the cause and rerun the affected checks. Continue independent work while Apple setup is pending. Ask the owner only for actions that require their device, account, approval or product judgment.
- Do not deploy, change existing Raspberry Pi services, create paid resources, commit credentials or perform destructive data operations without explicit owner approval.
- Record significant implementation decisions in `docs/` if they affect API contracts, data semantics or future migrations. Ask for approval before altering core product rules; use reasonable documented defaults for minor implementation details.
- Keep a concise README covering local setup, migrations, testing, native iOS setup, environment variables and deployment/backup procedures.

### Remaining owner decisions

- App Store pricing and monetization.
- Exact starter avatar/theme catalogue and V2 cosmetic unlock schedule.
- Decide whether returning members should reclaim former contributions after departure. Review sport balance against representative logs and document which group totals and milestones can safely survive deletion.
- Final XP balancing and achievement wording/thresholds after real usage; initial defaults above are implementable.
- App Store Connect access, final territory availability and beta audience.
- Review any future policy changes, processing locations and required store disclosures before distribution.

**Definition of success:** users can quickly record real activities alone or together, see one coherent group history, improve their own performance, and watch their group accumulate meaningful progress over time — without public comparisons, ongoing content creation or unnecessary complexity.
