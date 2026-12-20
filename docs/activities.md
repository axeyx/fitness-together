# Activities and private group contributions

All endpoints use Sanctum and the prefix `/api/v1/journal/{period}`. Pass the current caller’s membership_id from /me. Recheck /me on 401, 403 or 409. A new membership opens an empty history for a new group. Personal history resumes across memberships only after joining a group. Each activity is independent. One visible account poll runs four seconds after completion, with exponential backoff to 32 seconds after failures. The revision combines the group version, group-local day and caller’s read positions. Visible views refresh after a revision change, local save, foregrounding or reconnect. A removed detail returns to history. An open form keeps its inputs and revision.

| Method and path | Contract |
| --- | --- |
| GET /activities | The default group history is ordered by descending creation ID, 15 per page. Use page and scope=mine for personal history. |
| POST /activities | Submit a complete entry and a new UUID retry_key. Returns 201 with the detail in data. |
| GET /activities/{id} | Read an authorized detail. scope=mine requires ownership. Only the owner sees revision and effort. |
| PATCH /activities/{id} | Replace the sport and measurements using the current revision and a fresh retry_key. |
| DELETE /activities/{id} | Send revision. Returns 204. The author alone may change or delete an entry. |
| GET /journey?timezone=Europe%2FLuxembourg | Up to 15 events, newest first. Each chapter includes full monthly totals, even when it spans pages. |
| GET /statistics | Group totals for the current week by default. See [reporting rules](#journey-and-statistics). |
| GET /collection | Group achievements, tiers, unlock dates and bonus rates. |
| GET /contributions?window=week&page=1&history=1 | Group progression, updates and up to 20 active members by total effort. Use window=lifetime for Since joining. |
| POST /seen | Send area (journey or collection) and through (the latest event ID received). Advances only the caller’s membership cursor. Returns 204. |

## Storage and validation

- Send completed_at in UTC with whole seconds, for example `2026-12-14T11:15:00Z`, seconds as an integer from 1 to 604,800 and sport. The server derives the start. The optional local finish picker defaults to the save time for new entries. Blank or unchanged edits retain the original instant, including seconds. Retries reuse the submitted timestamp. Earlier and future times are accepted. Active membership at creation determines attribution regardless of the activity date. Edits never reassign the record. No owner, group, rank, score or unknown fields are accepted.
- No sport accepts location fields. The December 20 migration permanently removes stored activity locations and reconciles the retired City Explorers milestone, its 100 XP and affected timeline events. Apply it before serving requests or reopening a restored database. Time zones remain for calendar calculations.
- Walking, running and hiking take 1–10,000,000 integer meters. Speed does not block saving. The client converts km to meters with up to three decimals. Speed uses meters × 3.6 / seconds. Run pace uses seconds × 1,000 / meters rounded to the closest second.
- Hiking accepts optional `ascent_m` from 0 to 100,000 whole meters. This is total uphill gain. Omission means unknown. Zero records a flat hike.
- Dancing requires a predefined genre.
- Gym accepts 1–30 ordered exercises. Each contains a predefined `name`, `mode` and 1–30 ordered sets. Each non-timed set takes 1–1,000 integer reps. Weighted and assisted sets require 0.01–2,000 kg with at most two decimals. Bodyweight allows omitted or zero added kg. Timed sets take only 1–86,400 integer seconds apiece. Only weighted mode contributes to comparable volume. Names and tracking modes are stored with the workout. A change of mode starts fresh set inputs.

## Effort formulas

Version 2 computes a rounded integer for each activity. Let h be actual hours, v be km/h and c be ascent in meters per hour (zero for scoring when omitted). Multiply the sport rate by `min(h,2) + ln(1 + max(0,h−2))`. Very short entries may round to zero. These points are a participation estimate, with diminishing returns for extreme values. No physiological accuracy is implied.

| Activity | Rate |
| --- | --- |
| Walking | `28 + 112v² / (25 + v²)` |
| Hiking | `35 + 80v² / (16 + v²) + 35c / (300 + c)` |
| Running | `45 + 110v² / (49 + v²)` |
| Dancing | 100 |
| Gym | `40 + 110W / (W + 15h)` |

A one-hour hike of 4 km scores 75 effort or 93 with 300 m ascent. Speed and climb have diminishing returns. The same 50 base XP applies either way.

W sums every set. Timed sets contribute `2s / (45+s)` for seconds s. Other sets contribute `2r / (10+r)` for reps r, multiplied by a mode factor. With k kilograms, weighted uses `0.65 + 0.7k/(40+k)`, bodyweight uses `1 + 0.35k/(20+k)` and assisted uses `0.55 + 18/(40+k)`. For one hour, walking 5 km scores 84, running 10 km scores 119, dancing scores 100 and 15 weighted sets of ten reps at 40 kg score 95. The migration rescores existing records. Review the distribution with real sessions before release.

## Exercise and dance choices

The client and API share [one bundled catalogue](../backend/app/Journal/catalogue.json). The gym list contains all 897 names from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/blob/main/dist/exercises.json), released under [the Unlicense](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE). Only the name strings are included, sorted alphabetically, followed by Other. Source JSON SHA-256 `92bc8e1dc8f083023edfdf3e10eae7e829e9f64d3d3631d7d268b438b38dc248`.

