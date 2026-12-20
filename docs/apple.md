# Apple sign-in setup and device checks

## 1. Identify the team

Open [Apple Developer Account](https://developer.apple.com/account/) and look for Membership details. Use the Team ID of the intended Apple Developer Program membership. A Mac can have multiple valid development certificates, including personal teams. In Xcode → Settings → Accounts, sign in personally and check that the same team appears. Never paste passwords, Apple verification codes, private keys or session tokens into chat.

## 2. Choose the app identifier

The project uses `com.axeyx.fitnessjournal`. Xcode obtained an explicit development profile for this ID on 13 December 2026. The signed Debug binary and profile both contain the Default Sign in with Apple entitlement. The team is set locally in the Git-ignored `frontend/ios/App/Signing.local.xcconfig`. On a new Mac, create that file with one line, `DEVELOPMENT_TEAM = YOUR_TEAM_ID`, using your actual team ID. The visible product name can change independently. [Apple fixes the identifier after the first App Store Connect build upload](https://developer.apple.com/documentation/BundleResources/Information-Property-List/CFBundleIdentifier).

Use the exact value `com.axeyx.fitnessjournal` in all three places.

- `appId` in `frontend/capacitor.config.ts`
- The App target's Bundle Identifier for Debug and Release in `frontend/ios/App/App.xcodeproj`
- The backend's `APPLE_CLIENT_ID` for native sign-in

## 3. Prepare the development build

Development signing is configured on the original Mac. To reproduce it on a new Mac, open the Xcode project and select the blue App project, then **TARGETS → App → Signing & Capabilities**. Select the correct team and automatic signing. Check the identifier and the Sign in with Apple capability. The entitlement is already in App.entitlements. Check [the Apple configuration guide](https://developer.apple.com/documentation/xcode/configuring-sign-in-with-apple). Automatic signing can register devices or identifiers, so verify the team before proceeding.

Use [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list) to verify an explicit App ID with that identifier and Sign in with Apple enabled as a primary App ID. Avoid duplicating an identifier Xcode has already registered. Use the native App ID for this iOS-only flow.

## 4. Connect an isolated HTTPS development API

Use a development instance with a separate MariaDB account, private storage path, HTTPS and an address the iPhone can reach. The loopback service disables Apple login. With sharedDevice enabled, it accesses the same development database and private storage as the phone API. Do not expose it or put production credentials in it. Use [the API configuration notes](api.md). No Pi, DNS or proxy change is part of local setup.

Create a [Sign in with Apple private key](https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key) associated with the primary App ID. The owner should save the downloaded .p8 file securely outside the checkout and webroot, readable only by the API service. Keep a protected backup. Set the key ID, path, team and client on the API server. Laravel signs a short-lived client secret for [the Apple code exchange](https://developer.apple.com/documentation/signinwithapplerestapi/generate-and-validate-tokens).

Set the public API URL in the frontend build environment, run the web build and Capacitor sync from the README, then select your trusted, unlocked iPhone in Xcode. Enable Developer Mode if prompted. Run the App scheme after checking the signing summary. Approve sign-in yourself.

## 5. Device verification and follow-up checks

- [x] First and returning Apple sign-ins used one account.
- [ ] Verify on a device that Apple sign-in requests no name or email. Test cancellation, retry, choosing a nickname after consent, editing it under Privacy and signing back in.
- [x] Two launches restored the original session. Logout removed that token. Signing in again issued one fresh token.
- [ ] Check expiry and a cold launch while signed out on a device.
- [x] Confirm the signed application identifier, Apple entitlement, HTTPS origin and server audience agree. Record build, device model and iOS version without credentials.

The project uses Capacitor 9.2.0 and its Swift Package Manager integration. The app-local JournalSession bridge implements CAPBridgedPlugin and registers in capacitorDidLoad using registerPluginInstance. The installed Capacitor sources and Xcode compilation were used to check these APIs. AuthenticationServices obtains the Apple credentials. Security stores the Sanctum token with WhenUnlockedThisDeviceOnly accessibility. Bridge logging is disabled. Browser and mocked bridge tests do not establish device behavior.

## Local device test on 13 December 2026

The signed Debug build reached the Mac over private Wi-Fi and completed Apple sign-in on an iPhone 13 Pro Max running iOS 27.2. Since December 14 the phone and interactive browsers on this Mac use one persistent local MariaDB database and private storage root. Automated testing remains separate. The Apple signing key and device secrets are outside the checkout under the owner's Library/Application Support/FitnessJournal directory. Keep an encrypted backup of the Apple key.

The following commands are **specific to the original Mac**. These local helpers are Git-ignored. Run them from the repository root.

- Start the two-hour API session with `node .local/phone/start.mjs` when stopped. Leave the Mac awake on the same trusted Wi-Fi as the iPhone. The HTTPS listener is bound to the Wi-Fi address on port 18773 and forwards only the session, health, account, group and journal routes to a loopback PHP process.
- Stop it early with `sh .local/phone/stop`. The app needs the API for session checks and login.
- A change of Wi-Fi address requires rebuilding and reinstalling the device app. The app-specific development certificate is temporary. The Debug bridge validates the certificate chain and hostname against a local anchor for the configured host and port. No device-wide root certificate is installed. The anchor and local network purpose string are supplied through a private Debug build plist. Ordinary builds omit them.
- To rebuild the local development app use `bash .local/phone/build`. This syncs local web assets. Before a different build, rebuild and sync again with the correct VITE_API_BASE_URL. Keep all development keys, local IP addresses and fixture tools out of release artifacts.

## M2 device checklist

Restart the local helper after a route change. Alex and Emma can each redeem a distinct device invitation in shared development mode.

- [ ] Create a group and verify the emblem and time zone after a cold launch.
- [ ] Test Copy code and the iOS share sheet, including cancellation. The native copy action sets a ten-minute pasteboard expiry. The server code remains valid for up to 48 hours.
- [ ] Replace an unused invitation, redeem the new code on a second development account, verify automatic membership and owner updates and confirm no journal access after departure.

## M3 device checklist

The original Mac’s ignored phone build helper migrates the shared development database. Restart the helper after rebuilding to pick up the journal routes and request limits. Run the signed build with the private Debug plist. An ordinary generic Debug build verifies compilation and signing only.

- [ ] Log a walk immediately after joining with Finished at set to Now. Backdate another entry, check 12-hour and 24-hour display, and verify local time after a cold launch. Check narrow layouts for sideways scrolling.
- [ ] Use the decimal keyboard, search by partial exercise name, select a suggestion above the keyboard and check Other in both lists, reorder sets and correct a load. Check the keyboard and safe areas on a small screen.
- [ ] Interrupt connectivity, retry the same open form and confirm one entry. Verify a new form is empty.
- [ ] Verify a second account can view the activity without owner controls or effort. Check that leaving removes access and replaces the departed member’s attribution.

- [ ] Verify both weekly and since-joining effort rankings refresh after a second member logs or removes an activity. Confirm the packaged app requests no camera or library permissions.

## M6 device checks

The local HTTPS journal allowlist includes the read paths `journey` and `statistics`. Restart the private service after changing that list. Check the Journey month header, open an activity, then go back and verify the timeline position. On Statistics, switch between Group and Personal, select a sport and test both custom dates with the iOS picker. Verify chart labels and View data in both appearances.

## M7 device checks

The local HTTPS proxy must also allow `me/export`, `me/blocks` with pagination, `me/blocks/{id}`, and `group/{period}/reports` and `group/{period}/blocks` under the API prefix. The original Mac helper includes these routes. Restart the helper after route changes.

Run the two-person Apple walkthrough against an isolated HTTPS test API. Check signed-in and ungrouped Privacy, share/cancel an export, verify the protected file disappears, report and block, check the invitation restriction and remove the block. Only use an authorized disposable test account for irreversible deletion. Verify old tokens fail, the device stays signed out across relaunch, and Apple revocation completes. Keep production and personal accounts out of this check.

## TestFlight credential checks

The updated JournalSession stores the returned Apple user identifier with the app token in a single origin-scoped Keychain item. Only the identity token and authorization code establish identity on the server. Legacy bearer-only installations must sign in once. A missing or transferred credential signs out this installation. A revoked credential on startup, foreground check or native notification locks the app and requests sign-out on all devices. A check error requires retry and preserves the saved credential.

The backend independently checks the latest encrypted Apple refresh token for accounts with active sessions at 02:15 UTC daily. It clears an explicitly rejected grant and all its sessions under a user lock. Network and service failures keep sessions intact and produce aggregate warnings. No Apple webhook registration is required. If the device cannot reach the server, other sessions may continue until the next successful check. See [Apple verification](https://developer.apple.com/documentation/signinwithapple/verifying-a-user).

1. Use a disposable Apple account on two TestFlight devices. Verify upgrade, fresh sign-in, relaunch and ordinary logout on just one device.
2. With both signed in, stop using Sign in with Apple for Move Together in Apple settings. Check the foreground app, a backgrounded app and cold launch. Confirm the journal closes and the second device loses access on its next successful account check after the server invalidates sessions.
3. Repeat with the app closed and offline. Reconnect and verify the scheduled check separately before reauthorizing. Verify new sign-in restores the same account and journal. Record only build number, OS, timing and outcome.
4. Separately test fitness consent withdrawal, export and account deletion with explicit approval for the disposable account. Verify a second session cannot read the deleted account. Never use a real member’s journal for deletion testing.

## App Store age rating

The owner reported a calculated content rating of 9+ in App Store Connect. The current terms and native age check require 13+. [Sign in with Apple](https://support.apple.com/en-us/102609) is the only login method. Apple generally prevents children under 13 from creating new sign-ins. The threshold varies by region and managed accounts are exempt.

For the current terms, use [Age Categories and Override](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating) in App Store Connect and select **Override to Higher Age Rating** at 13+. Verify the resulting regional ratings before submission. Apple requires an override when the EULA sets a higher minimum than the questionnaire result.

Supporting ages 9–12 would require a compatible account flow and verified parental authorization where applicable. Keep the M10 review open for older minors too.

## Declared Age Range

The iOS target includes the [Declared Age Range entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.declared-age-range). Verify it in the signed app and provisioning profile before distribution. Test on iOS 26 or later with Apple sandbox accounts below 13, exactly 13 and older. Check declined sharing, family restrictions, offline retry and older iOS. Only a lower bound of at least 13 opens the two unchecked choices. Confirm public links, export, deletion and sign-out remain available while locked.

The 20 December notice supersedes the previous consent. Check a restored session, an account that previously withdrew and a fresh sign-in. A withdrawn account must explicitly resume. Current acceptance survives relaunch and ordinary fitness withdrawal. Apple returns a range to the device. Only the positive eligibility flag accompanies acceptance. The server enforces the notice and choices but cannot independently authenticate that flag. A modified client could forge it. Age sharing alone does not establish parental authorization to process fitness data.
