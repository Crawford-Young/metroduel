# App Store checklist

What the App Store listing needs before MetroDuel can be sent for review. How to build and upload is in the [README](../README.md#building-and-releasing).

## App

- [ ] App icon. `assets/expo.icon` and `assets/images/icon.png` are still the Expo template.
- [ ] Splash image. `assets/images/splash-icon.png` is still the Expo template.
- [ ] Name under the icon. `name` in `app.json` is `metroduel`, so the Home Screen shows it in lower case.
- [ ] Bundle identifier in `app.json`. It can't change after the first upload.
- [ ] Export compliance. The app has no encryption code of its own. The first `eas build` asks about this and saves the answer in `app.json`.
- [ ] Microphone. The app never records and has no `NSMicrophoneUsageDescription`, so its build must not reference the microphone APIs. A patch takes those calls out and the `iOS build` workflow checks for them, but Apple's own scan runs only on a real upload: read the email after the first one (ITMS-90683 is the rejection).

## Listing

- [ ] Name (30 characters) and subtitle (30 characters)
- [ ] Description, promotional text and keywords (100 characters, separated by commas)
- [ ] Category: Games, with Music as the likely subcategory
- [ ] Support URL and privacy policy URL. Apple requires both. The pages are drafted in [`support.md`](./support.md) and [`privacy-policy.md`](./privacy-policy.md): fill in each `[BLANK]`, then put them on a public website.
- [ ] Link to the privacy policy inside the app, which Apple also requires. Settings can show it once the page has an address.
- [ ] Screenshots for the iPhone sizes App Store Connect asks for. The app is iPhone only, so no iPad set. Suggested: menu, tap turn, guess turn, round result, victory, stats.
- [ ] Copyright line and price (free)
- [ ] Content rights: say whether the app shows third-party content (the ads are the only candidate)
- [ ] EU trader status, which Apple needs before the app can be sold or offered in the EU

## Privacy

Matches, stats and settings are saved only on the phone (and in its backups), and there is no account or server. AdMob is the only part that collects data.

- [ ] Privacy labels in App Store Connect, filled in from Google's list of what the Mobile Ads SDK collects
- [ ] Decide on tracking. The app doesn't ask for App Tracking Transparency permission today. Asking for it needs `userTrackingUsageDescription` on the AdMob plugin and an IDFA message in AdMob.
- [ ] Decide on `skAdNetworkItems` for the AdMob plugin, which lets ad networks measure installs. None are set.
- [ ] Consent message published in AdMob for the regions that need one, then the consent form and the Privacy options row checked on a phone
- [ ] App linked to its store listing in AdMob, with an `app-ads.txt` on the developer website, so AdMob can verify it
- [ ] Privacy policy checked against its sources before it is published:
  - What the app saves: `MatchRecord` and `MetaStats` in `src/lib/meta/stats.ts`, `MetaSettings` and `PersistedMeta` in `src/hooks/useMetaStore.ts`. MMKV keeps it in the app's Documents folder, which iPhone backups include. Google's consent form saves the player's answer itself, in the app's iOS preferences.
  - What Google collects: [Google's list for the Mobile Ads SDK](https://developers.google.com/admob/ios/privacy/data-disclosure). The draft was written from search extracts of Google's iOS and Unity versions of that page, so compare it with the page itself.
  - When Google's ads software starts: `src/lib/ads/controller.ts` starts it only once Google's consent check says ads can be requested. That means the player has answered or no answer is needed, not that they said yes: after a no, limited ads can still show. `delayAppMeasurementInit` in `app.config.js` holds its usage data back until the start.
  - Who else gets data: the [ad partners](https://support.google.com/admob/answer/10113004) chosen in AdMob. Google's default is its commonly used set, and its policy wants each one named to players in the EEA, the UK and Switzerland.
  - No tracking permission: if the decision above changes, the paragraph on the advertising identifier has to change too.
- [ ] Decide whether the game is meant for children under 13. If it is, ad requests must be marked for children, and Apple's and AdMob's rules are stricter.

## Age rating

- [ ] Answer the questionnaire. The app has ads. It has no accounts, chat, user content, purchases or gambling, and the only violence is a health bar going down.

## Before sending for review

- [ ] The device checks in [#26](https://github.com/Crawford-Young/metroduel/issues/26) are done on a TestFlight build
- [ ] A real ad plays after a match and on Second Wind
- [ ] Review notes say there is no login, and that Second Wind shows a rewarded ad