Search runs locally on exercise names. Each word can match part of the name in any order, ignoring case and punctuation. The picker offers up to eight matches and Other. Only complete catalogue labels are submitted. Search queries, equipment, instructions and images are never sent. Treat the labels as stored values and migrate records before renaming a choice.

The December 20 migrations permanently drop notes and per-entry time zones. They match existing labels ignoring case and outer spaces, replacing unknown labels with Other. Deploy with an updated client. Older requests containing either removed field fail validation. UTC instants, measurements, sets, effort and XP are unchanged. Other counts in totals, including weighted volume, but unrelated movements cannot share a personal load record. Group calendar rules still use the group time zone. Personal reports and Timeline use the viewer’s zone for the request only.

The client submits online and retains an unconfirmed request only in the open form. A group lock serializes submissions and departures. A unique per-user receipt records the retry key, digest and activity reference. Replaying a successful request returns the current entry without rewriting it. Conflicting reuse, deleted targets and stale revisions return 409. Deletion nulls the receipt reference to prevent accidental recreation. Account erasure deletes these receipts.

Group members can see active members’ measurements. Former membership periods display the stable departure alias and skull. The owner can still manage their own earlier records through My history when in a group. Edits preserve the historical group and original membership ID even when the recorded time changes.

## Private contributions

Journey calls `GET /api/v1/journal/{period}/contributions` with the caller’s open membership ID. The server verifies membership and derives the group. It returns `data` rows containing only `name`, `self`, `effort` and `rank`. The `meta` object gives `last_page` and `activity_xp`. The local trace records `group.contributions` without member names or amounts.

Every activity adds 50 base XP to the group ledger. Ranking separately sums effort for the active membership. This week filters activity starts using the group’s Monday boundaries. Since joining includes even earlier dates logged under this membership. Edits update scores, deletions remove them and retries have no effect.

Rank before pagination with ties (1, 1, 3) and break display ties by name then membership ID. Include zero totals. Departure removes the row and preserves group history. Rejoining begins at zero. No XP or bonuses enter the ranking.

Journal writes accept at most 256 KiB. Each activity operation allows 20 writes per minute per account.

## Group XP and levels

The contributions endpoint returns the ranking and a `progression` object together under the same membership check and group lock. At 250 XP it returns the following values.

```json
{"lifetime_xp":250,"level":2,"level_xp":150,"level_cost":200,"remaining_xp":50}
```

The server sums the group ledger on read. Level L costs `100L + 5(L−1)(L−2)` XP. Its lifetime threshold is `50L(L−1) + 5(L−1)(L−2)(L−3)/3`. At six sessions plus one weekly bonus (450 XP per week), a group starting at zero reaches level 6 after four weeks, 18 after 52 weeks and 34 after 260 weeks, ignoring achievement bonuses. Integer binary search finds the highest reached threshold without floating point rounding or a table of levels. At a threshold, progress resets to zero within the new level. Inactivity has no effect.

