# Session and group API

All endpoints are relative to /api/v1. Use JSON and Accept application/json. Account responses include id, display_name, consent and group. A missing membership or permission returns a null group. Bearer authentication is required on account, group and logout endpoints.

| Request | Contract |
| --- | --- |
| GET /health | Public status only. |
| POST /auth/challenge | Returns a random nonce. Pass it unchanged to the native Apple request. Only its SHA-256 digest is stored for five minutes. |
| POST /auth/apple | Send only nonce, identity_token and authorization_code. New accounts start with a null display_name. Signing in preserves an existing name. One atomic database delete consumes the challenge before token verification. A failed attempt requires a new challenge. |
| GET /me | Returns the account, including consent.terms, consent.withdrawn, consent.fitness and consent.revision. |
| POST /me/consent | Send version `2026-12-20`, the latest integer revision and literal boolean fitness=true. Acceptance of this version requires age_eligible=true and age_terms=true unless terms are already current. The client reports eligibility without a signed Apple proof. No dates from clients. Returns the updated account. |
| DELETE /me/consent | Send confirm=WITHDRAW and the latest integer revision. Leaves the active group, erases fitness records across all groups and returns the updated account. Keeps Apple credentials, app session, age and terms confirmation and membership history. |
| PATCH /me | After consent, send only the chosen display_name, 1–60 characters after trimming. |
| DELETE /auth/session | Revoke this bearer token and return 204. |
| DELETE /auth/sessions | Authenticated sign-out across the caller’s devices after Apple revocation. Returns 204. Preserves account, consent and workouts. |

Laravel verifies Apple's RS256 signature, issuer, audience, expiry, subject and nonce. It exchanges the authorization code server-side and checks that the returned ID token identifies the same subject. Apple public keys are cached for an hour. Refresh material is encrypted with the application key. A successful login returns the account and a separate Sanctum bearer token expiring in 30 days. The native bridge persists only that application token. Logout while offline clears local storage but server revocation requires a successful API call.

Errors return message and optional field errors. Expect 401 for invalid credentials, 422 for invalid fields, 429 for throttling and 503 for unavailable Apple configuration or exchange service. Authentication endpoints share ten attempts per minute per IP. Protected calls allow 90 per minute per account. The web development server proxies the same-origin API. Native CORS permits capacitor://localhost.

A stale consent revision returns 409. Refresh the account before another decision. Both choices are required for profile updates, blocks, reports, group and journal routes. Without them the authenticated endpoints available are account status, consent, export, deletion and logout. All protected application routes reject access before field validation. Withdrawing invalidates the active membership period, so an in-flight activity cannot silently recreate records after withdrawal. Re-enabling requires affirmative fitness consent and a new membership.

## Private groups

Create and join require a display name and no open membership. Both return the account, as do edits and departure. The group summary contains an opaque revision for refresh, membership_id, joined_at, name, timezone, emblem, owner, count and invitation. Only the owner sees active invitation metadata (id and expires_at). Use the caller’s membership_id for {period}. Each request checks current membership. An old screen cannot act on a later membership, even in the same group.

| Request | Contract |
| --- | --- |
| GET /group/catalogue | Returns emblems keyed by stable identifier with display labels. Art is bundled locally. |
| POST /group | Send name (1–60 characters), emblem key and creator’s IANA timezone. Returns 201. |
| POST /group/join | Send code in the body. Spaces, hyphens and case are normalized. |
| GET /group/{period}/members?page=1 | Active members only, 20 per page, with period, name, role and self. |
| PATCH /group/{period} | Owner sends name and emblem. The group time zone stays fixed. |
| POST /group/{period}/invitations | Owner receives 201 with id, code and expires_at once. Replaces any active code. |
| DELETE /group/{period}/invitations/{id} | Owner revokes an active invitation. Returns 204. |
| DELETE /group/{period} | Close the caller’s period and return the account without group access. |

