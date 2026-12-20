# Move Together · English (US)

[Open the gallery](preview.html) in a browser and select a display size. Click a screenshot to inspect the full PNG. Each image in [screenshots](screenshots/) includes the Move Together logo, a short tagline and a framed app capture. Use [the overview](overview.png) for review only.

| App Store field | Proposed value |
| --- | --- |
| Name | Move Together |
| Subtitle | Private group fitness journal |
| Promotional text | A walk, a run and a dance class can all count toward the same goal. Start a private group with friends and see what you can achieve this week. |
| Description | [Plain text](description.txt) |
| Keywords | [Comma-separated, 96 bytes](keywords.txt) |
| Primary category | Health & Fitness |
| Marketing | https://movetogether.axeyx.com/ |
| Support | https://movetogether.axeyx.com/support |
| Privacy | https://movetogether.axeyx.com/privacy |

## Screenshot order

1. Journey shows how three friends advance one level together.
2. Log shows the five activities available for manual entry.
3. Collection shows how two hikes on one day earn Trail Mates.
4. Statistics shows the group’s week, daily activity counts and combined time.
5. Activity shows the group history with individual entries.

Use [iPhone 16 Pro](screenshots/1206x2622/) for the medium display and [iPhone 16 Pro Max](screenshots/1320x2868/) for the large display. Both use the same English sequence. The app is iPhone only.

The [original iOS simulator captures](originals/) show native controls in light and dark appearances. A disposable preview build rendered the journal screens with responses from an isolated test database. Sunday crew, its members and all workouts are fictional. The preview build and data stay outside the release app.

Run `node marketing/render.mjs` from the repository root to regenerate the branded PNGs and overview from the originals. The renderer uses the existing Playwright Chromium installation and app logo. It checks image dimensions, opaque RGB output, tagline spacing and both gallery sizes.

Check [Apple’s screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) and [version metadata](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/) again at submission. Review the final build against the images and approve the listing before upload.