The ledger primary key combines group, source type and source ID. M4 uses the activity ID with type `activity`. The migration imports every existing record under its original group, including archived groups and former members. Creation and edits upsert one award under the same transaction as the workout. Deletion removes it. Replaying a retry receipt leaves the ledger untouched. Historical corrections lock both the original and current group in ID order. A former member's awards remain in the lifetime total.

Each membership has separate Journey and Collection read positions. The updates object returns the latest event ID, unseen count, unread XP delta, up to 12 recent events and newly earned achievement keys. A save or remote change triggers one consolidated summary. A return with unread progress shows a catch-up summary. Opening Collection highlights and animates fresh cards. Only Milestones shows an overall count. Every reward uses the same bottom card, with a blurred backdrop and a shrinking timer along its lower edge. Tap × to close early. Touches elsewhere have no effect. Routine rewards stay up for 4.2 seconds, level changes, milestones and catch-up summaries for 8.5 seconds. Reduced motion removes confetti and entrance effects and steps the timer. The iOS app plays a short bundled effect through System Sound Services. Browser playback can be blocked before the first interaction. Traces record `group.seen` and `group.level-up` without workout data.

### Reconciliation

Run `php artisan progression:rebuild --check` from the backend using the intended environment, or `./dev xp check` from the repository root for local development. The command checks each group's activity IDs, award count and amounts, so an incorrect source with an equal total is detected. It takes a shared group lock, makes no ledger writes and exits 1 on differences. Inspect errors separately.

To repair, run `php artisan progression:rebuild` or locally `./dev xp rebuild`. This reconciles activities, quests, achievement awards and the cached summary in one exclusive transaction per group. Saved targets remain fixed. The rebuild applies the configured activity rate to all historical entries. Treat a future rate change as a deliberate rebalance and verify afterward. The command logs only the mode and aggregate counts. No public repair endpoint exists.

## Weekly quests and Collection

Apply the M5 migration before running the new API. Existing groups initialize on the first Journey or Collection read, before an activity mutation or with `progression:rebuild`. An untouched group can show a difference on a dry run at rollover until one of these occurs. The two reads use the existing journal authorization and take the group write lock to serialize rollover. Subsequent polls use the cached summary. The server recalculates from that group's ordered activity facts on writes and week changes. This trades linear processing on edits for a simple correction path in small groups. Monitor the duration of `progression.goals` before optimizing. Local traces use `group.contributions` and `group.collection`, including response status and duration.