Codes contain 80 random bits formatted as four groups of five hexadecimal characters. The server stores only the SHA-256 digest. The issuing client keeps the code in memory across navigation for the same owner, membership and active invitation. Reloading or restarting the app clears it. Codes are single-use and expire after 48 hours. Owner departure revokes outstanding invitations. Creation, joining and invitation issuance each have a separate ten-attempt limit per minute per account. Invalid, used, expired and revoked codes return 422. For a live invitation only, a block initiated by the caller returns 422 with `errors.blocked_member`. A reverse block stays private. A failed join leaves the code usable. Expect 403 for denied access, 404 for an unavailable invitation and 409 for conflicting membership. Refresh /me after a conflict.

MariaDB uniquely indexes the user ID of open intervals. The service updates the user pointer and membership in the same transaction. Existing group changes lock the group before the acting user, then recheck the requested period. The earliest remaining joined_at wins ownership, breaking ties by lowest user ID. owner_since records the promotion. An empty group is archived permanently.

Use the original membership period for future history. On departure the historical member resource exposes only a stable random alias, skull emblem and Former member label. Exclude profile links. Rejoining creates a fresh period. MariaDB enforces uniqueness of departure aliases within each group. Under the group lock, choose randomly among unused names. After all six are assigned, reuse the list with suffix 2, then 3 and so on. The December 14 migration keeps the earliest occurrence of each existing alias and numbers later duplicates in departure order, breaking ties by membership ID. Rolling back removes the index and preserves the repaired names. Account deletion removes this attribution.

## Journal

See [activities, gym sets, contributions and group progression](activities.md) for entry formats, permissions, retry behavior and limits.

## Device development environment

On the original Mac, the phone HTTPS service and loopback browser API share one persistent development database and private storage root. Automated tests always have their own resources. Provide server environment variables privately. Set APP_ENV to a dedicated development environment, APP_DEBUG=false, APP_URL to the HTTPS origin and APP_KEY to an independently generated Laravel key. Set DB_CONNECTION=mariadb, DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME and DB_PASSWORD for that instance. Use a private PRIVATE_ROOT, CACHE_STORE=database, SESSION_DRIVER=array and QUEUE_CONNECTION=sync. Install Composer dependencies and run php artisan migrate on the intended development database.

Set APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY_PATH as described in [Apple setup](apple.md). No Apple key belongs in the client. Keep APP_KEY available to decrypt revocation material. Account deletion requests Apple revocation after committing local erasure.

## Privacy and safety

All paths below require a bearer token. Only reporting and blocking require active membership. Membership selectors are the roster's period IDs. A stale actor period fails with 409. Self and cross-group targets are rejected. Send JSON bodies for mutations. Successful changes return 204.

| Route | Request or result |
| --- | --- |
| GET /me/export | JSON v1 attachment with display name, UTC export time and all personal activities across memberships. Includes activity ID, sport, UTC start, finish, creation and update timestamps, duration in seconds, sport metrics, effort and score version, ordered gym exercises and sets with kg, reps or seconds. No group identity, authentication material, other people's records or retry keys. |
| DELETE /me | Require `{"confirm":"DELETE"}`. Erases the authenticated account and invalidates every session. |
| POST /group/{period}/reports | For a group report, send `{"group":true,"reason":"name"}` with name, abuse, spam or other. The server resolves the current group owner. For other reports include one integer `member` or `activity` and a reason of `offensive`, `abuse`, `spam`, `other` or `group_name` (current owner only). |
| POST /group/{period}/blocks | Send the target membership as `member` with `confirm` equal to `LEAVE`. Block and departure commit together. |
| GET /me/blocks?page=1 | Twenty per page. Only the caller's block IDs and UTC creation times are exposed. |
| DELETE /me/blocks/{block} | Remove the caller's block without granting membership. |

See [deletion, review commands and release checks](privacy.md). No public moderation endpoints exist.
