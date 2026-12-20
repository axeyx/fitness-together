# Privacy and support · M7 and M10

**Published 19 December 2026.** [Privacy notice](https://movetogether.axeyx.com/privacy) · [Support](https://movetogether.axeyx.com/support) · [Terms](https://movetogether.axeyx.com/terms). The controller is Abdelaziz Khabthani, Luxembourg. Axeyx is a personal brand. Contact [hello@axeyx.com](mailto:hello@axeyx.com).

## Data handling

| Data | Purpose and visibility | Lifetime |
| --- | --- | --- |
| Apple subject, encrypted Apple refresh credential, account name | Identify the owner and revoke access. The display name is shared within the group. Users choose their own display name after consent. No Apple name or email is requested. Existing names remain editable under Privacy. | Account lifetime. Failed Apple revocations keep only an encrypted credential in a separate retry table until success. |
| Age, terms and explicit fitness consent | After authentication, require Apple’s 13+ result on iPhone and separate age/terms and fitness choices. Save UTC decision times, version and revision. Do not collect a birth date. | Account lifetime. Withdrawal clears the active grant, keeps the last withdrawal timestamp and increments the revision. |
| App session | Bearer authentication. Keychain on the unlocked iPhone, hashed server token. | 30-day validity, revoked on successful sign-out or deletion. The scheduler prunes expired hashes daily. |
| Membership, invitations and icons | Access, group identity and history. Single-use invite hashes expire after 48 hours. | Membership history until account deletion. Issuer deletion removes their invite records. |
| Entries, selected exercises and genres, measurements, timestamps and effort | Journal, group history, statistics and progression. Members see activity details and aggregate effort ranking. Only the owner sees individual scores. | Until removed or consent withdrawn. Leaving replaces attribution with an alias. Small groups may recognize entries. Deletion removes entries across memberships. |
| Reports and blocks | Safety. Report reason and internal references are available to the operator. Other users cannot browse reports. | Resolution deletes the report. Removal of a referenced activity or account cascades. Blocks last until lifted or either account is erased. |
| Troubleshooting | Status, operation and elapsed time. No credentials, report bodies or workout content. | 14 daily application log rotations. Caddy records network identifiers, request paths, client metadata and status. Query strings, authorization, referrer and cookie headers are filtered. The host journal is configured for one month and 200 MB. Check separate incident and dashboard retention. |

An export is an unencrypted JSON copy. iOS protects the temporary file while the device is locked, then removes it after sharing or on the next launch after interruption. The recipient controls saved copies. Browser downloads remain on the device.

### Withdrawal, deletion and recovery

Privacy → Withdraw fitness consent → Withdraw and erase activities locks all affected groups and the account, leaves the group, transfers ownership or archives it, deletes issued invites, activity requests, activities and dependent details, and rebuilds progression. Other entries, historical membership dates, blocks, account credentials and the signed-in session survive. Resume journal only asks for fresh fitness consent and grants no group access by itself. Handle offline restores by reconciling withdrawals as well as account deletions.

Confirming deletion is permanent. The service locks historical groups and the account, transfers ownership to the longest-serving remaining member or archives an empty group, removes all tokens, reports, blocks, invitations issued, activities, exercises, sets, retry receipts and membership attribution. It reconciles the XP ledger, events, goals, consistency and cached cards in the same transaction. The original targets of frozen group quests stay fixed. Only progress substantiated by surviving entries counts. There is no separate per-user balance or archive of deleted workouts, and previous group levels can decrease.

After commit, the service sends the refresh credential to Apple. A network failure leaves the account erased. The Laravel scheduler retries hourly when enabled. Run `php artisan privacy:retry` for a manual pass. A nonzero exit requires operator attention. Check Apple configuration and retry without logging tokens. Monitor pending failures, especially before rotating the application key. Never dump report records, credentials or retry payloads. The scheduler is enabled. Encrypted local backups retain seven days. Prove deletion replay before putting a restored database online. See [operations](deployment.md).

## Private moderation

1. Open Settings → Report group for a group concern, including its name. Owners can edit their own group. Open Settings → Members → … to report or block a member. Activity details also support reporting another member’s entry. The member flow provides a separate confirmed Block and leave group action. Ownership can transfer. A blocked pair cannot share any active group, including through a third member’s invitation. Unblocking in Privacy does not rejoin a group.
2. Restrict command access to authorized support operators. Review pending reports and the support inbox at least daily, prioritize threats immediately and aim to act within 24 hours. Never disclose who submitted a report. A report references the current content, so edited or deleted material may no longer be present.
3. From the repository root, `./dev reports` lists pending development cases. On the configured server, from the backend directory, run `php artisan reports:list` and inspect a specific case with `php artisan reports:show 42` on a private terminal. Do not copy the text to a log. The example ID is illustrative.
4. After review, choose one action. `php artisan reports:resolve 42 dismiss` closes the report. `redact` resets a reported name or replaces reported exercise and genre labels with Other, preserving measurements. `restrict` also revokes sessions, ends the target's active membership and prevents group creation and joining. The account retains access to Privacy. Verify the outcome. Handle corrections or appeals through support.
5. The local phrase filter covers selected English abuse and threats. Review misses and false positives, especially for other languages. There is no email delivery. The restricted monitoring panel shows ID, UTC time, type and reason to the administrator.

## M10 disclosure review · 19 December 2026

The 20 December draft changes eligibility to 13+. Review regional availability and parental consent before distribution. Apple handles authentication. The journal is hosted in Luxembourg. GoDaddy supplies the support mailbox accessed through Outlook. DNS confirms Microsoft mail routing.

**Publication decisions**

- The notice uses contractual necessity for account, group and requested support functions, explicit consent for fitness processing and sharing, legal obligations for accountability and legitimate interests for abuse prevention. Document necessity and the balancing assessment. Review jurisdiction-specific requirements and whether a data protection impact assessment is necessary before distribution.
- The two affirmative choices happen after authentication on the first connection, including restored legacy sessions. No user was opted in by migration. The consent screen blocks access to normal app views. Public links and Account options for export, deletion and sign-out remain available. After withdrawal the locked screen offers Resume journal, which reopens only the fitness choice when terms are current. Review consent against [EDPB guidance](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-052020-consent-under-regulation-2016679_en) and [Apple §5.1.1](https://developer.apple.com/app-store/review/guidelines/#privacy).
- Delete support conversations 90 days after closing a case unless law requires retention. This is an operator task. Record the closure date, review due conversations daily and verify provider retention and recovery settings. Check Microsoft, GoDaddy, Apple and CrowdSec processing locations, safeguards and applicable transfer terms. The server monitor defaults to 90 days of daily reports.
- Abdelaziz Khabthani reviews the queue and inbox daily and aims to resolve reports within 24 hours. Record rights requests, verification, deadline and reply privately. Review other relevant account data beyond fitness exports. Respond within one month, notifying the requester of justified extensions and remedies. Escalate suspected breaches promptly under GDPR Articles 33–34.

**Store handoff**

Use the [Apple privacy definitions](https://developer.apple.com/app-store/app-privacy-details/). Draft linked data for app functionality includes Name, User ID, Fitness, Other User Content and applicable Customer Support and Email Address data. Review Health if health status is revealed, retained diagnostics, security identifiers and usage logs. Check the optional support exemption against actual practice. No ad use or tracking is intended. Check manifests and the actual distribution archive before declaring answers. Match [App Store age settings](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/) to the 13+ terms.

## Submission checklist

- [ ] Verify required business disclosures, applicable transfer arrangements and legal bases across launch regions. Review [GDPR articles 5, 6, 7, 9, 13, 15–22, 32 and 35](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) and [CNPD guidance](https://cnpd.public.lu/en/particuliers/faire-valoir.html). Publication does not certify legal compliance.
- [ ] Verify rights requests privately using proportionate identity checks. Route access, correction, erasure, restriction, portability and objections to support. Document deadlines, escalation and the applicable complaint authority. Never ask for Apple passwords or keys.
- [ ] Review [App Review Guidelines §§1.2 and 5.1](https://developer.apple.com/app-store/review/guidelines/), [in-app account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [Apple token revocation](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple). Test two distinct native Apple sessions on a test API, including revoked access, Keychain cleanup, sign-in again and Apple revocation using a disposable account approved for deletion.
- [ ] Candidate [App Store privacy answers](https://developer.apple.com/app-store/app-privacy-details/) include linked name, user ID, fitness information and other user content for app functionality. Assess support data, health data and diagnostics against actual collection and retention. Verify all embedded SDKs, manifests and tracking answers. No advertising or tracking is intended.
- [x] Local Chrome, WebKit and signed iPhone-only Release inspection passed in the [technical audit](audit.md).
- [ ] Check the actual distribution archive, age rating, entitlement, device family, manifests and live URLs again before submission.