- `GET /contributions?page=1&history=1` adds `weekly`. Its `quest` contains the local Monday, version, activity target, optional sport, actual count, sport completion flag and nullable completion day. The `xp` value applies to the whole set. The `history` and `last_page` fields cover past completed weeks, eight per page. The `consistency` fields active, run and best count weeks. A quiet current week preserves the prior run through Sunday.
- `GET /collection` returns unique_xp, tier_xp and 20 cards. Each card includes a stable key, repeatable flag, current value, target and reached tiers with group-local qualification dates and UTC created_at for local display. No contributor identities appear. A unique award uses tier zero. The server saves one row per group, achievement key and tier. Quest and achievement ledger entries reference their respective row IDs and never enter the ranking.
- Sort by UTC activity start and then activity ID. Use local calendar days in the group's IANA zone. Weeks start Monday at midnight and end at the next Monday, including 167- and 169-hour weeks. The first partial week has a quest but never contributes to a later average. Before a change, generate missing snapshots through the current week using the previous four complete weeks, counting empty weeks. Round the average up and clamp to 1–14. With at least two sports, require one entry in the most frequent sport, sorting tied keys alphabetically. One entry can satisfy both. Replaying a correction can change progress and completion dates. Saved targets never move.
- After four full weeks and eight or more entries in that window, ISO week number modulo five chooses a secondary goal. In order, use active days (maximum five), total minutes (180), sports (two), contributors (two, only for groups with at least two active members) or effort (400). For days, minutes and effort round the four-week average up. For sports and contributors count distinct values across the window. If the result is below two, use the usual sport fallback. Saved rules, including older versions, stay fixed even after departures.
- Backdated records count for lifetime achievements and consistency even before group creation. Quest history starts in the creation week. Future-dated records count as logged for activity XP and activity-based awards. Weekly snapshots and active-week counts advance only through the current local week.
- Each completed set adds 150 group XP. Each one-time unlock adds 100 and each reached repeatable tier adds 50. For example, 5,000 meters of running reaches 1 and 5 km for 100 XP. At 4,999 meters only the first tier remains. Walking and running use 1,000 meters per unit, dancing uses 3,600 seconds, and gym and active weeks use counts. Compare exact integers before formatting.
- Hiking distance tiers start at 1, 5, 10 and 25 km. Total ascent starts at 100, 500, 1,000 and 2,500 m. High Ground requires 500 m on one hike. Trail Mates requires hikes by two people on one group-local day. All-Rounders and Balanced Team retain the original walking, running, gym and dancing requirements. Version 3 of the cached group summary refreshes these cards on first access. Update older clients before using new sport and achievement keys.
- Same-day cooperation counts distinct user IDs across membership periods. Everyone Counts checks the exact membership periods covering the whole week, requires at least two and unlocks on the following Monday. Joining midweek does not add a requirement for that week. The Comeback needs 14 complete intervening dates, so Jan 1 to Jan 16 qualifies. Seasons start Mar 1, Jun 1, Sep 1 and Dec 1. Our Story uses a local calendar anniversary, so Feb 29, 2024 reaches one year on Feb 28, 2025.

## Journey and statistics

Both reads require the caller’s current membership period. The server derives the group and account from the session and sends private, non-cacheable responses. The account poll triggers data reads only when the revision changes. Traces record only the operation, actor, run, UTC time, status and elapsed time.

Timeline uses increasing group event IDs, newest first. The server inserts each activity before resulting awards, including when UTC times tie. Pass the previous response’s `next` as `before` to fetch older events. Edits preserve existing event positions. Removing a qualifying source removes its associated events. Each level crossing adds zero XP. Monthly chapter totals use event creation instants in the viewer’s IANA zone. Statistics and challenge qualification continue to use actual workout start times.

Legacy activities retain their recorded creation times. Old awards had only a local date, so migration estimates those instants at local day end capped at migration time. Previous level crossings are reconstructed using the new curve. Existing members start caught up. New events use the server clock in UTC with microseconds. The timeline is derived from the ledger.

### Statistics filters

| Query | Options |
| --- | --- |
| `scope` | `group` or `mine`. Personal includes only the caller's records across memberships. |
| `timezone` | Required IANA zone for `mine`. Group always uses the group's zone. |
| `sport` | `all`, `gym`, `running`, `walking`, `hiking` or `dancing` |
| `range` | `week` (Monday start), `month`, `year`, `all` or `custom` |
| `from`, `to` | Inclusive local dates as YYYY-MM-DD for `custom` only. SQL compares UTC starts against the first midnight and the exclusive next midnight after the end date. |
| `page` | One-based page of ten dance genres or personal weighted exercise results. Filters always apply to the full summary. |

Combined time sums overlapping entries. Days and Monday-based weeks count once per local period. Consistency uses the existing completed and current week rules within the filter. Daily, monthly or yearly buckets include empty intervals between the selected bounds. All-time charts span the first through last matching start. Missing pace stays empty. Aggregate pace uses total elapsed seconds divided by total kilometres.

Hiking statistics include distance and longest hike in meters, a distance series, and total and highest recorded gain (`ascent_m`, `max_ascent_m`). Both gains are null when no hikes have gain data. `ascent_count` counts hikes with a measurement including explicit zero. The client calculates average speed from total distance and total time.

Gym counts all sets and recorded reps. Only weighted sets add load times reps to volume. Personal history shows the maximum weighted load per exercise per workout and the record for that exercise over the entire selected period. Only named exercises qualify for load history. No individual rankings or effort values are included.
