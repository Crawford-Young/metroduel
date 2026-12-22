# App Store checklist

What the App Store listing needs before MetroDuel can be sent for review. How to build and upload is in the [README](../README.md#building-and-releasing).

## App

- [ ] App icon. `assets/expo.icon` and `assets/images/icon.png` are still the Expo template.
- [ ] Splash image. `assets/images/splash-icon.png` is still the Expo template.
- [ ] Name under the icon. `name` in `app.json` is `metroduel`, so the Home Screen shows it in lower case.
- [ ] Bundle identifier in `app.json`. It can't change after the first upload.
- [ ] Export compliance. The app has no encryption code of its own. The first `eas build` asks about this and saves the answer in `app.json`.

## Listing

- [ ] Name (30 characters) and subtitle (30 characters)
- [ ] Description, promotional text and keywords (100 characters, separated by commas)
- [ ] Category: Games, with Music as the likely subcategory
- [ ] Support URL and privacy policy URL. Apple requires both, and neither page exists yet.
- [ ] Screenshots for the iPhone sizes App Store Connect asks for. The app is iPhone only, so no iPad set. Suggested: menu, tap turn, guess turn, round result, victory, stats.
- [ ] Copyright line and price (free)
- [ ] Content rights: say whether the app shows third-party content (the ads are the only candidate)
- [ ] EU trader status, which Apple needs before the app can be sold or offered in the EU

## Privacy

Matches, stats and settings stay on the phone, and there is no account or server. AdMob is the only part that collects data.

- [ ] Privacy labels in App Store Connect, filled in from Google's list of what the Mobile Ads SDK collects
- [ ] Decide on tracking. The app doesn't ask for App Tracking Transparency permission today. Asking for it needs `userTrackingUsageDescription` on the AdMob plugin and an IDFA message in AdMob.
- [ ] Decide on `skAdNetworkItems` for the AdMob plugin, which lets ad networks measure installs. None are set.
- [ ] Consent message published in AdMob for the regions that need one, then the consent form and the Privacy options row checked on a phone
- [ ] App linked to its store listing in AdMob, with an `app-ads.txt` on the developer website, so AdMob can verify it
- [ ] Privacy policy covers AdMob and what stays on the phone

## Age rating

- [ ] Answer the questionnaire. The app has ads. It has no accounts, chat, user content, purchases or gambling, and the only violence is a health bar going down.

## Before sending for review

- [ ] The device checks in [#26](https://github.com/Crawford-Young/metroduel/issues/26) are done on a TestFlight build
- [ ] A real ad plays after a match and on Second Wind
- [ ] Review notes say there is no login, and that Second Wind shows a rewarded ad
